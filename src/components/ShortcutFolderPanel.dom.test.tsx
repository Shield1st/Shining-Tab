// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useLayoutStore, type FolderShortcutItem } from '../store/layoutStore';
import { useToastStore } from '../store/toastStore';
import { getFocusableElements } from '../hooks/useDialogFocusTrap';
import { resetOverlayStackForTests } from '../utils/overlayGuard';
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
    resetOverlayStackForTests();
    resetStores();
  });

  afterEach(() => {
    cleanup();
    resetOverlayStackForTests();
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
    expect(openSpy).toHaveBeenCalledWith('https://github.com', '_blank', 'noopener,noreferrer');

    act(() => {
      useLayoutStore.setState({
        general: { ...useLayoutStore.getState().general, openInNewTab: false },
      });
    });
    fireEvent.click(screen.getByText('MDN').closest('button')!);
    expect(openSpy).toHaveBeenCalledWith(
      'https://developer.mozilla.org',
      '_self',
      'noopener,noreferrer',
    );
  });

  it('refuses to open unsafe URL schemes and ignores SVG base64Icon in drag preview', () => {
    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null);
    useLayoutStore.setState({
      openFolderId: 'folder-1',
      isEditMode: false,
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
              title: '安全测试',
              items: [
                { id: 'bad-1', title: 'JS Link', url: 'javascript:alert(1)', iconMode: 'auto' },
                { id: 'bad-2', title: 'Data Link', url: 'data:text/html,hi', iconMode: 'auto' },
                {
                  id: 'bad-3',
                  title: 'SVG Icon',
                  url: 'file:///etc/passwd',
                  iconMode: 'manual',
                  base64Icon: 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=',
                },
              ],
            },
          },
        ],
      ],
    });

    const { container } = render(<ShortcutFolderPanel />);

    fireEvent.click(screen.getByText('JS Link').closest('button')!);
    fireEvent.click(screen.getByText('Data Link').closest('button')!);
    fireEvent.click(screen.getByText('SVG Icon').closest('button')!);
    expect(openSpy).not.toHaveBeenCalled();

    // SVG base64Icon must not be rendered as an <img>
    expect(container.querySelector('img[src*="svg"]')).toBeNull();

    // Switch to edit mode and trigger dragStart without rendered [data-shortcut-icon-root]
    act(() => {
      useLayoutStore.setState({ isEditMode: true });
    });
    const svgButton = screen.getByText('SVG Icon').closest('button')!;
    svgButton.querySelectorAll('[data-shortcut-icon-root]').forEach((node) => node.remove());

    const setDragImage = vi.fn();
    fireEvent.dragStart(svgButton, {
      dataTransfer: {
        effectAllowed: 'move',
        setData: vi.fn(),
        setDragImage,
      },
    });

    expect(setDragImage).toHaveBeenCalledTimes(1);
    const previewEl = setDragImage.mock.calls[0][0] as HTMLElement;
    expect(previewEl.querySelector('img')).toBeNull();
    expect(previewEl.textContent).toContain('S');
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

  it('allows clicking the folder title header to rename outside edit mode and supports pendingFolderRenameId', () => {
    useLayoutStore.setState({ openFolderId: 'folder-1', isEditMode: false });
    render(<ShortcutFolderPanel />);

    // Click heading button to enter inline rename mode
    fireEvent.click(screen.getByTestId('folder-title-button'));
    const input = screen.getByTestId('folder-title-input') as HTMLInputElement;
    expect(document.activeElement).toBe(input);

    // Escape cancels rename without closing the panel
    fireEvent.change(input, { target: { value: '放弃修改' } });
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(useLayoutStore.getState().openFolderId).toBe('folder-1');
    expect(useLayoutStore.getState().pages[0][0].data?.title).toBe('开发工具');
    expect(screen.getByRole('heading', { name: '开发工具' })).toBeTruthy();

    // Click again and commit with Enter
    fireEvent.click(screen.getByTestId('folder-title-button'));
    const input2 = screen.getByTestId('folder-title-input') as HTMLInputElement;
    fireEvent.change(input2, { target: { value: '工作区' } });
    fireEvent.keyDown(input2, { key: 'Enter' });
    expect(useLayoutStore.getState().pages[0][0].data?.title).toBe('工作区');
    expect(screen.getByRole('heading', { name: '工作区' })).toBeTruthy();

    // Trigger rename via pendingFolderRenameId (as used by context menu 重命名)
    act(() => {
      useLayoutStore.getState().setPendingFolderRenameId('folder-1');
    });
    const input3 = screen.getByTestId('folder-title-input') as HTMLInputElement;
    expect(document.activeElement).toBe(input3);
    fireEvent.change(input3, { target: { value: '常用链接' } });
    fireEvent.blur(input3);
    expect(useLayoutStore.getState().pages[0][0].data?.title).toBe('常用链接');
    expect(useLayoutStore.getState().pendingFolderRenameId).toBeNull();
  });

  it('opens AddShortcutModal when clicking folder shortcut Edit button in Edit Mode and + 添加快捷方式 tile', () => {
    useLayoutStore.setState({ openFolderId: 'folder-1', isEditMode: true });
    render(<ShortcutFolderPanel />);

    const editButtons = screen.getAllByTestId('folder-shortcut-edit');
    expect(editButtons).toHaveLength(3);
    fireEvent.click(editButtons[1]);

    let state = useLayoutStore.getState();
    expect(state.isAddShortcutOpen).toBe(true);
    expect(state.editingFolderShortcut).toEqual({ folderId: 'folder-1', shortcutId: 'sc-2' });
    expect(state.editingWidgetId).toBeNull();

    // Reset modal state and click + 添加快捷方式 tile
    act(() => {
      useLayoutStore.setState({
        isAddShortcutOpen: false,
        editingFolderShortcut: null,
        pendingShortcutFolderId: null,
      });
    });

    fireEvent.click(screen.getByTestId('folder-add-shortcut'));
    state = useLayoutStore.getState();
    expect(state.isAddShortcutOpen).toBe(true);
    expect(state.pendingShortcutFolderId).toBe('folder-1');
    expect(state.editingFolderShortcut).toBeNull();
    expect(state.editingWidgetId).toBeNull();
  });

  it('opens all valid folder links via 全部打开 header button and guards folders with more than 8 links', () => {
    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null);
    useLayoutStore.setState({ openFolderId: 'folder-1' });

    render(<ShortcutFolderPanel />);
    fireEvent.click(screen.getByTestId('folder-open-all'));

    expect(openSpy).toHaveBeenCalledTimes(3);
    expect(openSpy).toHaveBeenCalledWith('https://github.com', '_blank', 'noopener,noreferrer');
    expect(openSpy).toHaveBeenCalledWith(
      'https://developer.mozilla.org',
      '_blank',
      'noopener,noreferrer',
    );
    expect(openSpy).toHaveBeenCalledWith('https://vite.dev', '_blank', 'noopener,noreferrer');
    expect(useLayoutStore.getState().shortcutLaunchHistory['sc-1']?.count).toBe(1);

    // Replace folder with 9 valid links -> clicking 全部打开 shows confirmation toast first
    openSpy.mockClear();
    const nineItems: FolderShortcutItem[] = Array.from({ length: 9 }, (_, i) => ({
      id: `bulk-${i + 1}`,
      title: `Link ${i + 1}`,
      url: `https://link-${i + 1}.example.com`,
      iconMode: 'letter',
    }));
    act(() => {
      useLayoutStore.setState({
        pages: [
          [
            {
              i: 'folder-1',
              x: 2,
              y: 2,
              w: 1,
              h: 1,
              type: 'folder',
              data: { title: '大文件夹', items: nineItems },
            },
          ],
        ],
      });
    });

    fireEvent.click(screen.getByTestId('folder-open-all'));
    expect(openSpy).not.toHaveBeenCalled();
    const confirmToast = useToastStore.getState().toasts.at(-1);
    expect(confirmToast?.message).toBe('该文件夹包含 9 个链接，确认全部打开？');
    expect(confirmToast?.actionLabel).toBe('确认打开');

    act(() => {
      confirmToast?.onAction?.();
    });
    expect(openSpy).toHaveBeenCalledTimes(9);
  });

  it('exposes modal dialog ARIA in display and rename modes with 文件夹 fallback, traps Tab/Shift+Tab, pauses for nested modals, and restores trigger focus', () => {
    function Harness() {
      const setOpenFolderId = useLayoutStore((state) => state.setOpenFolderId);
      const isAddShortcutOpen = useLayoutStore((state) => state.isAddShortcutOpen);
      const isCommandPaletteOpen = useLayoutStore((state) => state.isCommandPaletteOpen);

      return (
        <div>
          <button
            type="button"
            data-folder-origin-id="folder-1"
            onClick={() => setOpenFolderId('folder-1')}
          >
            打开文件夹
          </button>
          <ShortcutFolderPanel />
          {isAddShortcutOpen && (
            <div role="dialog" aria-modal="true" data-testid="mock-add-shortcut-modal">
              <input data-testid="mock-add-shortcut-input" />
            </div>
          )}
          {isCommandPaletteOpen && (
            <div role="dialog" aria-modal="true" data-testid="mock-command-palette">
              <input data-testid="mock-command-palette-input" />
            </div>
          )}
        </div>
      );
    }

    render(<Harness />);
    const trigger = document.querySelector<HTMLButtonElement>('[data-folder-origin-id="folder-1"]')!;
    trigger.focus();
    expect(document.activeElement).toBe(trigger);

    fireEvent.click(trigger);

    const dialog = screen.getByRole('dialog', { name: '开发工具' });
    expect(dialog.hasAttribute('data-folder-panel')).toBe(true);
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(dialog.getAttribute('aria-labelledby')).toBe('shortcut-folder-panel-title');
    expect(dialog.getAttribute('tabindex')).toBe('-1');

    const closeButton = screen.getByRole('button', { name: '关闭文件夹' });
    expect(dialog.contains(document.activeElement)).toBe(true);
    expect(document.activeElement).toBe(closeButton);

    // Tab and Shift+Tab wrap inside folder panel
    const focusables = getFocusableElements(dialog);
    expect(focusables.length).toBeGreaterThan(2);
    const first = focusables[0];
    const last = focusables[focusables.length - 1];

    first.focus();
    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(last);

    fireEvent.keyDown(document, { key: 'Tab' });
    expect(document.activeElement).toBe(first);

    // Inline rename preserves auto-focus AND keeps non-empty accessible dialog name
    fireEvent.click(screen.getByTestId('folder-title-button'));
    const renameInput = screen.getByTestId('folder-title-input') as HTMLInputElement;
    expect(document.activeElement).toBe(renameInput);
    expect(screen.getByRole('dialog', { name: '开发工具' })).toBe(dialog);
    fireEvent.keyDown(renameInput, { key: 'Escape' });

    // Opening AddShortcutModal pauses folder focus trap without restoring focus to trigger
    fireEvent.click(screen.getByTestId('folder-add-shortcut'));
    expect(useLayoutStore.getState().isAddShortcutOpen).toBe(true);
    expect(document.activeElement).not.toBe(trigger);

    const modalInput = screen.getByTestId('mock-add-shortcut-input');
    modalInput.focus();
    const tabDuringAddModal = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true });
    document.dispatchEvent(tabDuringAddModal);
    expect(tabDuringAddModal.defaultPrevented).toBe(false);
    expect(document.activeElement).toBe(modalInput);

    // Closing AddShortcutModal resumes folder focus trap
    act(() => {
      useLayoutStore.setState({ isAddShortcutOpen: false });
    });
    expect(dialog.contains(document.activeElement)).toBe(true);

    // Opening CommandPalette also pauses folder focus trap
    act(() => {
      useLayoutStore.setState({ isCommandPaletteOpen: true });
    });
    const paletteInput = screen.getByTestId('mock-command-palette-input');
    paletteInput.focus();
    const tabDuringPalette = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true });
    document.dispatchEvent(tabDuringPalette);
    expect(tabDuringPalette.defaultPrevented).toBe(false);
    expect(document.activeElement).toBe(paletteInput);

    act(() => {
      useLayoutStore.setState({ isCommandPaletteOpen: false });
    });
    expect(dialog.contains(document.activeElement)).toBe(true);

    // Closing folder restores focus to original [data-folder-origin-id] trigger
    fireEvent.click(closeButton);
    expect(useLayoutStore.getState().openFolderId).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it('uses Simplified Chinese fallback 文件夹 for aria-labelledby when folder title is blank', () => {
    useLayoutStore.setState({
      openFolderId: 'folder-1',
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
              title: '   ',
              items: makeFolderShortcuts(),
            },
          },
        ],
      ],
    });

    render(<ShortcutFolderPanel />);
    const dialog = screen.getByRole('dialog', { name: '文件夹' });
    expect(dialog.getAttribute('aria-labelledby')).toBe('shortcut-folder-panel-title');

    // Still exposes 文件夹 in rename mode
    fireEvent.click(screen.getByTestId('folder-title-button'));
    expect(screen.getByRole('dialog', { name: '文件夹' })).toBe(dialog);
  });
});
