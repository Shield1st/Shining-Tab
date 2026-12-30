// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useLayoutStore } from '../store/layoutStore';
import { useToastStore } from '../store/toastStore';
import { AddShortcutModal } from './AddShortcutModal';

const { fetchBestShortcutIconMock } = vi.hoisted(() => ({
  fetchBestShortcutIconMock: vi.fn<(_: string) => Promise<string | null>>(),
}));

vi.mock('../utils/shortcutHelpers', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../utils/shortcutHelpers')>();
  return {
    ...actual,
    fetchBestShortcutIcon: fetchBestShortcutIconMock,
  };
});

const initialLayoutState = useLayoutStore.getState();

function resetStores() {
  useToastStore.getState().toasts.forEach((item) => useToastStore.getState().remove(item.id));
  useToastStore.setState({ toasts: [] });
  useLayoutStore.setState(
    {
      ...initialLayoutState,
      hasHydrated: true,
      isAddShortcutOpen: false,
      editingWidgetId: null,
      editingFolderShortcut: null,
      pendingAddPosition: null,
      pendingShortcutData: null,
      currentPage: 0,
      pages: [[]],
    },
    true,
  );
  localStorage.clear();
}

describe('AddShortcutModal', () => {
  beforeEach(() => {
    resetStores();
    fetchBestShortcutIconMock.mockReset();
    fetchBestShortcutIconMock.mockResolvedValue(null);
    vi.stubGlobal(
      'fetch',
      vi.fn().mockRejectedValue(new TypeError('offline in test')),
    );
  });

  afterEach(() => {
    cleanup();
    resetStores();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('renders nothing when closed', () => {
    render(<AddShortcutModal />);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('disables submit and refetch when URL is empty and prevents empty submission', () => {
    useLayoutStore.setState({ isAddShortcutOpen: true });

    const { container } = render(<AddShortcutModal />);

    expect(screen.getByRole('dialog').getAttribute('aria-modal')).toBe('true');
    expect(screen.getByText('添加网页快捷方式')).toBeTruthy();

    const submitButton = screen.getByRole('button', { name: '确认添加' }) as HTMLButtonElement;
    const refetchButton = screen.getByRole('button', { name: '重新抓取图标' }) as HTMLButtonElement;
    expect(submitButton.disabled).toBe(true);
    expect(refetchButton.disabled).toBe(true);

    const form = container.querySelector('form');
    expect(form).not.toBeNull();
    fireEvent.submit(form!);

    expect(useLayoutStore.getState().pages[0]).toHaveLength(0);
    expect(useLayoutStore.getState().isAddShortcutOpen).toBe(true);
  });

  it('normalizes bare URLs, derives hostname fallback title, and submits at pendingAddPosition', () => {
    useLayoutStore.setState({
      isAddShortcutOpen: true,
      pendingAddPosition: { x: 4, y: 2 },
    });

    render(<AddShortcutModal />);

    const urlInput = screen.getByPlaceholderText('例如: bilibili.com') as HTMLInputElement;
    const submitButton = screen.getByRole('button', { name: '确认添加' }) as HTMLButtonElement;

    fireEvent.change(urlInput, { target: { value: 'www.example.com/docs' } });
    expect(submitButton.disabled).toBe(false);

    fireEvent.click(submitButton);

    const state = useLayoutStore.getState();
    expect(state.isAddShortcutOpen).toBe(false);
    expect(state.pendingAddPosition).toBeNull();
    expect(state.pages[0]).toHaveLength(1);

    const added = state.pages[0][0];
    expect(added.type).toBe('shortcut');
    expect(added.x).toBe(4);
    expect(added.y).toBe(2);
    expect(added.data?.url).toBe('https://www.example.com/docs');
    expect(added.data?.title).toBe('example.com');
    expect(added.data?.iconMode).toBe('auto');
  });

  it('preserves explicit http URL, custom title, and letter icon fallback mode', () => {
    useLayoutStore.setState({ isAddShortcutOpen: true });

    render(<AddShortcutModal />);

    fireEvent.change(screen.getByPlaceholderText('例如: bilibili.com'), {
      target: { value: 'http://localhost:3000/dashboard' },
    });
    fireEvent.change(screen.getByPlaceholderText('网站标题'), {
      target: { value: 'Local Dashboard' },
    });

    fireEvent.click(screen.getByRole('button', { name: '使用首字母' }));
    fireEvent.click(screen.getByRole('button', { name: '确认添加' }));

    const added = useLayoutStore.getState().pages[0][0];
    expect(added.data?.url).toBe('http://localhost:3000/dashboard');
    expect(added.data?.title).toBe('Local Dashboard');
    expect(added.data?.iconMode).toBe('letter');
    expect(added.data?.base64Icon).toBeUndefined();
  });

  it('populates existing shortcut fields in edit mode and saves updates', async () => {
    useLayoutStore.setState({
      isAddShortcutOpen: true,
      editingWidgetId: 'shortcut-1',
      pages: [
        [
          {
            i: 'shortcut-1',
            x: 1,
            y: 1,
            w: 1,
            h: 1,
            type: 'shortcut',
            data: {
              title: 'Old Title',
              url: 'https://old.example.com',
              iconMode: 'auto',
            },
          },
        ],
      ],
    });

    render(<AddShortcutModal />);

    expect(screen.getByText('编辑快捷方式')).toBeTruthy();

    const urlInput = screen.getByPlaceholderText('例如: bilibili.com') as HTMLInputElement;
    const titleInput = screen.getByPlaceholderText('网站标题') as HTMLInputElement;

    await waitFor(() => {
      expect(urlInput.value).toBe('https://old.example.com');
      expect(titleInput.value).toBe('Old Title');
    });

    fireEvent.change(urlInput, { target: { value: 'updated.example.org' } });
    fireEvent.change(titleInput, { target: { value: 'Updated Title' } });
    fireEvent.click(screen.getByRole('button', { name: '保存修改' }));

    const state = useLayoutStore.getState();
    expect(state.isAddShortcutOpen).toBe(false);
    expect(state.editingWidgetId).toBeNull();
    expect(state.pages[0][0].data?.url).toBe('https://updated.example.org');
    expect(state.pages[0][0].data?.title).toBe('Updated Title');
  });

  it('edits a folder shortcut and updates it inside the folder', async () => {
    useLayoutStore.setState({
      isAddShortcutOpen: true,
      editingFolderShortcut: { folderId: 'folder-1', shortcutId: 'sub-1' },
      pages: [
        [
          {
            i: 'folder-1',
            x: 0,
            y: 0,
            w: 1,
            h: 1,
            type: 'folder',
            data: {
              title: '工作',
              items: [
                { id: 'sub-1', title: 'Docs', url: 'https://docs.example.com', iconMode: 'letter' },
                { id: 'sub-2', title: 'Mail', url: 'https://mail.example.com', iconMode: 'letter' },
              ],
            },
          },
        ],
      ],
    });

    render(<AddShortcutModal />);

    const urlInput = screen.getByPlaceholderText('例如: bilibili.com') as HTMLInputElement;
    const titleInput = screen.getByPlaceholderText('网站标题') as HTMLInputElement;

    await waitFor(() => {
      expect(urlInput.value).toBe('https://docs.example.com');
      expect(titleInput.value).toBe('Docs');
    });

    fireEvent.change(titleInput, { target: { value: 'Team Docs' } });
    fireEvent.click(screen.getByRole('button', { name: '保存修改' }));

    const state = useLayoutStore.getState();
    expect(state.isAddShortcutOpen).toBe(false);
    expect(state.editingFolderShortcut).toBeNull();
    expect(state.pages[0][0].data?.items?.[0].title).toBe('Team Docs');
    expect(state.pages[0][0].data?.items?.[0].url).toBe('https://docs.example.com');
  });

  it('cancels and resets transient state on close button click or backdrop click', () => {
    useLayoutStore.setState({
      isAddShortcutOpen: true,
      editingWidgetId: 'shortcut-1',
      pendingAddPosition: { x: 2, y: 3 },
      pendingShortcutData: { url: 'https://draft.example.com', title: 'Draft' },
    });

    const { container } = render(<AddShortcutModal />);

    // Backdrop is the first div inside the dialog wrapper
    const dialog = screen.getByRole('dialog');
    const backdrop = dialog.firstElementChild as HTMLElement;
    fireEvent.click(backdrop);

    let state = useLayoutStore.getState();
    expect(state.isAddShortcutOpen).toBe(false);
    expect(state.editingWidgetId).toBeNull();
    expect(state.pendingAddPosition).toBeNull();
    expect(state.pendingShortcutData).toBeNull();

    // Reopen and close via header X button
    act(() => {
      useLayoutStore.setState({
        isAddShortcutOpen: true,
        editingFolderShortcut: { folderId: 'f1', shortcutId: 's1' },
      });
    });

    const closeButton = container.querySelector('h3')?.parentElement?.querySelector('button');
    expect(closeButton).toBeTruthy();
    fireEvent.click(closeButton!);

    state = useLayoutStore.getState();
    expect(state.isAddShortcutOpen).toBe(false);
    expect(state.editingFolderShortcut).toBeNull();
  });

  it('keeps modal open and shows error toast when addItem fails on a full page', () => {
    const fullPage = Array.from({ length: 16 * 8 }, (_, index) => ({
      i: `cell-${index}`,
      x: index % 16,
      y: Math.floor(index / 16),
      w: 1,
      h: 1,
      type: 'shortcut',
      data: { title: `Site ${index}`, url: `https://site${index}.example.com` },
    }));

    useLayoutStore.setState({
      isAddShortcutOpen: true,
      pages: [fullPage],
    });

    render(<AddShortcutModal />);

    fireEvent.change(screen.getByPlaceholderText('例如: bilibili.com'), {
      target: { value: 'overflow.example.com' },
    });
    fireEvent.click(screen.getByRole('button', { name: '确认添加' }));

    expect(useLayoutStore.getState().isAddShortcutOpen).toBe(true);
    expect(useLayoutStore.getState().pages[0]).toHaveLength(16 * 8);
    expect(useToastStore.getState().toasts.some((t) => t.tone === 'error')).toBe(true);
  });
});
