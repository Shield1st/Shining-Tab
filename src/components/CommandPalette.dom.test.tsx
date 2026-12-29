// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useLayoutStore } from '../store/layoutStore';
import { useWallpaperRuntime } from '../wallpaper/runtime';
import { SETTINGS_TAB_KEY } from './settings/navigation';
import App from '../App';

const initialLayoutState = useLayoutStore.getState();

function resetStores(overrides: Partial<ReturnType<typeof useLayoutStore.getState>> = {}) {
  useLayoutStore.setState(
    {
      ...initialLayoutState,
      hasHydrated: true,
      isEditMode: false,
      isSettingsOpen: false,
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
      general: {
        searchEngine: 'google',
        customSearchTemplate: '',
        openInNewTab: false,
      },
      wallpaper: {
        ...initialLayoutState.wallpaper,
        source: 'bing',
      },
      pages: [
        [
          { i: 'clock-1', x: 0, y: 0, w: 2, h: 2, type: 'clock', pinned: true },
          {
            i: 'sc-github',
            x: 2,
            y: 2,
            w: 1,
            h: 1,
            type: 'shortcut',
            data: {
              title: 'GitHub',
              url: 'https://github.com',
              iconMode: 'letter',
            },
          },
        ],
        [
          {
            i: 'folder-work',
            x: 2,
            y: 2,
            w: 1,
            h: 1,
            type: 'folder',
            data: {
              title: '工作区',
              items: [
                {
                  id: 'child-linear',
                  title: 'Linear',
                  url: 'https://linear.app',
                  iconMode: 'letter',
                },
                {
                  id: 'child-figma',
                  title: 'Figma',
                  url: 'https://figma.com',
                  iconMode: 'letter',
                },
              ],
            },
          },
        ],
      ],
      ...overrides,
    },
    true,
  );
}

describe('CommandPalette', () => {
  const openSpy = vi.fn();
  const fetchSpy = vi.fn();
  const nextWallpaperSpy = vi.fn().mockResolvedValue(undefined);
  const previousWallpaperSpy = vi.fn().mockResolvedValue(undefined);

  beforeEach(() => {
    localStorage.clear();
    openSpy.mockReset();
    fetchSpy.mockReset();
    nextWallpaperSpy.mockClear();
    previousWallpaperSpy.mockClear();
    vi.stubGlobal('open', openSpy);
    vi.stubGlobal('fetch', fetchSpy);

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
    useWallpaperRuntime.setState({
      current: null,
      canGoBack: true,
      init: vi.fn().mockResolvedValue(undefined),
      onSettingsChanged: vi.fn().mockResolvedValue(undefined),
      next: nextWallpaperSpy,
      previous: previousWallpaperSpy,
    });
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('opens and toggles on Cmd+K, Ctrl+K, and Ctrl+Space even without a SearchWidget, and ignores IME composition', () => {
    render(<App />);
    expect(screen.queryByTestId('command-palette')).toBeNull();

    // Ignore during IME composition
    const composingEvent = new KeyboardEvent('keydown', {
      key: 'k',
      ctrlKey: true,
      bubbles: true,
      cancelable: true,
    });
    Object.defineProperty(composingEvent, 'isComposing', { value: true });
    act(() => {
      window.dispatchEvent(composingEvent);
    });
    expect(screen.queryByTestId('command-palette')).toBeNull();

    // Ctrl+K opens palette
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    expect(screen.getByTestId('command-palette')).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByTestId('command-palette-input'));

    // Cmd+K toggles it closed
    fireEvent.keyDown(window, { key: 'k', metaKey: true });
    expect(screen.queryByTestId('command-palette')).toBeNull();

    // Ctrl+Space opens palette
    fireEvent.keyDown(window, { key: ' ', code: 'Space', ctrlKey: true });
    expect(screen.getByTestId('command-palette')).toBeTruthy();
  });

  it('closes conflicting overlays (open folder and context menu) when opening the palette', async () => {
    render(<App />);

    act(() => {
      useLayoutStore.getState().setOpenFolderId('folder-work');
    });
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
    expect(await screen.findByTestId('context-menu', undefined, { timeout: 10_000 })).toBeTruthy();

    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });

    expect(screen.getByTestId('command-palette')).toBeTruthy();
    expect(useLayoutStore.getState().openFolderId).toBeNull();
    expect(screen.queryByTestId('context-menu')).toBeNull();
  });

  it('navigates with ArrowDown/ArrowUp wrap-around, opens links on Enter and Cmd/Ctrl+Enter, and makes zero network requests', () => {
    render(<App />);
    fireEvent.keyDown(window, { key: 'k', metaKey: true });

    const input = screen.getByTestId('command-palette-input') as HTMLInputElement;
    fireEvent.change(input, { target: { value: 'linear' } });

    // Matches Linear shortcut + Google search fallback (2 options)
    const options = screen.getAllByRole('option');
    expect(options).toHaveLength(2);
    expect(options[0].getAttribute('aria-selected')).toBe('true');
    expect(options[0].textContent).toContain('Linear');
    expect(options[0].textContent).toContain('第 2 页 · 工作区');

    // ArrowDown -> index 1, ArrowDown -> wraps to index 0, ArrowUp -> wraps to index 1
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    expect(screen.getAllByRole('option')[1].getAttribute('aria-selected')).toBe('true');

    fireEvent.keyDown(input, { key: 'ArrowDown' });
    expect(screen.getAllByRole('option')[0].getAttribute('aria-selected')).toBe('true');

    fireEvent.keyDown(input, { key: 'ArrowUp' });
    expect(screen.getAllByRole('option')[1].getAttribute('aria-selected')).toBe('true');

    fireEvent.keyDown(input, { key: 'ArrowDown' });
    expect(screen.getAllByRole('option')[0].getAttribute('aria-selected')).toBe('true');

    // Enter respects openInNewTab = false -> _self
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(openSpy).toHaveBeenCalledWith('https://linear.app', '_self');
    expect(screen.queryByTestId('command-palette')).toBeNull();

    // Reopen and use Ctrl+Enter -> forces _blank even when openInNewTab = false
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    const reopenedInput = screen.getByTestId('command-palette-input');
    fireEvent.change(reopenedInput, { target: { value: 'github' } });
    fireEvent.keyDown(reopenedInput, { key: 'Enter', ctrlKey: true });
    expect(openSpy).toHaveBeenCalledWith('https://github.com', '_blank');
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('opens a matched folder on its page via setCurrentPage and setOpenFolderId', () => {
    render(<App />);
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });

    const input = screen.getByTestId('command-palette-input');
    fireEvent.change(input, { target: { value: '工作区' } });

    const folderOption = screen.getByTestId('palette-item-folder:folder-work');
    fireEvent.click(folderOption);

    expect(useLayoutStore.getState().currentPage).toBe(1);
    expect(useLayoutStore.getState().openFolderId).toBe('folder-work');
    expect(screen.queryByTestId('command-palette')).toBeNull();
  });

  it('executes workspace commands for edit mode, settings tabs, wallpaper switching, and add shortcut', async () => {
    render(<App />);

    // 1. Toggle edit mode
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    fireEvent.change(screen.getByTestId('command-palette-input'), { target: { value: '编辑' } });
    fireEvent.keyDown(screen.getByTestId('command-palette-input'), { key: 'Enter' });
    expect(useLayoutStore.getState().isEditMode).toBe(true);

    // 2. Open settings tab (appearance)
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    fireEvent.change(screen.getByTestId('command-palette-input'), { target: { value: '外观' } });
    fireEvent.keyDown(screen.getByTestId('command-palette-input'), { key: 'Enter' });
    expect(useLayoutStore.getState().isSettingsOpen).toBe(true);
    expect(localStorage.getItem(SETTINGS_TAB_KEY)).toBe('appearance');

    // 3. Switch to next wallpaper
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    fireEvent.change(screen.getByTestId('command-palette-input'), { target: { value: '下一张壁纸' } });
    fireEvent.keyDown(screen.getByTestId('command-palette-input'), { key: 'Enter' });
    expect(nextWallpaperSpy).toHaveBeenCalledTimes(1);

    // 4. Open add-shortcut modal
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    fireEvent.change(screen.getByTestId('command-palette-input'), { target: { value: '添加快捷方式' } });
    fireEvent.keyDown(screen.getByTestId('command-palette-input'), { key: 'Enter' });
    expect(useLayoutStore.getState().isAddShortcutOpen).toBe(true);

    // 5. Omit wallpaper switch commands in solid color mode
    act(() => {
      useLayoutStore.getState().setWallpaperSettings({ source: 'color' });
    });
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    fireEvent.change(screen.getByTestId('command-palette-input'), { target: { value: '下一张壁纸' } });
    expect(screen.queryByTestId('palette-item-command:wallpaper-next')).toBeNull();
  });

  it('dismisses on Esc and restores focus to the previously focused element', () => {
    render(<App />);
    const settingsButton = screen.getByTitle('Settings');
    settingsButton.focus();
    expect(document.activeElement).toBe(settingsButton);

    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    const input = screen.getByTestId('command-palette-input');
    expect(document.activeElement).toBe(input);

    fireEvent.keyDown(input, { key: 'Escape' });
    expect(screen.queryByTestId('command-palette')).toBeNull();
    expect(document.activeElement).toBe(settingsButton);
  });

  it('falls back to web search or direct URL navigation when no local shortcut matches', () => {
    render(<App />);

    // Web search fallback
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    const input = screen.getByTestId('command-palette-input');
    fireEvent.change(input, { target: { value: 'react query' } });
    const fallback = screen.getByTestId('palette-item-web-fallback');
    expect(fallback.textContent).toContain('使用 Google 搜索「react query」');
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(openSpy).toHaveBeenCalledWith('https://www.google.com/search?q=react%20query', '_self');

    // Direct URL fallback with Cmd+Enter -> _blank
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    const input2 = screen.getByTestId('command-palette-input');
    fireEvent.change(input2, { target: { value: 'example.org/docs' } });
    expect(screen.getByTestId('palette-item-web-fallback').textContent).toContain(
      '打开网址「example.org/docs」',
    );
    fireEvent.keyDown(input2, { key: 'Enter', metaKey: true });
    expect(openSpy).toHaveBeenCalledWith('https://example.org/docs', '_blank');
  });
});
