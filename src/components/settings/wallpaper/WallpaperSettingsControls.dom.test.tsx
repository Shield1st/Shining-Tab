// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useLayoutStore } from '../../../store/layoutStore';
import { useWallpaperRuntime } from '../../../wallpaper/runtime';
import type { WallpaperMeta } from '../../../wallpaper/types';
import { SettingsPanel } from '../../SettingsPanel';
import { smallButtonClass } from '../ui/styles';
import { CurrentWallpaperCard } from './CurrentWallpaperCard';
import { LocalOptions } from './LocalOptions';
import { SourceGrid } from './SourceGrid';
import { SourceStatus } from './SourceStatus';
import { StorageSection } from './StorageSection';
import { UnsplashOptions } from './UnsplashOptions';

vi.mock('../WallpaperThumb', () => ({
  WallpaperThumb: ({ alt }: { alt: string }) => <div data-testid="mock-thumb">{alt}</div>,
}));

const initialLayoutState = useLayoutStore.getState();

const sampleMeta: WallpaperMeta = {
  id: 'bing:20261116',
  origin: 'bing',
  sourceKey: 'bing:zh-cn',
  title: '雪山清晨',
  addedAt: 1,
  lastShownAt: 1,
  favorite: false,
  banned: false,
  hasBlob: true,
  avgColor: '#334455',
};

describe('Wallpaper settings dark hover styles and CurrentWallpaperCard popover dismissal', () => {
  beforeEach(() => {
    useLayoutStore.setState(
      {
        ...initialLayoutState,
        isSettingsOpen: true,
        wallpaper: {
          ...initialLayoutState.wallpaper,
          source: 'bing',
          paused: false,
        },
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
      togglePaused: vi.fn().mockResolvedValue(undefined),
      toggleFavorite: vi.fn().mockResolvedValue(undefined),
      downloadOriginal: vi.fn().mockResolvedValue(undefined),
      dislikeCurrent: vi.fn().mockResolvedValue(undefined),
    });
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('includes dark:hover:bg-white/15 on unselected SourceGrid cards, CurrentWallpaperCard actions, and smallButtonClass', () => {
    render(
      <div>
        <SourceGrid favorites={2} locals={1} />
        <CurrentWallpaperCard />
        <StorageSection count={3} bytes={1024 * 1024} refresh={vi.fn().mockResolvedValue(undefined)} />
      </div>,
    );

    const activeSource = screen.getByTestId('wallpaper-source-bing');
    const unselectedSource = screen.getByTestId('wallpaper-source-wallhaven');
    expect(activeSource.className).toContain('bg-[var(--accent)]');
    expect(unselectedSource.className).toContain('dark:hover:bg-white/15');

    for (const label of ['收藏', '固定', '下一张']) {
      expect(screen.getByRole('button', { name: label }).className).toContain('dark:hover:bg-white/15');
    }
    expect(screen.getByTitle('更多').className).toContain('dark:hover:bg-white/15');

    expect(smallButtonClass).toContain('dark:hover:bg-white/15');
    expect(screen.getByRole('button', { name: '清理缓存' }).className).toContain('dark:hover:bg-white/15');
  });

  it('closes CurrentWallpaperCard More menu on outside mousedown', () => {
    render(
      <div>
        <div data-testid="outside">outside</div>
        <CurrentWallpaperCard />
      </div>,
    );

    fireEvent.click(screen.getByTitle('更多'));
    expect(screen.getByRole('button', { name: '下载原图' })).toBeTruthy();

    fireEvent.mouseDown(screen.getByTestId('outside'));
    expect(screen.queryByRole('button', { name: '下载原图' })).toBeNull();
  });

  it('closes CurrentWallpaperCard More menu on first Escape without closing SettingsPanel, then closes SettingsPanel on second Escape', () => {
    localStorage.setItem('shining_settings_tab', 'wallpaper');
    render(<SettingsPanel />);

    expect(screen.getByTestId('settings-drawer')).toBeTruthy();

    const moreButton = screen.getByTitle('更多');
    fireEvent.click(moreButton);
    expect(screen.getByRole('button', { name: '下载原图' })).toBeTruthy();

    // First Escape closes only the popover; SettingsPanel remains open.
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('button', { name: '下载原图' })).toBeNull();
    expect(useLayoutStore.getState().isSettingsOpen).toBe(true);
    expect(screen.getByTestId('settings-drawer')).toBeTruthy();

    // Second Escape closes the SettingsPanel.
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(useLayoutStore.getState().isSettingsOpen).toBe(false);
    expect(screen.queryByTestId('settings-drawer')).toBeNull();
  });

  it('replaces Unsplash sort SegmentedControl with HintText in custom keyword mode and restores it on preset topics', () => {
    const setWallpaper = vi.fn();
    const baseWallpaper = {
      ...initialLayoutState.wallpaper,
      source: 'unsplash' as const,
      unsplashTopic: 'custom' as const,
      unsplashCustom: 'mountain lake',
      unsplashOrder: 'latest' as const,
      unsplashKey: 'demo-key-1234',
    };

    const { rerender } = render(
      <UnsplashOptions
        wallpaper={baseWallpaper}
        setWallpaper={setWallpaper}
        prepared={3}
        refilling={false}
        onRetry={vi.fn()}
      />,
    );

    expect(screen.queryByTestId('unsplash-order-popular')).toBeNull();
    expect(screen.queryByTestId('unsplash-order-latest')).toBeNull();
    const sortHint = screen.getByText('按相关度与点赞数');
    expect(sortHint.hasAttribute('data-settings-hint')).toBe(true);
    expect(sortHint.closest('[data-settings-block]')).toBeNull();

    rerender(
      <UnsplashOptions
        wallpaper={{ ...baseWallpaper, unsplashTopic: 'wallpapers' }}
        setWallpaper={setWallpaper}
        prepared={3}
        refilling={false}
        onRetry={vi.fn()}
      />,
    );

    expect(screen.queryByText('按相关度与点赞数')).toBeNull();
    const latestButton = screen.getByTestId('unsplash-order-latest');
    expect(latestButton.getAttribute('aria-pressed')).toBe('true');
  });

  it('renders LocalOptions empty state with HintText outside local-grid', () => {
    render(<LocalOptions locals={[]} addLocalFiles={vi.fn().mockResolvedValue(undefined)} />);

    const grid = screen.getByTestId('local-grid');
    const emptyHint = screen.getByText('添加几张你喜欢的图片，将按更换频率轮换');
    expect(emptyHint.hasAttribute('data-settings-hint')).toBe(true);
    expect(grid.contains(emptyHint)).toBe(false);
  });

  it('renders SourceStatus retry button without stray middot', () => {
    const onRetry = vi.fn();
    render(
      <SourceStatus
        prepared={0}
        failure={{ message: '网络不可用', lastAt: Date.now() }}
        refilling={false}
        onRetry={onRetry}
      />,
    );

    const retryButton = screen.getByRole('button', { name: '重试' });
    expect(retryButton.textContent?.trim()).toBe('重试');
    expect(retryButton.textContent).not.toContain('·');

    fireEvent.click(retryButton);
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});
