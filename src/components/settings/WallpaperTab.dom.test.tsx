import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render } from '@testing-library/react';
import { DEFAULT_WALLPAPER_SETTINGS, useLayoutStore } from '../../store/layoutStore';

const { engineMock } = vi.hoisted(() => ({
  engineMock: {
    list: vi.fn(),
    getLibrarySnapshot: vi.fn(),
    getThumbs: vi.fn(),
    addLocalImages: vi.fn(),
  },
}));

vi.mock('../../wallpaper', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../wallpaper')>();
  return {
    ...actual,
    wallpaperEngine: engineMock,
  };
});

describe('WallpaperTab IndexedDB error handling', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useLayoutStore.setState({
      wallpaper: { ...DEFAULT_WALLPAPER_SETTINGS, source: 'bing' },
    });
    engineMock.getLibrarySnapshot.mockResolvedValue({
      locals: [],
      favorites: [],
      recent: [],
      stats: { count: 0, bytes: 0, failures: {} },
    });
    engineMock.getThumbs.mockResolvedValue(new Map());
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('catches wallpaperEngine.list rejections without emitting an unhandled rejection', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const listError = new Error('IndexedDB list failed');
    engineMock.list.mockRejectedValueOnce(listError);

    const { WallpaperTab } = await import('./WallpaperTab');
    render(<WallpaperTab />);

    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(engineMock.list).toHaveBeenCalledTimes(1);
    expect(warnSpy).toHaveBeenCalledWith(
      '[WallpaperTab] failed to list prepared wallpapers',
      listError,
    );
  });
});
