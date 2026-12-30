import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, renderHook } from '@testing-library/react';
import type { WallpaperLibrarySnapshot, WallpaperMeta } from '../../wallpaper/types';

const { engineMock } = vi.hoisted(() => ({
  engineMock: {
    list: vi.fn(),
    stats: vi.fn(),
    getLibrarySnapshot: vi.fn(),
  },
}));

vi.mock('../../wallpaper', () => ({
  wallpaperEngine: engineMock,
}));

const meta = (id: string, overrides: Partial<WallpaperMeta> = {}): WallpaperMeta => ({
  id,
  origin: 'bing',
  sourceKey: 'bing:zh-cn',
  addedAt: 1,
  lastShownAt: 1,
  favorite: false,
  banned: false,
  hasBlob: true,
  bytes: 1024,
  ...overrides,
});

describe('useWallpaperLibrary', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('refreshes library lists and stats via a single getLibrarySnapshot() call without list() or stats() scans', async () => {
    const snapshot: WallpaperLibrarySnapshot = {
      locals: [meta('local:1', { origin: 'local', sourceKey: 'local' })],
      favorites: [meta('bing:fav', { favorite: true })],
      recent: [meta('bing:recent', { lastShownAt: 500 })],
      stats: { count: 3, bytes: 3072, failures: {} },
    };
    engineMock.getLibrarySnapshot.mockResolvedValue(snapshot);

    const { useWallpaperLibrary } = await import('./useWallpaperLibrary');
    const { result } = renderHook(() => useWallpaperLibrary());

    await act(async () => {
      vi.advanceTimersByTime(0);
      await Promise.resolve();
    });

    expect(engineMock.getLibrarySnapshot).toHaveBeenCalledTimes(1);
    expect(engineMock.list).not.toHaveBeenCalled();
    expect(engineMock.stats).not.toHaveBeenCalled();
    expect(result.current.locals).toEqual(snapshot.locals);
    expect(result.current.favorites).toEqual(snapshot.favorites);
    expect(result.current.recent).toEqual(snapshot.recent);
    expect(result.current.stats).toEqual(snapshot.stats);
  });

  it('keeps empty state and logs warning without unhandled rejection when getLibrarySnapshot fails', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const dbError = new Error('IndexedDB read failed');
    engineMock.getLibrarySnapshot.mockRejectedValueOnce(dbError);

    const { useWallpaperLibrary } = await import('./useWallpaperLibrary');
    const { result } = renderHook(() => useWallpaperLibrary());

    await act(async () => {
      vi.advanceTimersByTime(0);
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(warnSpy).toHaveBeenCalledWith(
      '[useWallpaperLibrary] failed to refresh wallpaper library',
      dbError,
    );
    expect(result.current.locals).toEqual([]);
    expect(result.current.favorites).toEqual([]);
    expect(result.current.recent).toEqual([]);
    expect(result.current.stats).toEqual({ count: 0, bytes: 0, failures: {} });
  });
});
