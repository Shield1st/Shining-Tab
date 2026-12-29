// @vitest-environment jsdom
import { Profiler } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useLayoutStore } from '../store/layoutStore';
import { useWallpaperRuntime } from '../wallpaper/runtime';
import { SETTINGS_TAB_KEY, openSettingsTab } from './settings/navigation';
import { ContextMenuHost } from './ContextMenuHost';
import { ContextMenu } from './ContextMenu';
import { DeletePageDialog } from './DeletePageDialog';
import { PageIndicator } from './PageIndicator';
import App from '../App';

const initialLayoutState = useLayoutStore.getState();

function resetStores() {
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
      pages: [
        [
          {
            i: 'clock-1',
            x: 0,
            y: 0,
            w: 4,
            h: 2,
            type: 'clock',
          },
          {
            i: 'folder-1',
            x: 4,
            y: 0,
            w: 2,
            h: 2,
            type: 'folder',
            data: {
              title: '常用',
              items: [
                {
                  id: 'sc-1',
                  title: 'GitHub',
                  url: 'https://github.com',
                },
              ],
            },
          },
        ],
      ],
    },
    true,
  );
  useWallpaperRuntime.setState({
    current: null,
    canGoBack: false,
    init: vi.fn().mockResolvedValue(undefined),
    onSettingsChanged: vi.fn().mockResolvedValue(undefined),
  });
}

describe('lazy overlays, ContextMenuHost, and selectorized store subscriptions', () => {
  beforeEach(() => {
    localStorage.clear();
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
    resetStores();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('keeps closed overlays unmounted initially and lazily mounts SettingsPanel, AddShortcutModal, ShortcutFolderPanel, DeletePageDialog, and AddWidgetMenu on demand', async () => {
    render(<App />);

    expect(screen.queryByTestId('settings-drawer')).toBeNull();
    expect(screen.queryByTestId('context-menu')).toBeNull();
    expect(screen.queryByText('添加网页快捷方式')).toBeNull();
    expect(screen.queryByText('删除页面')).toBeNull();
    expect(screen.queryByText('组件库')).toBeNull();
    expect(document.querySelector('[data-folder-panel]')).toBeNull();

    // openSettingsTab('wallpaper') should mount SettingsPanel on the wallpaper tab even if another tab was saved
    localStorage.setItem(SETTINGS_TAB_KEY, 'appearance');
    act(() => {
      openSettingsTab('wallpaper');
    });

    expect(await screen.findByTestId('settings-drawer', undefined, { timeout: 10_000 })).toBeTruthy();
    expect(screen.getByTestId('settings-panel-wallpaper')).toBeTruthy();

    act(() => {
      useLayoutStore.getState().toggleSettings();
    });
    expect(screen.queryByTestId('settings-drawer')).toBeNull();

    // AddShortcutModal mounts when opened and unmounts when closed
    act(() => {
      useLayoutStore.getState().toggleAddShortcut();
    });
    expect(await screen.findByText('添加网页快捷方式', undefined, { timeout: 10_000 })).toBeTruthy();
    act(() => {
      useLayoutStore.getState().toggleAddShortcut();
    });
    expect(screen.queryByText('添加网页快捷方式')).toBeNull();

    // ShortcutFolderPanel mounts on first open
    act(() => {
      useLayoutStore.getState().setOpenFolderId('folder-1');
    });
    await waitFor(
      () => {
        expect(document.querySelector('[data-folder-panel]')).toBeTruthy();
      },
      { timeout: 10_000 },
    );
    act(() => {
      useLayoutStore.getState().setOpenFolderId(null);
    });

    // DeletePageDialog mounts on first open
    act(() => {
      useLayoutStore.getState().toggleDeletePageDialog();
    });
    expect(await screen.findByText('删除页面', undefined, { timeout: 10_000 })).toBeTruthy();
    act(() => {
      useLayoutStore.getState().toggleDeletePageDialog();
    });

    // AddWidgetMenu mounts lazily when clicking 添加 in edit mode
    act(() => {
      useLayoutStore.getState().setEditMode(true);
    });
    fireEvent.click(screen.getByText('添加'));
    expect(await screen.findByText('组件库', undefined, { timeout: 10_000 })).toBeTruthy();
  });

  it('opens ContextMenu on first right-click for canvas, widgets, and folder shortcuts, and opens SettingsPanel on wallpaper tab via 壁纸设置…', async () => {
    render(<App />);

    // Right-click canvas
    const canvasEvent = new MouseEvent('contextmenu', {
      bubbles: true,
      cancelable: true,
      clientX: 140,
      clientY: 180,
    });
    act(() => {
      document.body.dispatchEvent(canvasEvent);
    });
    expect(canvasEvent.defaultPrevented).toBe(true);

    const menu = await screen.findByTestId('context-menu', undefined, { timeout: 10_000 });
    expect(menu).toBeTruthy();

    // Clicking 壁纸设置… closes ContextMenu and opens SettingsPanel on wallpaper tab
    localStorage.setItem(SETTINGS_TAB_KEY, 'data');
    fireEvent.click(screen.getByText('壁纸设置…'));

    expect(screen.queryByTestId('context-menu')).toBeNull();
    expect(await screen.findByTestId('settings-drawer', undefined, { timeout: 10_000 })).toBeTruthy();
    expect(screen.getByTestId('settings-panel-wallpaper')).toBeTruthy();
  });

  it('captures widget and folder-shortcut targets in ContextMenuHost on first right-click and ignores inputs', async () => {
    render(
      <div>
        <input data-testid="text-input" />
        <div className="react-grid-item" data-testid="widget-node" />
        <div data-folder-id="folder-1" data-folder-shortcut-id="sc-1" data-testid="folder-sc" />
        <ContextMenuHost />
      </div>,
    );

    // Input right-click is ignored
    const inputEvent = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
    act(() => {
      screen.getByTestId('text-input').dispatchEvent(inputEvent);
    });
    expect(inputEvent.defaultPrevented).toBe(false);
    expect(screen.queryByTestId('context-menu')).toBeNull();

    // Widget right-click preserves layout-item target set by WidgetContainer
    act(() => {
      useLayoutStore.getState().setContextMenuTarget({ type: 'layout-item', itemId: 'clock-1' });
      screen.getByTestId('widget-node').dispatchEvent(
        new MouseEvent('contextmenu', {
          bubbles: true,
          cancelable: true,
          clientX: 100,
          clientY: 120,
        }),
      );
    });
    expect(await screen.findByText('更改外观')).toBeTruthy();
    expect(screen.getByText('删除')).toBeTruthy();

    // Folder shortcut right-click sets folder-shortcut target
    act(() => {
      screen.getByTestId('folder-sc').dispatchEvent(
        new MouseEvent('contextmenu', {
          bubbles: true,
          cancelable: true,
          clientX: 110,
          clientY: 130,
        }),
      );
    });
    expect(await screen.findByText('编辑')).toBeTruthy();
    expect(useLayoutStore.getState().contextMenuTarget).toEqual({
      type: 'folder-shortcut',
      folderId: 'folder-1',
      shortcutId: 'sc-1',
    });
  });

  it('does not re-render ContextMenu, DeletePageDialog, or PageIndicator on unrelated layout store updates', () => {
    const contextMenuRenders = vi.fn();
    const deleteDialogRenders = vi.fn();
    const pageIndicatorRenders = vi.fn();

    render(
      <>
        <Profiler id="context-menu" onRender={contextMenuRenders}>
          <ContextMenu position={{ x: 10, y: 10 }} onClose={vi.fn()} />
        </Profiler>
        <Profiler id="delete-dialog" onRender={deleteDialogRenders}>
          <DeletePageDialog />
        </Profiler>
        <Profiler id="page-indicator" onRender={pageIndicatorRenders}>
          <PageIndicator />
        </Profiler>
      </>,
    );

    contextMenuRenders.mockClear();
    deleteDialogRenders.mockClear();
    pageIndicatorRenders.mockClear();

    // Unrelated wallpaper setting update should not re-render any of the three components
    act(() => {
      useLayoutStore.getState().setWallpaperSettings({ bingMarket: 'en-US' });
    });

    expect(contextMenuRenders).not.toHaveBeenCalled();
    expect(deleteDialogRenders).not.toHaveBeenCalled();
    expect(pageIndicatorRenders).not.toHaveBeenCalled();

    // Relevant updates still trigger renders for the corresponding component only
    act(() => {
      useLayoutStore.getState().setEditMode(true);
    });
    expect(pageIndicatorRenders).toHaveBeenCalled();
    expect(deleteDialogRenders).not.toHaveBeenCalled();
    expect(contextMenuRenders).not.toHaveBeenCalled();
  });
});
