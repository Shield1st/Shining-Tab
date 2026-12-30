// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useLayoutStore } from '../store/layoutStore';
import { useToastStore } from '../store/toastStore';
import { useWallpaperRuntime } from '../wallpaper/runtime';
import { SETTINGS_TAB_KEY } from './settings/navigation';
import { PRODUCTIVITY_TAB_KEY } from './productivityNavigation';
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
        activeCustomEngineId: null,
        customSearchEngines: [],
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

  it('blocks Ctrl+K over conflicting overlays (open folder and context menu) and closes them when opened programmatically', async () => {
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
    expect(screen.queryByTestId('command-palette')).toBeNull();

    act(() => {
      useLayoutStore.getState().setCommandPaletteOpen(true);
    });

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
    expect(openSpy).toHaveBeenCalledWith('https://linear.app', '_self', 'noopener,noreferrer');
    expect(screen.queryByTestId('command-palette')).toBeNull();

    // Reopen and use Ctrl+Enter -> forces _blank even when openInNewTab = false
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    const reopenedInput = screen.getByTestId('command-palette-input');
    fireEvent.change(reopenedInput, { target: { value: 'github' } });
    fireEvent.keyDown(reopenedInput, { key: 'Enter', ctrlKey: true });
    expect(openSpy).toHaveBeenCalledWith('https://github.com', '_blank', 'noopener,noreferrer');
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

    // 5. Omit wallpaper switch commands in solid color mode (after closing AddShortcutModal)
    act(() => {
      useLayoutStore.setState({ isAddShortcutOpen: false });
      useLayoutStore.getState().setWallpaperSettings({ source: 'color' });
    });
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    fireEvent.change(screen.getByTestId('command-palette-input'), { target: { value: '下一张壁纸' } });
    expect(screen.queryByTestId('palette-item-command:wallpaper-next')).toBeNull();
  });

  it('dismisses on Esc and restores focus to the previously focused element', () => {
    render(<App />);
    const settingsButton = screen.getByTestId('settings-trigger');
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
    expect(openSpy).toHaveBeenCalledWith(
      'https://www.google.com/search?q=react%20query',
      '_self',
      'noopener,noreferrer',
    );

    // Direct URL fallback with Cmd+Enter -> _blank
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    const input2 = screen.getByTestId('command-palette-input');
    fireEvent.change(input2, { target: { value: 'example.org/docs' } });
    expect(screen.getByTestId('palette-item-web-fallback').textContent).toContain(
      '打开网址「example.org/docs」',
    );
    fireEvent.keyDown(input2, { key: 'Enter', metaKey: true });
    expect(openSpy).toHaveBeenCalledWith(
      'https://example.org/docs',
      '_blank',
      'noopener,noreferrer',
    );
  });

  it('supports prefix quick-capture for todo and daily focus with toast confirmation', () => {
    useToastStore.setState({ toasts: [] });
    render(<App />);

    // Chinese todo prefix
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    const input = screen.getByTestId('command-palette-input');
    fireEvent.change(input, { target: { value: '待办 买牛奶' } });
    expect(screen.getByTestId('palette-item-quick-capture:todo').textContent).toContain('添加待办「买牛奶」');
    fireEvent.keyDown(input, { key: 'Enter' });

    expect(screen.queryByTestId('command-palette')).toBeNull();
    expect(useLayoutStore.getState().productivity.todos.some((t) => t.text === '买牛奶')).toBe(true);
    expect(useToastStore.getState().toasts.at(-1)?.message).toBe('已添加待办：买牛奶');

    // English focus prefix
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    const input2 = screen.getByTestId('command-palette-input');
    fireEvent.change(input2, { target: { value: 'focus 完成评审' } });
    expect(screen.getByTestId('palette-item-quick-capture:focus').textContent).toContain(
      '设为今日专注「完成评审」',
    );
    fireEvent.keyDown(input2, { key: 'Enter' });

    expect(screen.queryByTestId('command-palette')).toBeNull();
    expect(useLayoutStore.getState().productivity.dailyFocus).toBe('完成评审');
    expect(useToastStore.getState().toasts.at(-1)?.message).toBe('已更新今日专注：完成评审');
  });

  it('evaluates inline math expressions, copies result on Enter, and rejects unsafe or plain numeric input', async () => {
    useToastStore.setState({ toasts: [] });
    const writeTextSpy = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: writeTextSpy },
    });

    render(<App />);
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    const input = screen.getByTestId('command-palette-input');

    // Plain number and invalid math do not trigger calculator
    fireEvent.change(input, { target: { value: '2026' } });
    expect(screen.queryByTestId('palette-item-calculator')).toBeNull();
    fireEvent.change(input, { target: { value: '1/0' } });
    expect(screen.queryByTestId('palette-item-calculator')).toBeNull();
    fireEvent.change(input, { target: { value: 'alert(1)' } });
    expect(screen.queryByTestId('palette-item-calculator')).toBeNull();

    // Valid math expression shows at the top and copies on Enter
    fireEvent.change(input, { target: { value: '= 128 * 24' } });
    const options = screen.getAllByRole('option');
    expect(options[0].getAttribute('data-testid')).toBe('palette-item-calculator');
    expect(options[0].textContent).toContain('3072');

    await act(async () => {
      fireEvent.keyDown(input, { key: 'Enter' });
      await Promise.resolve();
    });

    expect(writeTextSpy).toHaveBeenCalledWith('3072');
    expect(useToastStore.getState().toasts.at(-1)?.message).toBe('已复制计算结果：3072');
  });

  it('executes productivity tab, Pomodoro, dynamic page, and wallpaper lock/favorite commands', () => {
    const togglePausedSpy = vi.fn().mockResolvedValue(undefined);
    const toggleFavoriteSpy = vi.fn().mockResolvedValue(undefined);
    useWallpaperRuntime.setState({
      current: {
        id: 'bing-1',
        origin: 'bing',
        sourceKey: 'bing:zh-CN',
        addedAt: Date.now(),
        lastShownAt: Date.now(),
        favorite: false,
        banned: false,
        hasBlob: true,
      },
      togglePaused: togglePausedSpy,
      toggleFavorite: toggleFavoriteSpy,
    });

    render(<App />);

    // 1. Open Notes tab in productivity drawer
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    fireEvent.change(screen.getByTestId('command-palette-input'), { target: { value: '便签' } });
    fireEvent.click(screen.getByTestId('palette-item-command:open-productivity-notes'));
    expect(useLayoutStore.getState().isProductivityOpen).toBe(true);
    expect(localStorage.getItem(PRODUCTIVITY_TAB_KEY)).toBe('notes');

    // 2. Start & pause Pomodoro
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    fireEvent.change(screen.getByTestId('command-palette-input'), { target: { value: '开始番茄钟' } });
    fireEvent.keyDown(screen.getByTestId('command-palette-input'), { key: 'Enter' });
    expect(useLayoutStore.getState().productivity.pomodoro.status).toBe('running');

    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    fireEvent.change(screen.getByTestId('command-palette-input'), { target: { value: '暂停番茄钟' } });
    fireEvent.keyDown(screen.getByTestId('command-palette-input'), { key: 'Enter' });
    expect(useLayoutStore.getState().productivity.pomodoro.status).toBe('paused');

    // 3. Switch page and add page
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    fireEvent.change(screen.getByTestId('command-palette-input'), { target: { value: '切换到第 2 页' } });
    fireEvent.keyDown(screen.getByTestId('command-palette-input'), { key: 'Enter' });
    expect(useLayoutStore.getState().currentPage).toBe(1);

    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    fireEvent.change(screen.getByTestId('command-palette-input'), { target: { value: '新建空白页' } });
    fireEvent.keyDown(screen.getByTestId('command-palette-input'), { key: 'Enter' });
    expect(useLayoutStore.getState().pages).toHaveLength(3);
    expect(useLayoutStore.getState().currentPage).toBe(2);

    // 4. Lock & favorite current wallpaper
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    fireEvent.change(screen.getByTestId('command-palette-input'), { target: { value: '固定当前壁纸' } });
    fireEvent.keyDown(screen.getByTestId('command-palette-input'), { key: 'Enter' });
    expect(togglePausedSpy).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    fireEvent.change(screen.getByTestId('command-palette-input'), { target: { value: '收藏当前壁纸' } });
    fireEvent.keyDown(screen.getByTestId('command-palette-input'), { key: 'Enter' });
    expect(toggleFavoriteSpy).toHaveBeenCalledWith('bing-1', true);
  });

  it('routes explicit ! prefix queries to built-in and custom engines, resolves default custom engines, and never hijacks bare prefixes', () => {
    resetStores({
      general: {
        searchEngine: 'google',
        activeCustomEngineId: null,
        customSearchEngines: [
          {
            id: 'bili',
            name: 'Bilibili',
            keyword: 'bili',
            template: 'https://search.bilibili.com/all?keyword=%s',
          },
        ],
        openInNewTab: false,
      },
    });

    render(<App />);
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });

    const input = screen.getByTestId('command-palette-input');

    // Bare "b test" searches on default engine intact (no hijacking)
    fireEvent.change(input, { target: { value: 'b test' } });
    expect(screen.getByTestId('palette-item-web-fallback').textContent).toContain(
      '使用 Google 搜索「b test」',
    );
    expect(screen.queryByTestId('palette-engine-badge')).toBeNull();

    // Explicit !bili prefix routes to Bilibili
    fireEvent.change(input, { target: { value: '!bili 教程' } });

    const fallbackItem = screen.getByTestId('palette-item-web-fallback');
    expect(fallbackItem.textContent).toContain('使用 Bilibili 搜索「教程」');
    expect(screen.getByTestId('palette-engine-badge').textContent).toBe('Bilibili');

    fireEvent.keyDown(input, { key: 'Enter' });
    expect(openSpy).toHaveBeenCalledWith(
      'https://search.bilibili.com/all?keyword=%E6%95%99%E7%A8%8B',
      '_self',
      'noopener,noreferrer',
    );
    expect(useLayoutStore.getState().general.searchEngine).toBe('google');

    // Built-in !ddg prefix
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    const input2 = screen.getByTestId('command-palette-input');
    fireEvent.change(input2, { target: { value: '!ddg privacy' } });

    expect(screen.getByTestId('palette-item-web-fallback').textContent).toContain(
      '使用 DuckDuckGo 搜索「privacy」',
    );
    expect(screen.getByTestId('palette-engine-badge').textContent).toBe('DuckDuckGo');

    fireEvent.keyDown(input2, { key: 'Enter' });
    expect(openSpy).toHaveBeenCalledWith(
      'https://duckduckgo.com/?q=privacy',
      '_self',
      'noopener,noreferrer',
    );
    expect(useLayoutStore.getState().general.searchEngine).toBe('google');

    // Custom engine selected as default resolves its name and template URL
    act(() => {
      useLayoutStore.getState().setGeneralConfig({
        searchEngine: 'custom',
        activeCustomEngineId: 'bili',
      });
    });
    openSpy.mockClear();
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    const input3 = screen.getByTestId('command-palette-input');
    fireEvent.change(input3, { target: { value: '前端教程' } });
    expect(screen.getByTestId('palette-item-web-fallback').textContent).toContain(
      '使用 Bilibili 搜索「前端教程」',
    );
    fireEvent.keyDown(input3, { key: 'Enter' });
    expect(openSpy).toHaveBeenCalledWith(
      'https://search.bilibili.com/all?keyword=%E5%89%8D%E7%AB%AF%E6%95%99%E7%A8%8B',
      '_self',
      'noopener,noreferrer',
    );
  });

  it('opens from the top-right toolbar trigger with platform-aware tooltip and renders Simplified Chinese placeholder', () => {
    const platformSpy = vi.spyOn(window.navigator, 'platform', 'get').mockReturnValue('MacIntel');
    const { unmount } = render(<App />);

    const macTrigger = screen.getByTestId('command-palette-trigger');
    expect(macTrigger.getAttribute('title')).toBe('命令面板 (⌘K)');
    expect(macTrigger.getAttribute('aria-label')).toBe('命令面板 (⌘K)');

    fireEvent.click(macTrigger);
    expect(screen.getByTestId('command-palette')).toBeTruthy();

    const input = screen.getByTestId('command-palette-input') as HTMLInputElement;
    expect(input.placeholder).toBe('搜索快捷方式、命令，或输入 待办 / 专注 / 便签 / 算式…');
    expect(input.placeholder).not.toContain('todo');
    expect(input.placeholder).not.toContain('focus');

    // Clicking trigger again toggles palette closed
    fireEvent.click(macTrigger);
    expect(screen.queryByTestId('command-palette')).toBeNull();
    unmount();

    // Non-macOS platform shows Ctrl+K
    platformSpy.mockReturnValue('Win32');
    render(<App />);
    const winTrigger = screen.getByTestId('command-palette-trigger');
    expect(winTrigger.getAttribute('title')).toBe('命令面板 (Ctrl+K)');
    expect(winTrigger.getAttribute('aria-label')).toBe('命令面板 (Ctrl+K)');
  });

  it('surfaces named workspace switch commands with icons and replaces 第 N 页 badges with workspace names', () => {
    useLayoutStore.setState({
      currentPage: 0,
      pageMeta: [
        { name: '主页', icon: { type: 'lucide', name: 'home' } },
        { name: '开发', icon: { type: 'lucide', name: 'code' } },
      ],
    });

    render(<App />);
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });

    const input = screen.getByTestId('command-palette-input');
    fireEvent.change(input, { target: { value: '开发' } });

    const switchCmd = screen.getByTestId('palette-item-command:switch-page:1');
    expect(switchCmd.textContent).toContain('切换到「开发」');
    expect(switchCmd.querySelector('[data-workspace-icon="lucide:code"]')).toBeTruthy();

    // Folder and nested shortcut on page 1 display workspace name badge instead of 第 2 页
    const linearItem = screen.getByTestId('palette-item-folder-shortcut:folder-work:child-linear');
    expect(linearItem.textContent).toContain('开发 · 工作区');
    expect(linearItem.textContent).not.toContain('第 2 页');

    fireEvent.click(switchCmd);
    expect(useLayoutStore.getState().currentPage).toBe(1);
    expect(screen.queryByTestId('command-palette')).toBeNull();
  });

  it('uses CSS theme tokens for glass blur, active selection, icons, and engine badge without hardcoded indigo classes', () => {
    resetStores();
    render(<App />);
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });

    const palette = screen.getByTestId('command-palette');
    expect(palette.className).toContain('backdrop-blur-[length:var(--glass-blur)]');
    expect(palette.className).not.toContain('backdrop-blur-2xl');

    const activeOption = palette.querySelector('[role="option"][aria-selected="true"]');
    expect(activeOption).toBeTruthy();
    expect(activeOption?.className).toContain('bg-[var(--accent-soft)]');
    expect(activeOption?.className).not.toMatch(/\bindigo-/);

    const input = screen.getByTestId('command-palette-input');
    fireEvent.change(input, { target: { value: '1+1' } });
    const calcOption = screen.getByTestId('palette-item-calculator');
    expect(calcOption.innerHTML).toContain('bg-[var(--accent-soft)]');
    expect(calcOption.innerHTML).toContain('text-[var(--accent)]');
    expect(calcOption.innerHTML).not.toMatch(/\bindigo-/);

    fireEvent.change(input, { target: { value: '工作区' } });
    const folderOption = screen.getByTestId('palette-item-folder:folder-work');
    expect(folderOption.innerHTML).toContain('bg-[var(--accent-soft)]');
    expect(folderOption.innerHTML).toContain('text-[var(--accent)]');
    expect(folderOption.innerHTML).not.toMatch(/\bindigo-/);

    fireEvent.change(input, { target: { value: '!ddg tokens' } });
    const fallbackOption = screen.getByTestId('palette-item-web-fallback');
    expect(fallbackOption.innerHTML).toContain('bg-[var(--accent-soft)]');
    expect(fallbackOption.innerHTML).toContain('text-[var(--accent)]');
    expect(fallbackOption.innerHTML).not.toMatch(/\bindigo-/);

    const engineBadge = screen.getByTestId('palette-engine-badge');
    expect(engineBadge.className).toContain('bg-[var(--accent-soft)]');
    expect(engineBadge.className).toContain('text-[var(--accent)]');
    expect(engineBadge.className).toContain('border-[var(--accent)]');
    expect(engineBadge.className).not.toMatch(/\bindigo-/);
  });

  it('promotes launched shortcuts into 最近常用 on empty query and hides the section when history is empty', () => {
    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null);
    resetStores();
    render(<App />);

    // Empty launch history hides 最近常用
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    expect(screen.queryByText('最近常用')).toBeNull();

    // Launch GitHub from the palette -> records launch history
    fireEvent.click(screen.getByTestId('palette-item-shortcut:sc-github'));
    expect(openSpy).toHaveBeenCalledWith('https://github.com', '_self', 'noopener,noreferrer');
    expect(useLayoutStore.getState().shortcutLaunchHistory['sc-github']?.count).toBe(1);

    // Reopen with empty query -> 最近常用 section appears with GitHub at the top
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    expect(screen.getByText('最近常用')).toBeTruthy();
    const options = screen.getByTestId('command-palette-list').querySelectorAll('[role="option"]');
    expect(options[0]?.getAttribute('data-testid')).toBe('palette-item-shortcut:sc-github');
  });

  it('captures quick notes via 便签 and note: prefixes and shows 已追加到便签 toast', () => {
    resetStores();
    render(<App />);

    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    const input = screen.getByTestId('command-palette-input');
    fireEvent.change(input, { target: { value: '便签 下午三点同步设计稿' } });
    expect(screen.getByTestId('palette-item-quick-capture:note')).toBeTruthy();

    fireEvent.keyDown(input, { key: 'Enter' });
    expect(screen.queryByTestId('command-palette')).toBeNull();
    expect(useLayoutStore.getState().productivity.notes).toBe('下午三点同步设计稿');
    expect(useToastStore.getState().toasts.at(-1)?.message).toBe('已追加到便签');

    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    const input2 = screen.getByTestId('command-palette-input');
    fireEvent.change(input2, { target: { value: 'note: check release notes' } });
    fireEvent.keyDown(input2, { key: 'Enter' });
    expect(useLayoutStore.getState().productivity.notes).toBe(
      '下午三点同步设计稿\ncheck release notes',
    );
  });

  it('batch opens folder links on Ctrl+Enter in CommandPalette instead of opening the folder panel', () => {
    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null);
    resetStores();
    render(<App />);

    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    const input = screen.getByTestId('command-palette-input');
    fireEvent.change(input, { target: { value: '工作区' } });
    const folderOption = screen.getByTestId('palette-item-folder:folder-work');
    expect(folderOption).toBeTruthy();

    // Hover selects the folder option, then Ctrl+Enter triggers batch open
    fireEvent.mouseEnter(folderOption);
    fireEvent.keyDown(input, { key: 'Enter', ctrlKey: true });
    expect(screen.queryByTestId('command-palette')).toBeNull();
    expect(useLayoutStore.getState().openFolderId).toBeNull();
    expect(openSpy).toHaveBeenCalledTimes(2);
    expect(openSpy).toHaveBeenCalledWith('https://linear.app', '_blank', 'noopener,noreferrer');
    expect(openSpy).toHaveBeenCalledWith('https://figma.com', '_blank', 'noopener,noreferrer');
  });
});
