// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { useLayoutStore } from '../store/layoutStore';
import { useToastStore } from '../store/toastStore';
import { AddShortcutModal, SHORTCUT_HTML_MAX_BYTES, SHORTCUT_HTML_TIMEOUT_MS } from './AddShortcutModal';

const { fetchBestShortcutIconMock } = vi.hoisted(() => ({
  fetchBestShortcutIconMock: vi.fn(),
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
    vi.useRealTimers();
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

    const dialog = screen.getByRole('dialog');
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    const panel = dialog.querySelector('[data-glass-modal-panel]') as HTMLElement;
    expect(panel).toBeTruthy();
    expect(panel.className).toContain('bg-[var(--glass-bg-elevated)]');
    expect(panel.className).toContain('border-[var(--glass-border)]');
    expect(panel.className).toContain('backdrop-blur-[length:var(--glass-blur)]');
    expect(panel.className).toContain('rounded-[min(var(--widget-radius),24px)]');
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

  it('preserves explicit http URL, custom title, and text badge icon mode', () => {
    useLayoutStore.setState({ isAddShortcutOpen: true });

    render(<AddShortcutModal />);

    fireEvent.change(screen.getByPlaceholderText('例如: bilibili.com'), {
      target: { value: 'http://localhost:3000/dashboard' },
    });
    fireEvent.change(screen.getByPlaceholderText('网站标题'), {
      target: { value: 'Local Dashboard' },
    });

    fireEvent.click(screen.getByRole('tab', { name: '文字徽标' }));
    fireEvent.change(screen.getByPlaceholderText('1-4 字，如 CI'), {
      target: { value: 'DEV' },
    });
    fireEvent.click(screen.getByRole('radio', { name: '翠绿' }));
    fireEvent.click(screen.getByRole('button', { name: '确认添加' }));

    const added = useLayoutStore.getState().pages[0][0];
    expect(added.data?.url).toBe('http://localhost:3000/dashboard');
    expect(added.data?.title).toBe('Local Dashboard');
    expect(added.data?.iconMode).toBe('text');
    expect(added.data?.iconText).toBe('DEV');
    expect(added.data?.iconBgColor).toBe('emerald');
    expect(added.data?.base64Icon).toBeUndefined();
  });

  it('creates a shortcut directly into a target folder on page 2 with custom text badge', () => {
    useLayoutStore.setState({
      isAddShortcutOpen: true,
      currentPage: 0,
      pages: [
        [],
        [
          {
            i: 'folder-work',
            x: 1,
            y: 1,
            w: 1,
            h: 1,
            type: 'folder',
            data: {
              title: '研发工具',
              items: [
                { id: 'w1', title: 'Git', url: 'https://git.example.com' },
                { id: 'w2', title: 'Jira', url: 'https://jira.example.com' },
              ],
            },
          },
        ],
      ],
    });

    render(<AddShortcutModal />);

    fireEvent.change(screen.getByPlaceholderText('例如: bilibili.com'), {
      target: { value: 'ci.internal.example' },
    });
    fireEvent.change(screen.getByPlaceholderText('网站标题'), {
      target: { value: '持续集成' },
    });
    fireEvent.change(screen.getByLabelText('保存到'), {
      target: { value: 'folder:folder-work' },
    });
    fireEvent.click(screen.getByRole('tab', { name: '文字徽标' }));
    fireEvent.change(screen.getByPlaceholderText('1-4 字，如 CI'), {
      target: { value: 'CI' },
    });
    fireEvent.click(screen.getByRole('radio', { name: '玫红' }));
    fireEvent.click(screen.getByRole('button', { name: '确认添加' }));

    const state = useLayoutStore.getState();
    expect(state.pages[0]).toHaveLength(0);
    const workFolder = state.pages[1][0];
    expect(workFolder.data?.items).toHaveLength(3);
    expect(workFolder.data?.items?.[2]).toMatchObject({
      title: '持续集成',
      url: 'https://ci.internal.example',
      iconMode: 'text',
      iconText: 'CI',
      iconBgColor: 'rose',
    });
  });

  it('switches an existing shortcut to emoji mode and relocates it to page 2', async () => {
    useLayoutStore.setState({
      isAddShortcutOpen: true,
      editingWidgetId: 'sc-read',
      currentPage: 0,
      pages: [
        [
          {
            i: 'sc-read',
            x: 2,
            y: 2,
            w: 1,
            h: 1,
            type: 'shortcut',
            data: {
              title: '阅读清单',
              url: 'https://read.example.com',
              iconMode: 'letter',
            },
          },
        ],
        [],
      ],
    });

    render(<AddShortcutModal />);

    await waitFor(() => {
      expect((screen.getByPlaceholderText('网站标题') as HTMLInputElement).value).toBe('阅读清单');
    });

    fireEvent.click(screen.getByRole('tab', { name: 'Emoji' }));
    fireEvent.click(screen.getByRole('button', { name: '选择 Emoji 📚' }));
    fireEvent.click(screen.getByRole('radio', { name: '琥珀' }));
    fireEvent.change(screen.getByLabelText('所在位置'), {
      target: { value: 'page:1' },
    });
    fireEvent.click(screen.getByRole('button', { name: '保存修改' }));

    const state = useLayoutStore.getState();
    expect(state.pages[0]).toHaveLength(0);
    expect(state.pages[1]).toHaveLength(1);
    expect(state.pages[1][0].data).toMatchObject({
      title: '阅读清单',
      iconMode: 'emoji',
      iconEmoji: '📚',
      iconBgColor: 'amber',
    });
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

  it('aborts active icon and HTML fetches when the modal closes via backdrop or Escape', async () => {
    useLayoutStore.setState({ isAddShortcutOpen: true });

    let iconSignal: AbortSignal | undefined;
    fetchBestShortcutIconMock.mockImplementation((_url: string, _pref: unknown, signal?: AbortSignal) => {
      iconSignal = signal;
      return new Promise<string | null>(() => undefined);
    });

    render(<AddShortcutModal />);
    const urlInput = screen.getByPlaceholderText('例如: bilibili.com');
    fireEvent.change(urlInput, { target: { value: 'https://slow.example.com' } });
    fireEvent.blur(urlInput);

    expect(fetchBestShortcutIconMock).toHaveBeenCalledTimes(1);
    expect(iconSignal?.aborted).toBe(false);

    // Press Escape to close modal via overlay coordinator.
    fireEvent.keyDown(window, { key: 'Escape' });

    expect(iconSignal?.aborted).toBe(true);
    expect(useLayoutStore.getState().isAddShortcutOpen).toBe(false);

    // Reopen and verify backdrop click also aborts active fetches.
    act(() => {
      useLayoutStore.setState({ isAddShortcutOpen: true });
    });
    const urlInput2 = screen.getByPlaceholderText('例如: bilibili.com');
    fireEvent.change(urlInput2, { target: { value: 'https://slow2.example.com' } });
    fireEvent.blur(urlInput2);

    expect(iconSignal?.aborted).toBe(false);
    const dialog = screen.getByRole('dialog');
    fireEvent.click(dialog.firstElementChild!);

    expect(iconSignal?.aborted).toBe(true);
    expect(useLayoutStore.getState().isAddShortcutOpen).toBe(false);
  });

  it('ignores stale responses when a newer metadata fetch starts', async () => {
    useLayoutStore.setState({ isAddShortcutOpen: true });

    const firstIcon = Promise.withResolvers<string | null>();
    const secondIcon = Promise.withResolvers<string | null>();

    fetchBestShortcutIconMock
      .mockImplementationOnce(() => firstIcon.promise)
      .mockImplementationOnce(() => secondIcon.promise);

    const fetchMock = vi.fn(async (input: string) => {
      if (input.includes('second.example')) {
        return new Response('<html><head><title>Second Site</title></head></html>', { status: 200 });
      }
      return new Response('<html><head><title>First Site</title></head></html>', { status: 200 });
    });
    vi.stubGlobal('fetch', fetchMock);

    render(<AddShortcutModal />);
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 10));
    });
    const urlInput = screen.getByPlaceholderText('例如: bilibili.com');

    fireEvent.change(urlInput, { target: { value: 'https://first.example' } });
    fireEvent.blur(urlInput);

    fireEvent.change(urlInput, { target: { value: 'https://second.example' } });
    fireEvent.blur(urlInput);

    secondIcon.resolve('data:image/png;base64,SECOND');
    await waitFor(() => {
      expect((screen.getByPlaceholderText('网站标题') as HTMLInputElement).value).toBe('Second Site');
    });

    // Resolve stale first request later; it must not overwrite the newer title.
    firstIcon.resolve('data:image/png;base64,FIRST');
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    expect((screen.getByPlaceholderText('网站标题') as HTMLInputElement).value).toBe('Second Site');
  });

  it('falls back to hostname title when HTML fetch returns non-OK or oversized body', async () => {
    useLayoutStore.setState({ isAddShortcutOpen: true });
    fetchBestShortcutIconMock.mockResolvedValue(null);

    // Non-OK status -> hostname fallback.
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('<html><head><title>502 Error</title></head></html>', { status: 502 })),
    );

    const { unmount } = render(<AddShortcutModal />);
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 10));
    });
    const urlInput = screen.getByPlaceholderText('例如: bilibili.com');
    fireEvent.change(urlInput, { target: { value: 'https://www.github.com' } });
    fireEvent.blur(urlInput);

    await waitFor(() => {
      expect((screen.getByPlaceholderText('网站标题') as HTMLInputElement).value).toBe('Github');
    });
    unmount();

    // Oversized Content-Length -> hostname fallback without reading huge body.
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response('<html><head><title>Huge Page</title></head></html>', {
            status: 200,
            headers: { 'content-length': String(SHORTCUT_HTML_MAX_BYTES + 1) },
          }),
      ),
    );

    render(<AddShortcutModal />);
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 10));
    });
    const urlInput2 = screen.getByPlaceholderText('例如: bilibili.com');
    fireEvent.change(urlInput2, { target: { value: 'https://docs.example.com' } });
    fireEvent.blur(urlInput2);

    await waitFor(() => {
      expect((screen.getByPlaceholderText('网站标题') as HTMLInputElement).value).toBe('Docs');
    });
  });

  it('falls back to hostname title when HTML fetch times out', async () => {
    useLayoutStore.setState({ isAddShortcutOpen: true });
    vi.useFakeTimers();
    fetchBestShortcutIconMock.mockResolvedValue(null);

    vi.stubGlobal(
      'fetch',
      vi.fn(
        (_input: string, init?: RequestInit) =>
          new Promise<Response>((_resolve, reject) => {
            init?.signal?.addEventListener(
              'abort',
              () => reject(new DOMException('Aborted', 'AbortError')),
              { once: true },
            );
          }),
      ),
    );

    render(<AddShortcutModal />);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10);
    });
    const urlInput = screen.getByPlaceholderText('例如: bilibili.com');
    fireEvent.change(urlInput, { target: { value: 'https://hung.example.com' } });
    fireEvent.blur(urlInput);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(SHORTCUT_HTML_TIMEOUT_MS + 50);
    });

    expect((screen.getByPlaceholderText('网站标题') as HTMLInputElement).value).toBe('Hung');
  });

  it('shows 自定义网址 and 常用网站 tabs for new shortcuts, and hides them in edit or pendingShortcutData modes', () => {
    useLayoutStore.setState({ isAddShortcutOpen: true });
    const { rerender } = render(<AddShortcutModal />);

    expect(screen.getByRole('tab', { name: '自定义网址' }).getAttribute('aria-selected')).toBe('true');
    expect(screen.getByRole('tab', { name: '常用网站' }).getAttribute('aria-selected')).toBe('false');

    // Edit widget mode hides mode tabs
    act(() => {
      useLayoutStore.setState({
        editingWidgetId: 'sc-1',
        pages: [
          [
            {
              i: 'sc-1',
              x: 0,
              y: 0,
              w: 1,
              h: 1,
              type: 'shortcut',
              data: { title: 'Test', url: 'https://test.example.com' },
            },
          ],
        ],
      });
    });
    rerender(<AddShortcutModal />);
    expect(screen.queryByRole('tab', { name: '常用网站' })).toBeNull();
    expect(screen.queryByRole('tab', { name: '自定义网址' })).toBeNull();

    // Edit folder shortcut mode hides mode tabs
    act(() => {
      useLayoutStore.setState({
        editingWidgetId: null,
        editingFolderShortcut: { folderId: 'f-1', shortcutId: 'sub-1' },
      });
    });
    rerender(<AddShortcutModal />);
    expect(screen.queryByRole('tab', { name: '常用网站' })).toBeNull();

    // pendingShortcutData mode hides mode tabs
    act(() => {
      useLayoutStore.setState({
        editingFolderShortcut: null,
        pendingShortcutData: { url: 'https://prefill.example.com', title: 'Prefill' },
      });
    });
    rerender(<AddShortcutModal />);
    expect(screen.queryByRole('tab', { name: '常用网站' })).toBeNull();
  });

  it('filters curated sites by category pills and instant search query', () => {
    useLayoutStore.setState({ isAddShortcutOpen: true });
    const { container } = render(<AddShortcutModal />);

    fireEvent.click(screen.getByRole('tab', { name: '常用网站' }));

    expect(screen.getByPlaceholderText('搜索常用网站')).toBeTruthy();
    expect(screen.getByRole('button', { name: '全部' }).getAttribute('aria-pressed')).toBe('true');

    // Filter by AI
    fireEvent.click(screen.getByRole('button', { name: 'AI' }));
    expect(container.querySelector('[data-curated-site-id="chatgpt"]')).not.toBeNull();
    expect(container.querySelector('[data-curated-site-id="github"]')).toBeNull();

    // Filter by 开发
    fireEvent.click(screen.getByRole('button', { name: '开发' }));
    expect(container.querySelector('[data-curated-site-id="github"]')).not.toBeNull();
    expect(container.querySelector('[data-curated-site-id="figma"]')).toBeNull();

    // Filter by 全部 and search by Chinese keyword
    fireEvent.click(screen.getByRole('button', { name: '全部' }));
    const searchInput = screen.getByPlaceholderText('搜索常用网站');
    fireEvent.change(searchInput, { target: { value: '白板' } });
    expect(container.querySelector('[data-curated-site-id="excalidraw"]')).not.toBeNull();
    expect(container.querySelector('[data-curated-site-id="github"]')).toBeNull();

    // Empty search state with reset button
    fireEvent.change(searchInput, { target: { value: 'no-such-site-xyz' } });
    expect(screen.getByText('未找到匹配的常用网站')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '重置筛选' }));
    expect(container.querySelector('[data-curated-site-id="github"]')).not.toBeNull();
  });

  it('supports one-click multi-add, keeps modal open, consumes pendingAddPosition once, and scopes deduplication & footer copy to the selected destination', () => {
    useLayoutStore.setState({
      isAddShortcutOpen: true,
      currentPage: 0,
      pendingAddPosition: { x: 5, y: 3 },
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
              title: '设计',
              items: [{ id: 'f1', title: 'Figma', url: 'https://www.figma.com/' }],
            },
          },
        ],
        [
          {
            i: 'sc-gh',
            x: 0,
            y: 0,
            w: 1,
            h: 1,
            type: 'shortcut',
            data: { title: 'GitHub', url: 'http://github.com///' },
          },
        ],
      ],
    });

    const { container } = render(<AddShortcutModal />);
    fireEvent.click(screen.getByRole('tab', { name: '常用网站' }));

    const destinationSelect = screen.getByLabelText('保存到') as HTMLSelectElement;
    expect(destinationSelect.value).toBe('page:0');
    expect(screen.getByText('点击“添加”可连续加入当前页')).toBeTruthy();

    // On page 1, GitHub (page 2) and Figma (inside folder) are NOT marked 已添加
    const githubCard = container.querySelector('[data-curated-site-id="github"]') as HTMLElement;
    const figmaCard = container.querySelector('[data-curated-site-id="figma"]') as HTMLElement;
    expect((within(githubCard).getByRole('button', { name: '添加' }) as HTMLButtonElement).disabled).toBe(false);
    expect((within(figmaCard).getByRole('button', { name: '添加' }) as HTMLButtonElement).disabled).toBe(false);

    // Switching destination to page 2 marks GitHub as 已添加 and updates footer copy
    fireEvent.change(destinationSelect, { target: { value: 'page:1' } });
    expect(screen.getByText('点击“添加”可连续加入第 2 页')).toBeTruthy();
    expect((within(githubCard).getByRole('button', { name: '已添加' }) as HTMLButtonElement).disabled).toBe(true);
    expect((within(figmaCard).getByRole('button', { name: '添加' }) as HTMLButtonElement).disabled).toBe(false);

    // Adding DeepSeek to page 2 does not consume pendingAddPosition meant for current page
    const deepseekCard = container.querySelector('[data-curated-site-id="deepseek"]') as HTMLElement;
    fireEvent.click(within(deepseekCard).getByRole('button', { name: '添加' }));
    expect(useLayoutStore.getState().pages[1].some((item) => item.data?.url === 'https://chat.deepseek.com')).toBe(true);
    expect(useLayoutStore.getState().pages[0].some((item) => item.data?.url === 'https://chat.deepseek.com')).toBe(false);
    expect(useLayoutStore.getState().pendingAddPosition).toEqual({ x: 5, y: 3 });

    // Switching destination to folder-1 marks Figma as 已添加 and updates footer copy
    fireEvent.change(destinationSelect, { target: { value: 'folder:folder-1' } });
    expect(screen.getByText('点击“添加”可连续加入「设计」')).toBeTruthy();
    expect((within(figmaCard).getByRole('button', { name: '已添加' }) as HTMLButtonElement).disabled).toBe(true);
    expect((within(githubCard).getByRole('button', { name: '添加' }) as HTMLButtonElement).disabled).toBe(false);

    // Switch back to page 1 and click ChatGPT (first add on currentPage consumes pendingAddPosition { x: 5, y: 3 })
    fireEvent.change(destinationSelect, { target: { value: 'page:0' } });
    expect(screen.getByText('点击“添加”可连续加入当前页')).toBeTruthy();
    const chatgptCard = container.querySelector('[data-curated-site-id="chatgpt"]') as HTMLElement;
    fireEvent.click(within(chatgptCard).getByRole('button', { name: '添加' }));

    let state = useLayoutStore.getState();
    expect(state.isAddShortcutOpen).toBe(true);
    expect(state.pendingAddPosition).toBeNull();
    const addedChatgpt = state.pages[0].find((item) => item.data?.url === 'https://chatgpt.com');
    expect(addedChatgpt).toBeTruthy();
    expect(addedChatgpt?.x).toBe(5);
    expect(addedChatgpt?.y).toBe(3);
    expect(addedChatgpt?.data?.iconMode).toBe('auto');
    expect((within(chatgptCard).getByRole('button', { name: '已添加' }) as HTMLButtonElement).disabled).toBe(true);

    // Click Claude (second add in same session without closing modal)
    const claudeCard = container.querySelector('[data-curated-site-id="claude"]') as HTMLElement;
    fireEvent.click(within(claudeCard).getByRole('button', { name: '添加' }));

    state = useLayoutStore.getState();
    expect(state.isAddShortcutOpen).toBe(true);
    expect(state.pages[0].some((item) => item.data?.url === 'https://claude.ai')).toBe(true);
    expect((within(claudeCard).getByRole('button', { name: '已添加' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('defaults destination to pendingShortcutFolderId on both tabs and adds curated sites directly into that folder', async () => {
    useLayoutStore.setState({
      isAddShortcutOpen: true,
      currentPage: 0,
      pendingShortcutFolderId: 'folder-work',
      pendingAddPosition: { x: 4, y: 2 },
      pages: [
        [
          {
            i: 'folder-work',
            x: 1,
            y: 1,
            w: 1,
            h: 1,
            type: 'folder',
            data: {
              title: '研发工具',
              items: [{ id: 'w-gh', title: 'GitHub', url: 'https://github.com/' }],
            },
          },
        ],
      ],
    });

    const { container } = render(<AddShortcutModal />);

    await waitFor(() => {
      expect((screen.getByLabelText('保存到') as HTMLSelectElement).value).toBe('folder:folder-work');
    });

    fireEvent.click(screen.getByRole('tab', { name: '常用网站' }));

    expect((screen.getByLabelText('保存到') as HTMLSelectElement).value).toBe('folder:folder-work');
    expect(screen.getByText('点击“添加”可连续加入「研发工具」')).toBeTruthy();

    const githubCard = container.querySelector('[data-curated-site-id="github"]') as HTMLElement;
    expect((within(githubCard).getByRole('button', { name: '已添加' }) as HTMLButtonElement).disabled).toBe(true);

    const chatgptCard = container.querySelector('[data-curated-site-id="chatgpt"]') as HTMLElement;
    const claudeCard = container.querySelector('[data-curated-site-id="claude"]') as HTMLElement;
    fireEvent.click(within(chatgptCard).getByRole('button', { name: '添加' }));
    fireEvent.click(within(claudeCard).getByRole('button', { name: '添加' }));

    const state = useLayoutStore.getState();
    expect(state.isAddShortcutOpen).toBe(true);
    expect(state.pendingAddPosition).toEqual({ x: 4, y: 2 });
    // Background page grid still has only the folder, zero top-level shortcuts
    expect(state.pages[0].filter((item) => item.type === 'shortcut')).toHaveLength(0);
    const folderItems = state.pages[0][0].data?.items ?? [];
    expect(folderItems).toHaveLength(3);
    expect(folderItems.map((item) => item.url)).toEqual([
      'https://github.com/',
      'https://chatgpt.com',
      'https://claude.ai',
    ]);
    expect((within(chatgptCard).getByRole('button', { name: '已添加' }) as HTMLButtonElement).disabled).toBe(true);
    expect((within(claudeCard).getByRole('button', { name: '已添加' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('surfaces error toast and does not mark curated site as added when current page is full', () => {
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

    const { container } = render(<AddShortcutModal />);
    fireEvent.click(screen.getByRole('tab', { name: '常用网站' }));

    const chatgptCard = container.querySelector('[data-curated-site-id="chatgpt"]') as HTMLElement;
    const addBtn = within(chatgptCard).getByRole('button', { name: '添加' }) as HTMLButtonElement;
    fireEvent.click(addBtn);

    expect(useLayoutStore.getState().isAddShortcutOpen).toBe(true);
    expect(useLayoutStore.getState().pages[0]).toHaveLength(16 * 8);
    expect(useToastStore.getState().toasts.some((t) => t.tone === 'error')).toBe(true);
    expect((within(chatgptCard).getByRole('button', { name: '添加' }) as HTMLButtonElement).disabled).toBe(false);
  });

  it('validates and normalizes URLs on blur and submit, rejecting unsafe or malformed URLs in Chinese', () => {
    useLayoutStore.setState({ isAddShortcutOpen: true });

    const { container } = render(<AddShortcutModal />);
    const urlInput = screen.getByPlaceholderText('例如: bilibili.com') as HTMLInputElement;

    // Unsafe javascript: scheme rejected on blur without triggering metadata fetch
    fireEvent.change(urlInput, { target: { value: 'javascript:alert(1)' } });
    fireEvent.blur(urlInput);
    expect(fetchBestShortcutIconMock).not.toHaveBeenCalled();
    expect(screen.getByRole('alert').textContent).toContain('http://');

    // Submit is blocked while URL is invalid
    fireEvent.submit(container.querySelector('form')!);
    expect(useLayoutStore.getState().pages[0]).toHaveLength(0);
    expect(useLayoutStore.getState().isAddShortcutOpen).toBe(true);

    // Editing URL clears the error and valid bare URL normalizes on blur
    fireEvent.change(urlInput, { target: { value: '  example.com/docs  ' } });
    expect(screen.queryByRole('alert')).toBeNull();
    fireEvent.blur(urlInput);
    expect(urlInput.value).toBe('https://example.com/docs');
    expect(fetchBestShortcutIconMock).toHaveBeenCalledWith(
      'https://example.com/docs',
      undefined,
      expect.any(AbortSignal),
    );
  });

  it('rejects SVG, non-image, and oversized custom icon uploads and accepts safe raster images', async () => {
    useLayoutStore.setState({ isAddShortcutOpen: true });

    const { container } = render(<AddShortcutModal />);
    fireEvent.click(screen.getByRole('tab', { name: '上传图片' }));

    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;
    expect(fileInput.accept).not.toContain('svg');
    expect(fileInput.accept).toContain('image/png');

    // 1. Reject SVG
    const svgFile = new File(['<svg xmlns="http://www.w3.org/2000/svg"></svg>'], 'icon.svg', {
      type: 'image/svg+xml',
    });
    fireEvent.change(fileInput, { target: { files: [svgFile] } });
    expect(screen.getByRole('alert').textContent).toContain('SVG');

    // 2. Reject non-image file
    const textFile = new File(['hello'], 'notes.txt', { type: 'text/plain' });
    fireEvent.change(fileInput, { target: { files: [textFile] } });
    expect(screen.getByRole('alert').textContent).toContain('PNG');

    // 3. Reject oversized raster file (> 512 KB)
    const bigBytes = new Uint8Array(512 * 1024 + 1).fill(7);
    const bigPng = new File([bigBytes], 'huge.png', { type: 'image/png' });
    fireEvent.change(fileInput, { target: { files: [bigPng] } });
    expect(screen.getByRole('alert').textContent).toContain('512 KB');

    // 4. Accept valid raster PNG within cap
    const validPng = new File([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])], 'ok.png', {
      type: 'image/png',
    });
    fireEvent.change(fileInput, { target: { files: [validPng] } });

    await waitFor(() => {
      expect(screen.queryByRole('alert')).toBeNull();
      expect(screen.getByText('已选择自定义图片')).toBeTruthy();
    });
  });

  it('pre-selects folder:<folderId> destination when pendingShortcutFolderId is set and saves into that folder', async () => {
    useLayoutStore.setState({
      pages: [
        [
          {
            i: 'folder-target',
            x: 1,
            y: 1,
            w: 1,
            h: 1,
            type: 'folder',
            data: {
              title: '工作链接',
              items: [],
            },
          },
        ],
      ],
      pendingShortcutFolderId: 'folder-target',
      isAddShortcutOpen: true,
    });

    const { container } = render(<AddShortcutModal />);

    await waitFor(() => {
      const select = container.querySelector('select') as HTMLSelectElement;
      expect(select.value).toBe('folder:folder-target');
    });

    const urlInput = screen.getByPlaceholderText('例如: bilibili.com');
    const titleInput = screen.getByPlaceholderText('网站标题');
    fireEvent.change(urlInput, { target: { value: 'https://github.com' } });
    fireEvent.change(titleInput, { target: { value: 'GitHub' } });
    fireEvent.submit(container.querySelector('form')!);

    const state = useLayoutStore.getState();
    expect(state.isAddShortcutOpen).toBe(false);
    expect(state.pendingShortcutFolderId).toBeNull();
    expect(state.pages[0][0].data?.items).toHaveLength(1);
    expect(state.pages[0][0].data?.items?.[0].title).toBe('GitHub');
    expect(state.pages[0][0].data?.items?.[0].url).toBe('https://github.com');
  });

  it('previews hostname initials G and B instead of H for empty-title URLs in text badge mode', () => {
    useLayoutStore.setState({ isAddShortcutOpen: true });

    const { container } = render(<AddShortcutModal />);
    fireEvent.click(screen.getByRole('tab', { name: '文字徽标' }));

    const urlInput = screen.getByPlaceholderText('例如: bilibili.com');
    fireEvent.change(urlInput, { target: { value: 'https://github.com' } });
    expect(container.querySelector('[data-icon-mode="text"]')?.textContent?.trim()).toBe('G');

    fireEvent.change(urlInput, { target: { value: 'https://www.bilibili.com' } });
    expect(container.querySelector('[data-icon-mode="text"]')?.textContent?.trim()).toBe('B');

    fireEvent.change(urlInput, { target: { value: 'https://' } });
    expect(container.querySelector('[data-icon-mode="text"]')?.textContent?.trim()).toBe('?');
  });

  it('displays custom workspace names and falls back to 第 N 页 in destination options', () => {
    useLayoutStore.setState({
      isAddShortcutOpen: true,
      currentPage: 0,
      pages: [
        [],
        [
          {
            i: 'folder-dev',
            x: 1,
            y: 1,
            w: 1,
            h: 1,
            type: 'folder',
            data: {
              title: '研发工具',
              items: [],
            },
          },
        ],
        [
          {
            i: 'folder-misc',
            x: 1,
            y: 1,
            w: 1,
            h: 1,
            type: 'folder',
            data: {
              title: '临时收藏',
              items: [],
            },
          },
        ],
      ],
      pageMeta: [{ name: '主工作区' }, { name: '开发空间' }, { name: '' }],
    });

    render(<AddShortcutModal />);

    const select = screen.getByLabelText('保存到') as HTMLSelectElement;
    const optionTexts = Array.from(select.querySelectorAll('option')).map((opt) =>
      opt.textContent?.trim(),
    );

    expect(optionTexts).toEqual([
      '主工作区',
      '开发空间',
      '第 3 页',
      '开发空间 · 研发工具',
      '第 3 页 · 临时收藏',
    ]);
  });
});
