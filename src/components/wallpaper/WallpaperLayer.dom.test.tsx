import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen } from '@testing-library/react';
import type { Displayed, WallpaperMeta } from '../../wallpaper/types';

const { engineMock } = vi.hoisted(() => ({
  engineMock: {
    show: vi.fn(),
    getState: vi.fn(),
    stats: vi.fn(),
    next: vi.fn(),
    previous: vi.fn(),
    getBlob: vi.fn(),
    setFavorite: vi.fn(),
    refill: vi.fn(),
    ban: vi.fn(),
    remove: vi.fn(),
    showFromSource: vi.fn(),
    resolveOnLoad: vi.fn(),
    list: vi.fn(),
    getThumb: vi.fn(),
    getThumbs: vi.fn(),
    getLibrarySnapshot: vi.fn(),
    addLocalImages: vi.fn(),
    clearCache: vi.fn(),
    exportForBackup: vi.fn(),
    importFromBackup: vi.fn(),
    migrateLegacyLocalWallpaper: vi.fn(),
  },
}));

vi.mock('../../wallpaper/index', () => ({
  wallpaperEngine: engineMock,
  engineConfigFrom: () => ({ source: 'bing', rotation: 'daily', query: 'zh-CN' }),
  isNewBrowserSession: vi.fn(async () => false),
  reportUnsplashDownload: vi.fn(async () => undefined),
}));

const meta = (id: string): WallpaperMeta => ({
  id,
  origin: 'bing',
  sourceKey: 'bing:zh-cn',
  addedAt: 1,
  lastShownAt: 1,
  favorite: false,
  banned: false,
  hasBlob: true,
  avgColor: '#223344',
});

describe('WallpaperLayer URL revocation synchronization', () => {
  let createdUrls: number;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
    localStorage.clear();
    createdUrls = 0;

    class InstantDecodeImage {
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      decode() {
        return Promise.resolve();
      }
      set src(_value: string) {
        // settles via decode()
      }
    }
    vi.stubGlobal('Image', InstantDecodeImage);
    vi.spyOn(URL, 'createObjectURL').mockImplementation(() => `blob:wp-${++createdUrls}`);
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('keeps the outgoing blob URL valid throughout the 320 ms crossfade and revokes it only after unmount', async () => {
    vi.resetModules();
    const [{ WallpaperLayer }, { useWallpaperRuntime }, { useLayoutStore }] = await Promise.all([
      import('./WallpaperLayer'),
      import('../../wallpaper/runtime'),
      import('../../store/layoutStore'),
    ]);

    useLayoutStore.getState().setWallpaperSettings({ source: 'bing' });
    render(<WallpaperLayer />);

    engineMock.show.mockResolvedValueOnce({
      meta: meta('bing:1'),
      blob: new Blob(['first']),
      canGoBack: false,
    } satisfies Displayed);
    await act(async () => {
      await useWallpaperRuntime.getState().show('bing:1');
      vi.advanceTimersByTime(10);
    });
    expect(screen.getAllByTestId('wallpaper-image')).toHaveLength(1);
    expect(screen.getByTestId('wallpaper-image').getAttribute('data-wallpaper-url')).toBe('blob:wp-1');

    // Switch to second wallpaper: both layers stay mounted during the 320 ms crossfade.
    engineMock.show.mockResolvedValueOnce({
      meta: meta('bing:2'),
      blob: new Blob(['second']),
      canGoBack: true,
    } satisfies Displayed);
    await act(async () => {
      await useWallpaperRuntime.getState().show('bing:2');
      vi.advanceTimersByTime(0);
    });
    expect(screen.getAllByTestId('wallpaper-image').map((el) => el.getAttribute('data-wallpaper-url'))).toEqual([
      'blob:wp-1',
      'blob:wp-2',
    ]);

    // At 300 ms (previously the premature revoke deadline), outgoing layer is still mounted and URL is NOT revoked.
    await act(async () => {
      vi.advanceTimersByTime(300);
    });
    expect(screen.getAllByTestId('wallpaper-image')).toHaveLength(2);
    expect(URL.revokeObjectURL).not.toHaveBeenCalledWith('blob:wp-1');

    // Once the 320 ms crossfade completes and the outgoing layer unmounts, blob:wp-1 is revoked.
    await act(async () => {
      vi.advanceTimersByTime(25);
    });
    expect(screen.getAllByTestId('wallpaper-image').map((el) => el.getAttribute('data-wallpaper-url'))).toEqual([
      'blob:wp-2',
    ]);
    expect(URL.revokeObjectURL).toHaveBeenCalledTimes(1);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:wp-1');
  });

  it('revokes outgoing URL when WallpaperLayer unmounts early without revoking the active URL', async () => {
    vi.resetModules();
    const [{ WallpaperLayer }, { useWallpaperRuntime }, { useLayoutStore }] = await Promise.all([
      import('./WallpaperLayer'),
      import('../../wallpaper/runtime'),
      import('../../store/layoutStore'),
    ]);

    useLayoutStore.getState().setWallpaperSettings({ source: 'bing' });
    const { unmount } = render(<WallpaperLayer />);

    engineMock.show.mockResolvedValueOnce({
      meta: meta('bing:1'),
      blob: new Blob(['first']),
      canGoBack: false,
    } satisfies Displayed);
    await act(async () => {
      await useWallpaperRuntime.getState().show('bing:1');
      vi.advanceTimersByTime(0);
    });

    engineMock.show.mockResolvedValueOnce({
      meta: meta('bing:2'),
      blob: new Blob(['second']),
      canGoBack: true,
    } satisfies Displayed);
    await act(async () => {
      await useWallpaperRuntime.getState().show('bing:2');
      vi.advanceTimersByTime(100);
    });
    expect(URL.revokeObjectURL).not.toHaveBeenCalled();

    unmount();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:wp-1');
    expect(URL.revokeObjectURL).not.toHaveBeenCalledWith('blob:wp-2');
  });
});
