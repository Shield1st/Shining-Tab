// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';

const engineMock = vi.hoisted(() => ({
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
  addLocalImages: vi.fn(),
  clearCache: vi.fn(),
  exportForBackup: vi.fn(),
  importFromBackup: vi.fn(),
  migrateLegacyLocalWallpaper: vi.fn(),
}));

vi.mock('./index', () => ({
  wallpaperEngine: engineMock,
  engineConfigFrom: (settings: { source: string }) => ({
    source: settings.source,
    rotation: 'manual',
    query: 'zh-CN',
  }),
  isNewBrowserSession: async () => false,
  reportUnsplashDownload: async () => undefined,
}));

import { useWallpaperRuntime } from './runtime';
import { useToastStore } from '../store/toastStore';
import type { Displayed, WallpaperMeta } from './types';

const meta = (id: string): WallpaperMeta => ({
  id,
  origin: 'wallhaven',
  sourceKey: 'wallhaven:landscape|1m',
  addedAt: 1,
  lastShownAt: 0,
  favorite: false,
  banned: false,
  hasBlob: true,
  avgColor: '#334455',
});

const flushMicrotasks = async (rounds = 6) => {
  for (let index = 0; index < rounds; index += 1) await Promise.resolve();
};

describe('wallpaper runtime display ordering', () => {
  let decodeResolvers: Array<() => void>;
  let engineResolvers: Array<PromiseWithResolvers<Displayed>>;

  beforeEach(() => {
    decodeResolvers = [];
    engineResolvers = [];

    class FakeImage {
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      decode() {
        const { promise, resolve } = Promise.withResolvers<void>();
        decodeResolvers.push(resolve);
        return promise;
      }
      set src(_value: string) {
        // Preload settles through decode() so the test controls the timing.
      }
    }
    vi.stubGlobal('Image', FakeImage);

    let created = 0;
    vi.spyOn(URL, 'createObjectURL').mockImplementation(() => `blob:${++created}`);
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);

    engineMock.show.mockImplementation(() => {
      const deferred = Promise.withResolvers<Displayed>();
      engineResolvers.push(deferred);
      return deferred.promise;
    });
    engineMock.getState.mockResolvedValue({
      currentId: null,
      back: [],
      forward: [],
      queues: {},
      lastRotatedAt: 0,
      failures: {},
    });
  });

  it('B4 a slow decode never paints over a newer image and its objectURL is revoked', async () => {
    const store = useWallpaperRuntime;

    const first = store.getState().show('wh:first');
    await flushMicrotasks();
    engineResolvers[0].resolve({ meta: meta('wh:first'), blob: new Blob(['first']) });
    await flushMicrotasks();
    expect(decodeResolvers).toHaveLength(1);

    const second = store.getState().show('wh:second');
    await flushMicrotasks();
    engineResolvers[1].resolve({ meta: meta('wh:second'), blob: new Blob(['second']) });
    await flushMicrotasks();
    expect(decodeResolvers).toHaveLength(2);

    // The second image finishes first and becomes current.
    decodeResolvers[1]();
    await flushMicrotasks();
    expect(store.getState().current?.id).toBe('wh:second');
    expect(store.getState().url).toBe('blob:2');

    // The first finishes later: its result must be dropped and its URL revoked.
    decodeResolvers[0]();
    await first;
    await second;
    await flushMicrotasks();
    expect(store.getState().current?.id).toBe('wh:second');
    expect(store.getState().url).toBe('blob:2');
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:1');
  });

  it('refillSource surfaces busy message when manual lock wait expires while keeping active wallpaper', async () => {
    const store = useWallpaperRuntime;
    useToastStore.setState({ toasts: [] });
    const activeMeta = meta('wh:active');
    store.setState({ current: activeMeta, url: 'blob:active', status: 'ready', error: null });
    engineMock.refill.mockResolvedValueOnce({
      status: 'busy',
      added: [],
      message: '壁纸正在更新中，请稍后再试',
    });

    await store.getState().refillSource();

    expect(store.getState().current?.id).toBe('wh:active');
    expect(store.getState().status).toBe('ready');
    expect(useToastStore.getState().toasts.at(-1)?.message).toBe('壁纸正在更新中，请稍后再试');
  });
});
