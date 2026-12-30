// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useLayoutStore } from '../../../store/layoutStore';
import { useWallpaperRuntime } from '../../../wallpaper/runtime';
import type { WallpaperMeta } from '../../../wallpaper/types';
import { SettingsPanel } from '../../SettingsPanel';
import { smallButtonClass } from '../ui/styles';
import { CurrentWallpaperCard } from './CurrentWallpaperCard';
import { SourceGrid } from './SourceGrid';
import { StorageSection } from './StorageSection';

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
});
