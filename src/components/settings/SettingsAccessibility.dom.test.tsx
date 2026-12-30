// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useLayoutStore } from '../../store/layoutStore';
import { useWallpaperRuntime } from '../../wallpaper/runtime';
import type { WallpaperMeta } from '../../wallpaper/types';
import { resetOverlayStackForTests } from '../../utils/overlayGuard';
import { getFocusableElements } from '../../hooks/useDialogFocusTrap';
import { SettingsPanel } from '../SettingsPanel';
import { Switch } from './ui/Switch';
import { SearchTab } from './SearchTab';
import { WidgetsTab } from './WidgetsTab';
import { RecentStrip } from './wallpaper/RecentStrip';
import { LocalOptions } from './wallpaper/LocalOptions';
import { FavoritesOptions } from './wallpaper/FavoritesOptions';
import { SourceGrid } from './wallpaper/SourceGrid';
import { ColorOptions } from './wallpaper/ColorOptions';
import { WallhavenOptions } from './wallpaper/WallhavenOptions';
import { UnsplashOptions } from './wallpaper/UnsplashOptions';
import { CurrentWallpaperCard } from './wallpaper/CurrentWallpaperCard';

vi.mock('./WallpaperThumb', () => ({
  WallpaperThumb: ({ alt }: { alt: string }) => <div data-testid="mock-thumb">{alt}</div>,
}));

const initialLayoutState = useLayoutStore.getState();

const sampleMeta: WallpaperMeta = {
  id: 'bing:20261229',
  origin: 'bing',
  sourceKey: 'bing:zh-cn',
  title: '雪山日出',
  addedAt: 1,
  lastShownAt: 1,
  favorite: false,
  banned: false,
  hasBlob: true,
  avgColor: '#334455',
};

const favoriteMeta: WallpaperMeta = {
  ...sampleMeta,
  id: 'bing:20261228',
  title: '湖畔晨雾',
  favorite: true,
};

const localMeta: WallpaperMeta = {
  ...sampleMeta,
  id: 'local:img-1',
  origin: 'local',
  sourceKey: 'local',
  title: '桌面风景.jpg',
};

function resetState(overrides: Partial<ReturnType<typeof useLayoutStore.getState>> = {}) {
  useLayoutStore.setState(
    {
      ...initialLayoutState,
      isSettingsOpen: false,
      general: {
        ...initialLayoutState.general,
        searchEngine: 'google',
      },
      wallpaper: {
        ...initialLayoutState.wallpaper,
        source: 'bing',
        unsplashKey: 'demo-key-1234',
        unsplashTopic: 'wallpapers',
        wallhavenTopic: 'landscape',
        colorId: 'mist',
        customColor: '',
      },
      ...overrides,
    },
    true,
  );
  useWallpaperRuntime.setState({
    current: sampleMeta,
    status: 'ready',
    error: null,
    busy: false,
    canGoBack: false,
    next: vi.fn().mockResolvedValue(undefined),
    show: vi.fn().mockResolvedValue(undefined),
    togglePaused: vi.fn().mockResolvedValue(undefined),
    toggleFavorite: vi.fn().mockResolvedValue(undefined),
    removeImage: vi.fn().mockResolvedValue(undefined),
    downloadOriginal: vi.fn().mockResolvedValue(undefined),
    dislikeCurrent: vi.fn().mockResolvedValue(undefined),
    retrySource: vi.fn().mockResolvedValue(undefined),
    refillSource: vi.fn().mockResolvedValue(undefined),
  });
}

describe('Settings drawer focus management and ARIA primitives', () => {
  beforeEach(() => {
    localStorage.clear();
    resetOverlayStackForTests();
    resetState();
  });

  afterEach(() => {
    cleanup();
    resetOverlayStackForTests();
    vi.restoreAllMocks();
  });

  it('exposes dialog semantics, traps Tab/Shift+Tab inside settings-drawer, and restores focus to trigger on close', () => {
    localStorage.setItem('shining_settings_tab', 'appearance');

    function Harness() {
      const toggleSettings = useLayoutStore((state) => state.toggleSettings);
      return (
        <div>
          <button type="button" data-testid="settings-trigger" onClick={toggleSettings}>
            打开设置
          </button>
          <SettingsPanel />
        </div>
      );
    }

    render(<Harness />);
    const trigger = screen.getByTestId('settings-trigger');
    trigger.focus();
    expect(document.activeElement).toBe(trigger);

    fireEvent.click(trigger);

    const dialog = screen.getByRole('dialog', { name: '设置' });
    expect(dialog.getAttribute('data-testid')).toBe('settings-drawer');
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(dialog.getAttribute('aria-labelledby')).toBe('settings-drawer-title');

    const closeButton = screen.getByRole('button', { name: '关闭设置' });
    expect(dialog.contains(document.activeElement)).toBe(true);
    expect(document.activeElement).toBe(closeButton);

    const panel = screen.getByRole('tabpanel');
    expect(panel.id).toBe('settings-panel-appearance');
    expect(panel.getAttribute('aria-labelledby')).toBe('settings-tab-appearance');

    const focusables = getFocusableElements(dialog);
    expect(focusables.length).toBeGreaterThan(2);
    const first = focusables[0];
    const last = focusables[focusables.length - 1];

    // Shift+Tab on first focusable element wraps to last
    first.focus();
    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(last);

    // Tab on last focusable element wraps to first
    fireEvent.keyDown(document, { key: 'Tab' });
    expect(document.activeElement).toBe(first);

    // Closing restores focus to trigger
    fireEvent.click(closeButton);
    expect(screen.queryByTestId('settings-drawer')).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it('supports WAI-ARIA Tabs roving tabindex and ArrowRight/ArrowLeft/Home/End navigation in SegmentedControl', () => {
    localStorage.setItem('shining_settings_tab', 'wallpaper');
    resetState({ isSettingsOpen: true });
    render(<SettingsPanel />);

    const wallpaperTab = screen.getByTestId('settings-tab-wallpaper');
    const appearanceTab = screen.getByTestId('settings-tab-appearance');
    const dataTab = screen.getByTestId('settings-tab-data');

    expect(wallpaperTab.getAttribute('role')).toBe('tab');
    expect(wallpaperTab.getAttribute('tabindex')).toBe('0');
    expect(wallpaperTab.getAttribute('aria-selected')).toBe('true');
    expect(wallpaperTab.getAttribute('aria-controls')).toBe('settings-panel-wallpaper');
    expect(appearanceTab.getAttribute('tabindex')).toBe('-1');
    expect(appearanceTab.getAttribute('aria-selected')).toBe('false');

    // ArrowRight moves focus and activates next tab
    wallpaperTab.focus();
    fireEvent.keyDown(wallpaperTab, { key: 'ArrowRight' });
    expect(document.activeElement).toBe(appearanceTab);
    expect(appearanceTab.getAttribute('aria-selected')).toBe('true');
    expect(appearanceTab.getAttribute('tabindex')).toBe('0');
    expect(wallpaperTab.getAttribute('tabindex')).toBe('-1');
    expect(screen.getByRole('tabpanel').id).toBe('settings-panel-appearance');

    // End jumps to last tab
    fireEvent.keyDown(appearanceTab, { key: 'End' });
    expect(document.activeElement).toBe(dataTab);
    expect(dataTab.getAttribute('aria-selected')).toBe('true');
    expect(screen.getByRole('tabpanel').id).toBe('settings-panel-data');

    // ArrowRight on last tab wraps to first tab
    fireEvent.keyDown(dataTab, { key: 'ArrowRight' });
    expect(document.activeElement).toBe(wallpaperTab);
    expect(wallpaperTab.getAttribute('aria-selected')).toBe('true');

    // ArrowLeft on first tab wraps to last tab
    fireEvent.keyDown(wallpaperTab, { key: 'ArrowLeft' });
    expect(document.activeElement).toBe(dataTab);
    expect(dataTab.getAttribute('aria-selected')).toBe('true');

    // Home jumps back to first tab
    fireEvent.keyDown(dataTab, { key: 'Home' });
    expect(document.activeElement).toBe(wallpaperTab);
    expect(wallpaperTab.getAttribute('aria-selected')).toBe('true');
  });

  it('cancels Unsplash key editing on Escape without closing settings-drawer, then closes drawer on second Escape', () => {
    localStorage.setItem('shining_settings_tab', 'wallpaper');
    resetState({
      isSettingsOpen: true,
      wallpaper: {
        ...initialLayoutState.wallpaper,
        source: 'unsplash',
        unsplashKey: 'demo-key-1234',
      },
    });
    render(<SettingsPanel />);

    const editButton = screen.getByRole('button', { name: '修改' });
    fireEvent.click(editButton);

    const keyInput = screen.getByTestId('unsplash-key-input') as HTMLInputElement;
    keyInput.focus();
    fireEvent.change(keyInput, { target: { value: 'unsaved-key-9999' } });
    expect(keyInput.value).toBe('unsaved-key-9999');

    // First Escape cancels editing and keeps SettingsPanel open
    fireEvent.keyDown(keyInput, { key: 'Escape' });
    expect(screen.queryByTestId('unsplash-key-input')).toBeNull();
    expect(screen.getByTestId('unsplash-key-status')).toBeTruthy();
    expect(useLayoutStore.getState().isSettingsOpen).toBe(true);
    expect(useLayoutStore.getState().wallpaper.unsplashKey).toBe('demo-key-1234');

    // Second Escape closes SettingsPanel
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(useLayoutStore.getState().isSettingsOpen).toBe(false);
    expect(screen.queryByTestId('settings-drawer')).toBeNull();
  });

  it('exposes menu ARIA semantics on CurrentWallpaperCard More menu and restores focus on Escape', () => {
    render(<CurrentWallpaperCard />);

    const moreButton = screen.getByRole('button', { name: '更多' });
    expect(moreButton.getAttribute('aria-haspopup')).toBe('menu');
    expect(moreButton.getAttribute('aria-expanded')).toBe('false');

    fireEvent.click(moreButton);
    expect(moreButton.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByRole('menu', { name: '当前壁纸更多操作' })).toBeTruthy();

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('menu')).toBeNull();
    expect(moreButton.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(moreButton);
  });

  it('keeps RecentStrip, LocalOptions, and FavoritesOptions tile action buttons focusable with Chinese labels', () => {
    const { container } = render(
      <div>
        <RecentStrip recent={[sampleMeta, favoriteMeta]} />
        <LocalOptions locals={[localMeta]} addLocalFiles={vi.fn().mockResolvedValue(undefined)} />
        <FavoritesOptions favorites={[favoriteMeta]} />
      </div>,
    );

    const recentFavoriteBtn = screen.getByRole('button', { name: '收藏' });
    const deleteLocalBtn = screen.getByRole('button', { name: '删除本地图片' });
    const unfavoriteBtns = screen.getAllByRole('button', { name: '取消收藏' });
    expect(unfavoriteBtns).toHaveLength(2);

    for (const btn of [recentFavoriteBtn, deleteLocalBtn, ...unfavoriteBtns]) {
      expect(btn.className).not.toContain('hidden');
      expect(btn.className).toContain('opacity-0');
      expect(btn.className).toContain('group-focus-within:opacity-100');
      expect(btn.className).toContain('focus-visible:opacity-100');
      expect(getFocusableElements(container)).toContain(btn);
    }
  });

  it('renders Switch with role="switch" and focus-visible indicator, and exposes aria-pressed and inset focus-within ring on wallpaper tiles', () => {
    const setWallpaper = vi.fn();
    render(
      <div>
        <label htmlFor="test-switch">示例开关</label>
        <Switch id="test-switch" checked={true} onChange={vi.fn()} />
        <SourceGrid favorites={1} locals={2} />
        <ColorOptions
          wallpaper={{ ...initialLayoutState.wallpaper, source: 'color', colorId: 'mist', customColor: '' }}
          setWallpaper={setWallpaper}
          prepared={0}
          refilling={false}
          onRetry={vi.fn()}
        />
      </div>,
    );

    const toggle = screen.getByRole('switch', { name: '示例开关' });
    expect(toggle.className).toContain('focus-visible:ring-2');

    expect(screen.getByTestId('wallpaper-source-bing').getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByTestId('wallpaper-source-color').getAttribute('aria-pressed')).toBe('false');

    expect(screen.getByTestId('color-mist').getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByTestId('color-midnight').getAttribute('aria-pressed')).toBe('false');

    const customColorInput = screen.getByLabelText('自定义颜色');
    expect(customColorInput.getAttribute('data-testid')).toBe('custom-color');
    const customColorLabel = customColorInput.closest('label');
    expect(customColorLabel?.className).toContain('focus-within:ring-2');
    expect(customColorLabel?.className).toContain('focus-within:ring-inset');
  });

  it('associates text inputs with labels in SearchTab, WidgetsTab, UnsplashOptions, and WallhavenOptions', () => {
    act(() => {
      useLayoutStore.setState({
        ...useLayoutStore.getState(),
        general: {
          ...useLayoutStore.getState().general,
          searchEngine: 'custom',
        },
      });
    });

    render(
      <div>
        <SearchTab />
        <WidgetsTab />
        <UnsplashOptions
          wallpaper={{
            ...initialLayoutState.wallpaper,
            source: 'unsplash',
            unsplashTopic: 'custom',
            unsplashKey: '',
          }}
          setWallpaper={vi.fn()}
          prepared={0}
          refilling={false}
          onRetry={vi.fn()}
        />
        <WallhavenOptions
          wallpaper={{
            ...initialLayoutState.wallpaper,
            source: 'wallhaven',
            wallhavenTopic: 'custom',
          }}
          setWallpaper={vi.fn()}
          prepared={0}
          refilling={false}
          onRetry={vi.fn()}
        />
      </div>,
    );

    fireEvent.click(screen.getByTestId('custom-engine-add-button'));
    const customEngineTemplateInput = screen.getByLabelText('搜索链接模板') as HTMLInputElement;
    expect(customEngineTemplateInput.id).toBe('custom-engine-template');

    const weatherCityInput = screen.getByLabelText(/当前：/) as HTMLInputElement;
    expect(weatherCityInput.id).toBe('weather-city-input');
    expect(weatherCityInput.getAttribute('data-testid')).toBe('weather-city-input');

    expect(screen.getByLabelText('Unsplash 自定义关键词').getAttribute('data-testid')).toBe(
      'unsplash-keyword',
    );
    expect(screen.getByLabelText('Unsplash Access Key').getAttribute('data-testid')).toBe(
      'unsplash-key-input',
    );
    expect(screen.getByLabelText('精选 4K 自定义关键词').getAttribute('data-testid')).toBe(
      'wallhaven-keyword',
    );
  });
});
