// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useLayoutStore } from '../store/layoutStore';
import { useWallpaperRuntime } from '../wallpaper/runtime';
import { ShortcutFolderPanel } from './ShortcutFolderPanel';
import { WidgetContainer } from './WidgetContainer';
import { AddShortcutModal } from './AddShortcutModal';
import { DeletePageDialog } from './DeletePageDialog';
import { AddWidgetMenu } from './AddWidgetMenu';
import { SettingsPanel } from './SettingsPanel';
import { ContextMenu } from './ContextMenu';
import { resetOverlayStackForTests } from '../utils/overlayGuard';
import App from '../App';

const initialLayoutState = useLayoutStore.getState();

function ensureBrowserShims() {
  if (typeof window.matchMedia !== 'function') {
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });
  }

  if (typeof globalThis.ResizeObserver === 'undefined') {
    globalThis.ResizeObserver = class ResizeObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  }
}

function resetStore(overrides: Partial<ReturnType<typeof useLayoutStore.getState>> = {}) {
  useLayoutStore.setState(
    {
      ...initialLayoutState,
      hasHydrated: true,
      isEditMode: false,
      isSettingsOpen: false,
      isProductivityOpen: false,
      isAddShortcutOpen: false,
      isDeletePageDialogOpen: false,
      isCommandPaletteOpen: false,
      openFolderId: null,
      contextMenuTarget: null,
      editingWidgetId: null,
      editingFolderShortcut: null,
      pendingAddPosition: null,
      pendingShortcutData: null,
      draggingFolderShortcut: null,
      currentPage: 0,
      pages: [
        [
          {
            i: 'clock-1',
            x: 0,
            y: 0,
            w: 2,
            h: 2,
            type: 'clock',
            data: { variant: 'default' },
          },
          {
            i: 'folder-1',
            x: 2,
            y: 2,
            w: 1,
            h: 1,
            type: 'folder',
            data: {
              title: '工作区',
              items: [
                { id: 'sc-1', title: 'GitHub', url: 'https://github.com', iconMode: 'letter' },
                { id: 'sc-2', title: 'Linear', url: 'https://linear.app', iconMode: 'letter' },
              ],
            },
          },
        ],
        [],
      ],
      ...overrides,
    },
    true,
  );
  useWallpaperRuntime.setState({
    current: null,
    canGoBack: false,
    init: vi.fn().mockResolvedValue(undefined),
    onSettingsChanged: vi.fn().mockResolvedValue(undefined),
    next: vi.fn().mockResolvedValue(undefined),
    previous: vi.fn().mockResolvedValue(undefined),
    togglePaused: vi.fn().mockResolvedValue(undefined),
    toggleFavorite: vi.fn().mockResolvedValue(undefined),
    downloadOriginal: vi.fn().mockResolvedValue(undefined),
  });
}

describe('Overlay Escape and popover dismissal coordination', () => {
  beforeEach(() => {
    ensureBrowserShims();
    resetOverlayStackForTests();
    resetStore();
  });

  afterEach(() => {
    cleanup();
    resetOverlayStackForTests();
    vi.restoreAllMocks();
  });

  it('reverts and blurs ShortcutFolderPanel rename input on Escape without closing the folder, then closes on second Escape', () => {
    resetStore({ isEditMode: true, openFolderId: 'folder-1' });
    render(<ShortcutFolderPanel />);

    const titleInput = screen.getByPlaceholderText('文件夹') as HTMLInputElement;
    titleInput.focus();
    fireEvent.change(titleInput, { target: { value: '临时名称' } });
    expect(titleInput.value).toBe('临时名称');

    // First Escape cancels rename and blurs input, keeping folder open
    fireEvent.keyDown(titleInput, { key: 'Escape' });
    expect(titleInput.value).toBe('工作区');
    expect(document.activeElement).not.toBe(titleInput);
    expect(useLayoutStore.getState().openFolderId).toBe('folder-1');

    // Second Escape closes the folder
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(useLayoutStore.getState().openFolderId).toBeNull();
  });

  it('dismisses WidgetContainer appearance popover on outside mousedown, Escape, and when exiting edit mode', async () => {
    resetStore({ isEditMode: true });
    render(
      <div>
        <button type="button" data-testid="outside">
          Outside
        </button>
        <WidgetContainer id="clock-1" type="clock">
          <div>Clock</div>
        </WidgetContainer>
      </div>,
    );

    const toggleButton = screen.getByTestId('widget-appearance');

    // Open popover, then close via outside mousedown
    fireEvent.click(toggleButton);
    expect(screen.getByTestId('widget-appearance-menu')).toBeTruthy();

    fireEvent.mouseDown(screen.getByTestId('outside'));
    expect(screen.queryByTestId('widget-appearance-menu')).toBeNull();

    // Reopen popover, then close via Escape
    fireEvent.click(toggleButton);
    expect(screen.getByTestId('widget-appearance-menu')).toBeTruthy();

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByTestId('widget-appearance-menu')).toBeNull();
    expect(useLayoutStore.getState().isEditMode).toBe(true);

    // Reopen popover, then exit edit mode -> closes automatically and stays closed on re-entry
    fireEvent.click(toggleButton);
    expect(screen.getByTestId('widget-appearance-menu')).toBeTruthy();

    act(() => {
      useLayoutStore.getState().setEditMode(false);
    });
    await waitFor(() => {
      expect(screen.queryByTestId('widget-appearance-menu')).toBeNull();
    });

    act(() => {
      useLayoutStore.getState().setEditMode(true);
    });
    expect(screen.queryByTestId('widget-appearance-menu')).toBeNull();
  });

  it('dismisses AddShortcutModal on Escape and resets editing state without duplicate toggles', () => {
    resetStore({
      isAddShortcutOpen: true,
      editingWidgetId: 'sc-edit',
      pendingAddPosition: { x: 2, y: 2 },
    });
    render(<AddShortcutModal />);

    expect(screen.getByRole('dialog')).toBeTruthy();

    fireEvent.keyDown(window, { key: 'Escape' });

    const state = useLayoutStore.getState();
    expect(state.isAddShortcutOpen).toBe(false);
    expect(state.editingWidgetId).toBeNull();
    expect(state.pendingAddPosition).toBeNull();
  });

  it('dismisses DeletePageDialog on Escape', () => {
    resetStore({ isDeletePageDialogOpen: true });
    render(<DeletePageDialog />);

    expect(screen.getByRole('dialog', { name: '删除页面' })).toBeTruthy();

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(useLayoutStore.getState().isDeletePageDialogOpen).toBe(false);
  });

  it('dismisses AddWidgetMenu on Escape', () => {
    const onClose = vi.fn();
    render(<AddWidgetMenu onClose={onClose} />);

    expect(screen.getByTestId('add-widget-menu')).toBeTruthy();

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('dismisses SettingsPanel on Escape without duplicate toggles', () => {
    resetStore({ isSettingsOpen: true });
    render(<SettingsPanel />);

    expect(screen.getByTestId('settings-drawer')).toBeTruthy();

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(useLayoutStore.getState().isSettingsOpen).toBe(false);
  });

  it('dismisses ContextMenu above ShortcutFolderPanel one layer at a time on Escape', () => {
    resetStore({ openFolderId: 'folder-1' });
    const onCloseMenu = vi.fn();
    const { rerender } = render(
      <>
        <ShortcutFolderPanel />
        <ContextMenu position={{ x: 200, y: 200 }} onClose={onCloseMenu} />
      </>,
    );

    // First Escape closes ContextMenu only, keeping folder open
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onCloseMenu).toHaveBeenCalledTimes(1);
    expect(useLayoutStore.getState().openFolderId).toBe('folder-1');

    // Unmount ContextMenu (simulating ContextMenuHost closing it)
    rerender(<ShortcutFolderPanel />);

    // Second Escape closes ShortcutFolderPanel
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(useLayoutStore.getState().openFolderId).toBeNull();
  });

  it('dismisses stacked overlays in App one layer at a time: folder-drag -> folder -> edit mode', async () => {
    resetStore({
      isEditMode: true,
      openFolderId: 'folder-1',
      draggingFolderShortcut: { folderId: 'folder-1', shortcutId: 'sc-1' },
    });
    render(<App />);

    // Wait for lazy ShortcutFolderPanel to mount
    await screen.findByPlaceholderText('文件夹');

    // 1st Escape: cancels folder drag only
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(useLayoutStore.getState().draggingFolderShortcut).toBeNull();
    expect(useLayoutStore.getState().openFolderId).toBe('folder-1');
    expect(useLayoutStore.getState().isEditMode).toBe(true);

    // 2nd Escape: closes ShortcutFolderPanel only
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(useLayoutStore.getState().openFolderId).toBeNull();
    expect(useLayoutStore.getState().isEditMode).toBe(true);

    // 3rd Escape: exits edit mode
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(useLayoutStore.getState().isEditMode).toBe(false);
  });

  it('dismisses WallpaperControls overflow menu in Zen mode on first Escape without exiting Zen mode, then exits on second Escape', () => {
    resetStore({
      isZenMode: true,
      wallpaper: {
        ...initialLayoutState.wallpaper,
        source: 'bing',
      },
    });
    useWallpaperRuntime.setState({
      current: {
        id: 'bing:20261230',
        origin: 'bing',
        sourceKey: 'bing:zh-cn',
        title: '冬日湖面',
        addedAt: 1,
        lastShownAt: 1,
        favorite: false,
        banned: false,
        hasBlob: true,
        avgColor: '#223344',
      },
      status: 'ready',
      error: null,
      busy: false,
      canGoBack: true,
    });

    render(<App />);

    fireEvent.click(screen.getByTitle('更多'));
    expect(screen.getByTestId('wallpaper-controls-menu')).toBeTruthy();
    expect(screen.getByRole('menu')).toBeTruthy();
    expect(useLayoutStore.getState().isZenMode).toBe(true);

    // 1st Escape: closes only the wallpaper overflow menu
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByTestId('wallpaper-controls-menu')).toBeNull();
    expect(screen.queryByRole('menu')).toBeNull();
    expect(useLayoutStore.getState().isZenMode).toBe(true);

    // 2nd Escape: exits Pure Wallpaper mode
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(useLayoutStore.getState().isZenMode).toBe(false);
  });

  it('toggles AddWidgetMenu closed when clicking 添加 a second time and closes on Escape without exiting edit mode', async () => {
    resetStore({ isEditMode: true });
    render(<App />);

    const addButton = screen.getByTestId('add-widget-button');

    // First click opens AddWidgetMenu
    fireEvent.mouseDown(addButton);
    fireEvent.click(addButton);
    expect(await screen.findByTestId('add-widget-menu')).toBeTruthy();

    // Second click (mousedown + click) closes AddWidgetMenu instead of reopening it
    fireEvent.mouseDown(addButton);
    fireEvent.click(addButton);
    expect(screen.queryByTestId('add-widget-menu')).toBeNull();
    expect(useLayoutStore.getState().isEditMode).toBe(true);

    // Reopen and press Escape -> closes menu without exiting edit mode
    fireEvent.mouseDown(addButton);
    fireEvent.click(addButton);
    expect(await screen.findByTestId('add-widget-menu')).toBeTruthy();

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByTestId('add-widget-menu')).toBeNull();
    expect(useLayoutStore.getState().isEditMode).toBe(true);
  });

  it('closes CurrentWallpaperCard overflow menu on outside click or Escape while keeping SettingsPanel open', () => {
    resetStore({
      isSettingsOpen: true,
      wallpaper: { ...initialLayoutState.wallpaper, source: 'bing' },
    });
    useWallpaperRuntime.setState({
      current: {
        id: 'bing:20261230',
        origin: 'bing',
        sourceKey: 'bing:zh-cn',
        title: '冬日湖面',
        addedAt: 1,
        lastShownAt: 1,
        favorite: false,
        banned: false,
        hasBlob: true,
        avgColor: '#223344',
      },
      status: 'ready',
      error: null,
      busy: false,
      canGoBack: true,
      downloadOriginal: vi.fn().mockResolvedValue(undefined),
      dislikeCurrent: vi.fn().mockResolvedValue(undefined),
    });

    render(<SettingsPanel />);

    const moreButton = screen.getByRole('button', { name: '更多' });
    fireEvent.click(moreButton);
    expect(screen.getByRole('menu', { name: '当前壁纸更多操作' })).toBeTruthy();

    // Clicking elsewhere in Settings closes only the overflow menu
    fireEvent.mouseDown(screen.getByText('设置'));
    expect(screen.queryByRole('menu', { name: '当前壁纸更多操作' })).toBeNull();
    expect(useLayoutStore.getState().isSettingsOpen).toBe(true);

    // Reopen and press Escape -> closes only the overflow menu, keeps SettingsPanel open
    fireEvent.click(moreButton);
    expect(screen.getByRole('menu', { name: '当前壁纸更多操作' })).toBeTruthy();

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('menu', { name: '当前壁纸更多操作' })).toBeNull();
    expect(useLayoutStore.getState().isSettingsOpen).toBe(true);

    // Second Escape closes SettingsPanel
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(useLayoutStore.getState().isSettingsOpen).toBe(false);
  });

  it('closes AddShortcutModal on Escape while keeping ShortcutFolderPanel open', () => {
    resetStore({
      openFolderId: 'folder-1',
      isAddShortcutOpen: true,
    });
    render(
      <>
        <ShortcutFolderPanel />
        <AddShortcutModal />
      </>,
    );

    expect(screen.getByRole('dialog', { name: '添加网页快捷方式' })).toBeTruthy();

    // First Escape closes only AddShortcutModal
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(useLayoutStore.getState().isAddShortcutOpen).toBe(false);
    expect(useLayoutStore.getState().openFolderId).toBe('folder-1');

    // Second Escape closes ShortcutFolderPanel
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(useLayoutStore.getState().openFolderId).toBeNull();
  });

  it('renders AddShortcutModal and DeletePageDialog with aria-labelledby, close label, and DESIGN §7.1 glass tokens', () => {
    resetStore({ isAddShortcutOpen: true, isDeletePageDialogOpen: true });
    render(
      <>
        <AddShortcutModal />
        <DeletePageDialog />
      </>,
    );

    const shortcutDialog = screen.getByRole('dialog', { name: '添加网页快捷方式' });
    const deleteDialog = screen.getByRole('dialog', { name: '删除页面' });

    for (const dialog of [shortcutDialog, deleteDialog]) {
      expect(dialog.getAttribute('aria-modal')).toBe('true');
      const labelledBy = dialog.getAttribute('aria-labelledby');
      expect(labelledBy).toBeTruthy();
      expect(document.getElementById(labelledBy!)).toBeTruthy();

      const panel = dialog.querySelector('[data-glass-modal-panel]') as HTMLElement;
      expect(panel).toBeTruthy();
      expect(panel.className).toContain('bg-[var(--glass-bg-elevated)]');
      expect(panel.className).toContain('backdrop-blur-[length:var(--glass-blur)]');
      expect(panel.className).toContain('border-[var(--glass-border)]');
      expect(panel.className).toContain('rounded-[min(var(--widget-radius),24px)]');
      expect(panel.className).not.toContain('bg-white/85');
      expect(panel.className).not.toContain('dark:bg-zinc-900/80');
    }

    expect(screen.getAllByRole('button', { name: '关闭' })).toHaveLength(2);
  });
});
