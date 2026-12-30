import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen } from '@testing-library/react';

const { engineMock } = vi.hoisted(() => ({
  engineMock: {
    getThumb: vi.fn(),
    getBlob: vi.fn(),
    getThumbs: vi.fn(),
  },
}));

vi.mock('../../wallpaper', () => ({
  wallpaperEngine: engineMock,
}));

describe('WallpaperThumb', () => {
  let createdUrls: number;

  beforeEach(() => {
    vi.clearAllMocks();
    createdUrls = 0;
    vi.spyOn(URL, 'createObjectURL').mockImplementation(() => `blob:thumb-${++createdUrls}`);
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('coalesces concurrently mounted thumbnails into 1 getThumbs() call and revokes object URLs on unmount', async () => {
    const blobA = new Blob(['a'], { type: 'image/webp' });
    const blobB = new Blob(['b'], { type: 'image/jpeg' });
    engineMock.getThumbs.mockResolvedValueOnce(
      new Map<string, Blob | null>([
        ['bing:a', blobA],
        ['bing:b', blobB],
        ['bing:missing', null],
      ]),
    );

    const { WallpaperThumb } = await import('./WallpaperThumb');
    const { unmount } = render(
      <div>
        <WallpaperThumb id="bing:a" alt="thumb-a-1" />
        <WallpaperThumb id="bing:b" alt="thumb-b" />
        <WallpaperThumb id="bing:a" alt="thumb-a-2" />
        <WallpaperThumb id="bing:missing" alt="thumb-missing" />
      </div>,
    );

    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(engineMock.getThumbs).toHaveBeenCalledTimes(1);
    expect(engineMock.getThumbs).toHaveBeenCalledWith(['bing:a', 'bing:b', 'bing:missing']);
    expect(engineMock.getThumb).not.toHaveBeenCalled();
    expect(engineMock.getBlob).not.toHaveBeenCalled();

    expect(screen.getByRole('img', { name: 'thumb-a-1' }).style.backgroundImage).toContain('blob:thumb-1');
    expect(screen.getByRole('img', { name: 'thumb-a-2' }).style.backgroundImage).toContain('blob:thumb-2');
    expect(screen.getByRole('img', { name: 'thumb-b' }).style.backgroundImage).toContain('blob:thumb-3');
    expect(screen.getByRole('img', { name: 'thumb-missing' }).style.backgroundImage).toBe('');

    unmount();
    expect(URL.revokeObjectURL).toHaveBeenCalledTimes(3);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:thumb-1');
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:thumb-2');
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:thumb-3');
  });

  it('keeps placeholder state without unhandled rejection when getThumbs rejects', async () => {
    engineMock.getThumbs.mockRejectedValueOnce(new Error('IndexedDB unavailable'));

    const { WallpaperThumb } = await import('./WallpaperThumb');
    render(<WallpaperThumb id="bing:broken" alt="thumb-broken" />);

    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(engineMock.getThumbs).toHaveBeenCalledWith(['bing:broken']);
    expect(screen.getByRole('img', { name: 'thumb-broken' }).style.backgroundImage).toBe('');
  });
});
