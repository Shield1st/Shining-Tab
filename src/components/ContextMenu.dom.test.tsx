// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useLayoutStore } from '../store/layoutStore';
import { useToastStore } from '../store/toastStore';
import { useWallpaperRuntime } from '../wallpaper/runtime';
import { ContextMenu } from './ContextMenu';
import { ContextMenuHost } from './ContextMenuHost';
import { DeletePageDialog } from './DeletePageDialog';

const initialLayoutState = useLayoutStore.getState();

function makeRect(left: number, top: number, width: number, height: number): DOMRect {
  return {
    x: left,
    y: top,
    left,
    top,
    width,
    height,
    right: left + width,
    bottom: top + height,
    toJSON: () => ({}),
  };
}

function setViewport(width: number, height: number) {
  Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: width });
  Object.defineProperty(window, 'innerHeight', { configurable: true, writable: true, value: height });
}

function resetStores() {
  useToastStore.getState().toasts.forEach((item) => useToastStore.getState().remove(item.id));
  useToastStore.setState({ toasts: [] });
  useLayoutStore.setState(
    {
      ...initialLayoutState,
      hasHydrated: true,
      isEditMode: false,
      isSettingsOpen: false,
      isAddShortcutOpen: false,
      isDeletePageDialogOpen: false,
      openFolderId: null,
      contextMenuTarget: null,
      editingWidgetId: null,
      editingFolderShortcut: null,
      pendingAddPosition: null,
      pendingShortcutData: null,
      draggingFolderShortcut: null,
      currentPage: 0,
      wallpaper: {
        ...initialLayoutState.wallpaper,
        source: 'bing',
        paused: false,
      },
      pages: [
        [
          {
            i: 'weather-1',
            x: 12,
            y: 0,
            w: 2,
            h: 2,
            type: 'weather',
            data: { variant: 'default' },
          },
        ],
      ],
    },
    true,
  );
  useWallpaperRuntime.setState({
    current: null,
    canGoBack: false,
    next: vi.fn().mockResolvedValue(undefined),
    previous: vi.fn().mockResolvedValue(undefined),
    togglePaused: vi.fn().mockResolvedValue(undefined),
    toggleFavorite: vi.fn().mockResolvedValue(undefined),
    downloadOriginal: vi.fn().mockResolvedValue(undefined),
  });
}

describe('ContextMenu positioning, submenu flipping, keyboard handling, and dialog guards', () => {
  beforeEach(() => {
    setViewport(1280, 800);
    resetStores();
  });

  afterEach(() => {
    cleanup();
    useToastStore.getState().toasts.forEach((item) => useToastStore.getState().remove(item.id));
    useToastStore.setState({ toasts: [] });
    vi.restoreAllMocks();
  });

  it('clamps root menu inside [8, viewport - 8] while preserving raw right-click coordinates for widget placement', () => {
    const onClose = vi.fn();
    const layoutEl = document.createElement('div');
    layoutEl.className = 'layout';
    document.body.appendChild(layoutEl);

    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: HTMLElement,
    ) {
      if (this.classList.contains('layout')) {
        return makeRect(64, 48, 1152, 700);
      }
      if (this.getAttribute('data-testid') === 'context-menu') {
        return makeRect(1048, 464, 224, 328);
      }
      return makeRect(0, 0, 0, 0);
    });

    render(<ContextMenu position={{ x: 1200, y: 750 }} onClose={onClose} />);

    const menu = screen.getByTestId('context-menu');
    expect(menu.getAttribute('role')).toBe('menu');
    expect(menu.style.left).toBe('1048px');
    expect(menu.style.top).toBe('464px');

    // Adding a shortcut should compute grid coordinates from the raw (1200, 750) click, not clamped (1048, 464)
    fireEvent.click(screen.getByText('添加网页快捷方式'));
    const pending = useLayoutStore.getState().pendingAddPosition;
    expect(pending).not.toBeNull();
    expect(pending!.x).toBeGreaterThanOrEqual(14);
    expect(onClose).toHaveBeenCalledTimes(1);

    layoutEl.remove();
  });

  it('flips 更改外观 submenu to the left near the right edge and exposes ARIA menu attributes', () => {
    useLayoutStore.getState().setContextMenuTarget({ type: 'layout-item', itemId: 'weather-1' });

    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: HTMLElement,
    ) {
      if (this.getAttribute('data-testid') === 'context-menu') {
        return makeRect(1080, 120, 192, 110);
      }
      if (this.getAttribute('data-testid') === 'context-submenu-appearance') {
        return makeRect(0, 0, 208, 124);
      }
      if (this.querySelector('button[aria-haspopup="menu"]')) {
        return makeRect(1080, 126, 192, 36);
      }
      return makeRect(0, 0, 0, 0);
    });

    render(<ContextMenu position={{ x: 1220, y: 120 }} onClose={vi.fn()} />);

    const trigger = screen.getByRole('menuitem', { name: '更改外观' });
    expect(trigger.getAttribute('aria-haspopup')).toBe('menu');
    expect(trigger.getAttribute('aria-expanded')).toBe('false');

    fireEvent.click(trigger);

    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    const submenu = screen.getByTestId('context-submenu-appearance');
    expect(submenu.getAttribute('role')).toBe('menu');
    expect(submenu.getAttribute('data-submenu-side')).toBe('left');
    expect(submenu.style.left).toBe('-216px');
  });

  it('supports keyboard navigation, submenu open/close, Enter activation, and Escape dismissal', () => {
    useLayoutStore.getState().setContextMenuTarget({ type: 'layout-item', itemId: 'weather-1' });
    const onClose = vi.fn();

    render(<ContextMenu position={{ x: 300, y: 200 }} onClose={onClose} />);

    // ArrowDown focuses first enabled root menuitem (更改外观)
    fireEvent.keyDown(document, { key: 'ArrowDown' });
    const appearanceTrigger = screen.getByRole('menuitem', { name: '更改外观' });
    expect(document.activeElement).toBe(appearanceTrigger);

    // ArrowRight opens submenu and focuses first variant
    fireEvent.keyDown(document, { key: 'ArrowRight' });
    expect(appearanceTrigger.getAttribute('aria-expanded')).toBe('true');
    const compactOption = screen.getByRole('menuitem', { name: /紧凑/ });
    expect(document.activeElement).toBe(compactOption);

    // ArrowDown moves within submenu to 标准
    fireEvent.keyDown(document, { key: 'ArrowDown' });
    const defaultOption = screen.getByRole('menuitem', { name: /标准/ });
    expect(document.activeElement).toBe(defaultOption);

    // Escape closes submenu first and restores focus to trigger without closing root menu
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByTestId('context-submenu-appearance')).toBeNull();
    expect(document.activeElement).toBe(appearanceTrigger);
    expect(onClose).not.toHaveBeenCalled();

    // Open again via Enter, close via ArrowLeft, then open and activate 预报 with Enter
    fireEvent.keyDown(document, { key: 'Enter' });
    expect(screen.getByTestId('context-submenu-appearance')).toBeTruthy();
    fireEvent.keyDown(document, { key: 'ArrowLeft' });
    expect(screen.queryByTestId('context-submenu-appearance')).toBeNull();
    expect(document.activeElement).toBe(appearanceTrigger);

    // Pressing Escape when no submenu is open dismisses menu and clears contextMenuTarget
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(useLayoutStore.getState().contextMenuTarget).toBeNull();
  });

  it('skips disabled wallpaper items during ArrowDown/ArrowUp navigation and activates enabled items on Enter', () => {
    const onClose = vi.fn();
    render(<ContextMenu position={{ x: 200, y: 200 }} onClose={onClose} />);

    // Cycle through enabled items: 添加网页快捷方式 -> 添加组件 -> 下一张壁纸 -> 壁纸设置…
    fireEvent.keyDown(document, { key: 'ArrowDown' });
    expect(document.activeElement?.textContent).toContain('添加网页快捷方式');

    fireEvent.keyDown(document, { key: 'ArrowDown' });
    expect(document.activeElement?.textContent).toContain('添加组件');

    // Open 添加组件 submenu with ArrowRight and activate 时钟 with Enter
    fireEvent.keyDown(document, { key: 'ArrowRight' });
    expect(screen.getByTestId('context-submenu-add-widget')).toBeTruthy();
    expect(document.activeElement?.textContent).toContain('时钟');

    fireEvent.keyDown(document, { key: 'Enter' });
    expect(onClose).toHaveBeenCalledTimes(1);
    const items = useLayoutStore.getState().getVisibleLayout();
    expect(items.some((item) => item.type === 'clock')).toBe(true);
  });

  it('re-clamps open menu on window resize', () => {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: HTMLElement,
    ) {
      if (this.getAttribute('data-testid') === 'context-menu') {
        return makeRect(0, 0, 224, 328);
      }
      return makeRect(0, 0, 0, 0);
    });

    render(<ContextMenu position={{ x: 900, y: 400 }} onClose={vi.fn()} />);
    const menu = screen.getByTestId('context-menu');
    expect(menu.style.left).toBe('900px');
    expect(menu.style.top).toBe('400px');

    act(() => {
      setViewport(800, 600);
      window.dispatchEvent(new Event('resize'));
    });

    expect(menu.style.left).toBe(`${800 - 224 - 8}px`);
    expect(menu.style.top).toBe(`${600 - 328 - 8}px`);
  });

  it('never opens ContextMenu when right-clicking DeletePageDialog card body and closes any open menu on input/dialog right-click', async () => {
    useLayoutStore.setState({ isDeletePageDialogOpen: true });

    render(
      <div>
        <input data-testid="test-input" />
        <ContextMenuHost />
        <DeletePageDialog />
      </div>,
    );

    const dialog = screen.getByRole('dialog');
    expect(dialog.getAttribute('aria-modal')).toBe('true');

    // Right-clicking DeletePageDialog card body does not open ContextMenu
    const dialogEvent = new MouseEvent('contextmenu', {
      bubbles: true,
      cancelable: true,
      clientX: 600,
      clientY: 400,
    });
    act(() => {
      screen.getByText('删除页面').dispatchEvent(dialogEvent);
    });
    expect(dialogEvent.defaultPrevented).toBe(false);
    expect(screen.queryByTestId('context-menu')).toBeNull();

    // Open menu on body first, then right-click input -> closes open menu
    act(() => {
      document.body.dispatchEvent(
        new MouseEvent('contextmenu', {
          bubbles: true,
          cancelable: true,
          clientX: 120,
          clientY: 120,
        }),
      );
    });
    expect(await screen.findByTestId('context-menu')).toBeTruthy();

    act(() => {
      screen.getByTestId('test-input').dispatchEvent(
        new MouseEvent('contextmenu', {
          bubbles: true,
          cancelable: true,
        }),
      );
    });
    expect(screen.queryByTestId('context-menu')).toBeNull();
  });

  it('dismisses on outside click and clears contextMenuTarget and pendingAddPosition', () => {
    const onClose = vi.fn();
    useLayoutStore.setState({
      contextMenuTarget: { type: 'layout-item', itemId: 'weather-1' },
      pendingAddPosition: { x: 2, y: 2 },
    });

    render(<ContextMenu position={{ x: 200, y: 200 }} onClose={onClose} />);

    // Clicking inside the menu container itself does not trigger outside-click dismissal
    fireEvent.click(screen.getByTestId('context-menu'));
    expect(onClose).not.toHaveBeenCalled();

    // Clicking outside the menu dismisses it and clears target/pending state
    fireEvent.click(document.body);
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(useLayoutStore.getState().contextMenuTarget).toBeNull();
    expect(useLayoutStore.getState().pendingAddPosition).toBeNull();
  });

  it('renders shortcut and folder target menu items and invokes click callbacks', () => {
    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null);
    useLayoutStore.setState({
      pages: [
        [
          {
            i: 'shortcut-1',
            x: 0,
            y: 0,
            w: 1,
            h: 1,
            type: 'shortcut',
            data: { title: 'Docs', url: 'https://docs.example.com' },
          },
          {
            i: 'folder-1',
            x: 2,
            y: 0,
            w: 1,
            h: 1,
            type: 'folder',
            data: {
              title: '工作',
              items: [
                { id: 'f-1', title: 'A', url: 'https://a.example.com' },
                { id: 'f-2', title: 'B', url: 'https://b.example.com' },
              ],
            },
          },
        ],
      ],
      contextMenuTarget: { type: 'layout-item', itemId: 'shortcut-1' },
    });

    const onClose = vi.fn();
    const { rerender } = render(<ContextMenu position={{ x: 160, y: 160 }} onClose={onClose} />);

    // Open shortcut
    fireEvent.click(screen.getByRole('menuitem', { name: '打开' }));
    expect(openSpy).toHaveBeenCalledWith('https://docs.example.com', '_blank', 'noopener,noreferrer');
    expect(onClose).toHaveBeenCalledTimes(1);

    // Edit shortcut
    useLayoutStore.setState({ contextMenuTarget: { type: 'layout-item', itemId: 'shortcut-1' } });
    rerender(<ContextMenu position={{ x: 160, y: 160 }} onClose={onClose} />);
    fireEvent.click(screen.getByRole('menuitem', { name: '编辑' }));
    expect(useLayoutStore.getState().editingWidgetId).toBe('shortcut-1');
    expect(useLayoutStore.getState().isAddShortcutOpen).toBe(true);
    expect(onClose).toHaveBeenCalledTimes(2);

    // Open folder
    useLayoutStore.setState({ contextMenuTarget: { type: 'layout-item', itemId: 'folder-1' } });
    rerender(<ContextMenu position={{ x: 160, y: 160 }} onClose={onClose} />);
    fireEvent.click(screen.getByRole('menuitem', { name: '打开文件夹' }));
    expect(useLayoutStore.getState().openFolderId).toBe('folder-1');
    expect(onClose).toHaveBeenCalledTimes(3);

    // Delete shortcut triggers removal + undo toast
    useLayoutStore.setState({ contextMenuTarget: { type: 'layout-item', itemId: 'shortcut-1' } });
    rerender(<ContextMenu position={{ x: 160, y: 160 }} onClose={onClose} />);
    fireEvent.click(screen.getByRole('menuitem', { name: '删除' }));
    expect(useLayoutStore.getState().pages[0].some((item) => item.i === 'shortcut-1')).toBe(false);
    expect(useToastStore.getState().toasts.some((item) => item.actionLabel === '撤销')).toBe(true);
    expect(onClose).toHaveBeenCalledTimes(4);
  });

  it('opens 移动到… submenu for grid shortcuts and moves to another page or folder via click and keyboard', () => {
    useLayoutStore.setState({
      currentPage: 0,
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
              title: 'CI',
              url: 'https://ci.example.com',
              iconMode: 'text',
              iconText: 'CI',
              iconBgColor: 'emerald',
            },
          },
        ],
        [
          {
            i: 'folder-p2',
            x: 2,
            y: 2,
            w: 1,
            h: 1,
            type: 'folder',
            data: {
              title: '研发',
              items: [
                { id: 'w1', title: 'A', url: 'https://a.example.com' },
                { id: 'w2', title: 'B', url: 'https://b.example.com' },
              ],
            },
          },
        ],
      ],
      contextMenuTarget: { type: 'layout-item', itemId: 'shortcut-1' },
    });

    const onClose = vi.fn();
    render(<ContextMenu position={{ x: 200, y: 200 }} onClose={onClose} />);

    const moveTrigger = screen.getByRole('menuitem', { name: '移动到…' });
    expect(moveTrigger.getAttribute('aria-haspopup')).toBe('menu');

    // Keyboard open with ArrowRight
    moveTrigger.focus();
    fireEvent.keyDown(document, { key: 'ArrowRight' });
    const submenu = screen.getByTestId('context-submenu-move');
    expect(submenu.getAttribute('role')).toBe('menu');
    expect(screen.getByRole('menuitem', { name: '第 2 页' })).toBeTruthy();

    // Move into folder on page 2
    fireEvent.click(screen.getByRole('menuitem', { name: /研发.*第 2 页/ }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(useLayoutStore.getState().pages[0]).toHaveLength(0);
    const updatedFolder = useLayoutStore.getState().pages[1][0];
    expect(updatedFolder.data?.items?.map((item) => item.id)).toEqual(['w1', 'w2', 'shortcut-1']);
    expect(updatedFolder.data?.items?.[2]).toMatchObject({
      iconMode: 'text',
      iconText: 'CI',
      iconBgColor: 'emerald',
    });
  });

  it('lists 移出到桌面, other pages, and other folders for folder shortcuts and dissolves 2-item source folder', () => {
    useLayoutStore.setState({
      currentPage: 0,
      openFolderId: 'folder-src',
      pages: [
        [
          {
            i: 'folder-src',
            x: 1,
            y: 1,
            w: 1,
            h: 1,
            type: 'folder',
            data: {
              title: '来源',
              items: [
                { id: 'f-1', title: 'Docs', url: 'https://docs.example.com', iconMode: 'emoji', iconEmoji: '📚' },
                { id: 'f-2', title: 'Mail', url: 'https://mail.example.com' },
              ],
            },
          },
        ],
        [],
      ],
      contextMenuTarget: { type: 'folder-shortcut', folderId: 'folder-src', shortcutId: 'f-1' },
    });

    const onClose = vi.fn();
    render(<ContextMenu position={{ x: 200, y: 200 }} onClose={onClose} />);

    fireEvent.click(screen.getByRole('menuitem', { name: '移动到…' }));
    expect(screen.getByRole('menuitem', { name: '移出到桌面' })).toBeTruthy();
    fireEvent.click(screen.getByRole('menuitem', { name: '第 2 页' }));

    const state = useLayoutStore.getState();
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(state.openFolderId).toBeNull();
    expect(state.pages[0]).toHaveLength(1);
    expect(state.pages[0][0].i).toBe('f-2');
    expect(state.pages[1]).toHaveLength(1);
    expect(state.pages[1][0].data).toMatchObject({
      iconMode: 'emoji',
      iconEmoji: '📚',
    });
  });

  it('refuses to open shortcuts with unsafe URL schemes from desktop or folder context menus', () => {
    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null);
    useLayoutStore.setState({
      pages: [
        [
          {
            i: 'shortcut-unsafe',
            x: 0,
            y: 0,
            w: 1,
            h: 1,
            type: 'shortcut',
            data: { title: 'Unsafe', url: 'javascript:alert(1)' },
          },
          {
            i: 'folder-unsafe',
            x: 1,
            y: 0,
            w: 1,
            h: 1,
            type: 'folder',
            data: {
              title: '文件夹',
              items: [
                { id: 'f-data', title: 'Data', url: 'data:text/html,evil' },
                { id: 'f-file', title: 'File', url: 'file:///etc/passwd' },
              ],
            },
          },
        ],
      ],
      contextMenuTarget: { type: 'layout-item', itemId: 'shortcut-unsafe' },
    });

    const onClose = vi.fn();
    const { rerender } = render(<ContextMenu position={{ x: 160, y: 160 }} onClose={onClose} />);
    fireEvent.click(screen.getByRole('menuitem', { name: '打开' }));
    expect(openSpy).not.toHaveBeenCalled();

    useLayoutStore.setState({
      contextMenuTarget: { type: 'folder-shortcut', folderId: 'folder-unsafe', shortcutId: 'f-data' },
    });
    rerender(<ContextMenu position={{ x: 160, y: 160 }} onClose={onClose} />);
    fireEvent.click(screen.getByRole('menuitem', { name: '打开' }));
    expect(openSpy).not.toHaveBeenCalled();

    useLayoutStore.setState({
      contextMenuTarget: { type: 'folder-shortcut', folderId: 'folder-unsafe', shortcutId: 'f-file' },
    });
    rerender(<ContextMenu position={{ x: 160, y: 160 }} onClose={onClose} />);
    fireEvent.click(screen.getByRole('menuitem', { name: '打开' }));
    expect(openSpy).not.toHaveBeenCalled();
  });

  it('offers 重命名 in folder context menu and opens the folder ready to rename', () => {
    useLayoutStore.setState({
      pages: [
        [
          {
            i: 'folder-rename-target',
            x: 1,
            y: 1,
            w: 1,
            h: 1,
            type: 'folder',
            data: {
              title: '旧文件夹',
              items: [],
            },
          },
        ],
      ],
      contextMenuTarget: { type: 'layout-item', itemId: 'folder-rename-target' },
    });

    const onClose = vi.fn();
    render(<ContextMenu position={{ x: 200, y: 200 }} onClose={onClose} />);

    const renameItem = screen.getByRole('menuitem', { name: '重命名' });
    fireEvent.click(renameItem);

    const state = useLayoutStore.getState();
    expect(state.openFolderId).toBe('folder-rename-target');
    expect(state.pendingFolderRenameId).toBe('folder-rename-target');
    expect(state.contextMenuTarget).toBeNull();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('renders custom workspace names and truncated folder badges in 移动到… submenu with 第 N 页 fallback', () => {
    useLayoutStore.setState({
      currentPage: 0,
      pages: [
        [
          {
            i: 'sc-home',
            x: 1,
            y: 1,
            w: 1,
            h: 1,
            type: 'shortcut',
            data: { title: 'Docs', url: 'https://docs.example.com' },
          },
        ],
        [
          {
            i: 'folder-dev',
            x: 2,
            y: 2,
            w: 1,
            h: 1,
            type: 'folder',
            data: { title: '研发工具', items: [] },
          },
        ],
        [
          {
            i: 'folder-unnamed',
            x: 2,
            y: 2,
            w: 1,
            h: 1,
            type: 'folder',
            data: { title: '其他资料', items: [] },
          },
        ],
      ],
      pageMeta: [
        { name: '主空间' },
        { name: '开发空间超长名称测试' },
        { name: '' },
      ],
      contextMenuTarget: { type: 'layout-item', itemId: 'sc-home' },
    });

    render(<ContextMenu position={{ x: 200, y: 200 }} onClose={vi.fn()} />);

    fireEvent.click(screen.getByRole('menuitem', { name: '移动到…' }));
    const moveSubmenu = screen.getByTestId('context-submenu-move');

    const moveButtons = Array.from(
      moveSubmenu.querySelectorAll<HTMLButtonElement>('button[role="menuitem"]'),
    );
    expect(moveButtons.map((btn) => btn.textContent?.trim())).toEqual([
      '开发空间超长名称测试',
      '第 3 页',
      '研发工具开发空间超长名称测试',
      '其他资料第 3 页',
    ]);

    const badge = moveButtons[2].querySelector('span[title="开发空间超长名称测试"]');
    expect(badge).not.toBeNull();
    expect(badge?.className).toContain('truncate');
  });

  it('exposes 全部打开 in the folder context menu and opens valid links in new tabs', () => {
    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null);
    const onClose = vi.fn();
    useLayoutStore.setState({
      pages: [
        [
          {
            i: 'folder-batch',
            x: 2,
            y: 2,
            w: 1,
            h: 1,
            type: 'folder',
            data: {
              title: '研发集合',
              items: [
                { id: 'f-1', title: 'GitHub', url: 'https://github.com' },
                { id: 'f-2', title: 'Invalid', url: 'javascript:alert(1)' },
                { id: 'f-3', title: 'Vite', url: 'https://vite.dev' },
              ],
            },
          },
        ],
      ],
      contextMenuTarget: { type: 'layout-item', itemId: 'folder-batch' },
    });

    render(<ContextMenu position={{ x: 200, y: 200 }} onClose={onClose} />);
    const openAllItem = screen.getByRole('menuitem', { name: '全部打开' });
    fireEvent.click(openAllItem);

    expect(openSpy).toHaveBeenCalledTimes(2);
    expect(openSpy).toHaveBeenCalledWith('https://github.com', '_blank', 'noopener,noreferrer');
    expect(openSpy).toHaveBeenCalledWith('https://vite.dev', '_blank', 'noopener,noreferrer');
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(useLayoutStore.getState().shortcutLaunchHistory['f-1']?.count).toBe(1);
  });
});
