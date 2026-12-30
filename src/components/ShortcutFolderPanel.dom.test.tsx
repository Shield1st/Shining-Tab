// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useLayoutStore, type FolderShortcutItem } from '../store/layoutStore';
import { useToastStore } from '../store/toastStore';
import { ShortcutFolderPanel } from './ShortcutFolderPanel';

const initialLayoutState = useLayoutStore.getState();

function makeFolderShortcuts(): FolderShortcutItem[] {
  return [
    { id: 'sc-1', title: 'GitHub', url: 'https://github.com', iconMode: 'letter' },
    { id: 'sc-2', title: 'MDN', url: 'https://developer.mozilla.org', iconMode: 'letter' },
    { id: 'sc-3', title: 'Vite', url: 'https://vite.dev', iconMode: 'letter' },
  ];
}

function resetStores() {
  useToastStore.getState().toasts.forEach((item) => useToastStore.getState().remove(item.id));
  useToastStore.setState({ toasts: [] });
  useLayoutStore.setState(
    {
      ...initialLayoutState,
      hasHydrated: true,
      isEditMode: false,
      openFolderId: null,
      draggingFolderShortcut: null,
      currentPage: 0,
      general: {
        ...initialLayoutState.general,
        openInNewTab: true,
      },
      pages: [
        [
          {
            i: 'folder-1',
            x: 2,
            y: 2,
            w: 1,
            h: 1,
            type: 'folder',
            data: {
              title: '开发工具',
              items: makeFolderShortcuts(),
            },
          },
        ],
      ],
    },
    true,
  );
  localStorage.clear();
}

describe('ShortcutFolderPanel', () => {
  beforeEach(() => {
    resetStores();
  });

  afterEach(() => {
    cleanup();
    resetStores();
    vi.restoreAllMocks();
  });

  it('renders nothing when no folder is open and clears stale openFolderId', () => {
    const { rerender } = render(<ShortcutFolderPanel />);
    expect(document.querySelector('[data-folder-panel]')).toBeNull();

    useLayoutStore.setState({ openFolderId: 'missing-folder' });
    rerender(<ShortcutFolderPanel />);
    expect(useLayoutStore.getState().openFolderId).toBeNull();
  });

  it('renders folder title and shortcuts and opens clicked shortcut according to openInNewTab', () => {
    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null);
    useLayoutStore.setState({ openFolderId: 'folder-1' });

    render(<ShortcutFolderPanel />);

    expect(screen.getByRole('heading', { name: '开发工具' })).toBeTruthy();
    expect(screen.getByText('GitHub')).toBeTruthy();
    expect(screen.getByText('MDN')).toBeTruthy();
    expect(screen.getByText('Vite')).toBeTruthy();

    fireEvent.click(screen.getByText('GitHub').closest('button')!);
    expect(openSpy).toHaveBeenCalledWith('https://github.com', '_blank');

    act(() => {
      useLayoutStore.setState({
        general: { ...useLayoutStore.getState().general, openInNewTab: false },
      });
    });
    fireEvent.click(screen.getByText('MDN').closest('button')!);
    expect(openSpy).toHaveBeenCalledWith('https://developer.mozilla.org', '_self');
  });

  it('edits folder title on Enter and blur in edit mode, falls back to 文件夹 when blank, and cancels on Escape', () => {
    useLayoutStore.setState({
      openFolderId: 'folder-1',
      isEditMode: true,
    });

    render(<ShortcutFolderPanel />);

    const titleInput = screen.getByPlaceholderText('文件夹') as HTMLInputElement;
    expect(titleInput.value).toBe('开发工具');

    // Escape reverts without mutating store
    fireEvent.change(titleInput, { target: { value: '临时名称' } });
    fireEvent.keyDown(titleInput, { key: 'Escape' });
    fireEvent.blur(titleInput);
    expect(useLayoutStore.getState().pages[0][0].data?.title).toBe('开发工具');

    // Enter commits trimmed title
    fireEvent.change(titleInput, { target: { value: '  常用开发  ' } });
    fireEvent.keyDown(titleInput, { key: 'Enter' });
    expect(useLayoutStore.getState().pages[0][0].data?.title).toBe('常用开发');

    // Blank title on blur falls back to '文件夹'
    const updatedInput = screen.getByPlaceholderText('文件夹') as HTMLInputElement;
    fireEvent.change(updatedInput, { target: { value: '   ' } });
    fireEvent.blur(updatedInput);
    expect(useLayoutStore.getState().pages[0][0].data?.title).toBe('文件夹');
  });

  it('removes shortcuts in edit mode and dissolves the folder when one item remains', () => {
    useLayoutStore.setState({
      openFolderId: 'folder-1',
      isEditMode: true,
    });

    render(<ShortcutFolderPanel />);

    // Remove first shortcut -> 2 remain, folder stays open
    const deleteButtons = screen.getAllByTitle('删除快捷方式');
    expect(deleteButtons).toHaveLength(3);
    fireEvent.click(deleteButtons[0]);

    let state = useLayoutStore.getState();
    expect(state.openFolderId).toBe('folder-1');
    expect(state.pages[0][0].type).toBe('folder');
    expect(state.pages[0][0].data?.items?.map((item) => item.id)).toEqual(['sc-2', 'sc-3']);
    expect(screen.queryByText('GitHub')).toBeNull();

    // Remove another shortcut -> 1 remains, folder dissolves into standalone shortcut and closes
    const remainingDeleteButtons = screen.getAllByTitle('删除快捷方式');
    expect(remainingDeleteButtons).toHaveLength(2);
    fireEvent.click(remainingDeleteButtons[0]);

    state = useLayoutStore.getState();
    expect(state.openFolderId).toBeNull();
    expect(state.pages[0]).toHaveLength(1);
    expect(state.pages[0][0].type).toBe('shortcut');
    expect(state.pages[0][0].i).toBe('sc-3');
  });

  it('dismisses the panel on close button click, backdrop mouseDown, and Escape key', () => {
    useLayoutStore.setState({ openFolderId: 'folder-1' });

    const { rerender } = render(<ShortcutFolderPanel />);

    // 1. Close button
    fireEvent.click(screen.getByTitle('关闭文件夹'));
    expect(useLayoutStore.getState().openFolderId).toBeNull();

    // 2. Backdrop mouseDown
    useLayoutStore.setState({ openFolderId: 'folder-1' });
    rerender(<ShortcutFolderPanel />);
    const panel = document.querySelector('[data-folder-panel]')!;
    const overlayRoot = panel.parentElement!.parentElement!;
    const backdrop = overlayRoot.firstElementChild as HTMLElement;
    fireEvent.mouseDown(backdrop);
    expect(useLayoutStore.getState().openFolderId).toBeNull();

    // 3. Escape key
    useLayoutStore.setState({ openFolderId: 'folder-1' });
    rerender(<ShortcutFolderPanel />);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(useLayoutStore.getState().openFolderId).toBeNull();
  });
});
