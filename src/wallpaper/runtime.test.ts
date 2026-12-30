// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { UNSPLASH_MISSING_KEY_MESSAGE } from './providers/unsplash';
import type { Displayed, WallpaperMeta } from './types';

const { engineMock, reportUnsplashDownloadMock, isNewBrowserSessionMock } = vi.hoisted(() => ({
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
  reportUnsplashDownloadMock: vi.fn(async () => undefined),
  isNewBrowserSessionMock: vi.fn(async () => false),
}));

vi.mock('idb-keyval', () => ({
  get: vi.fn(async () => undefined),
  del: vi.fn(async () => undefined),
}));

vi.mock('./index', () => ({
  wallpaperEngine: engineMock,
  engineConfigFrom: (settings: {
    source: string;
    paused?: boolean;
    rotation?: string;
    bingMarket?: string;
    wallhavenTopic?: string;
    wallhavenRange?: string;
    unsplashTopic?: string;
    unsplashOrder?: string;
    unsplashKey?: string;
  }) => {
    const source = settings.source === 'color' ? 'bing' : settings.source;
    const query =
      source === 'bing'
        ? (settings.bingMarket ?? 'zh-CN')
        : source === 'wallhaven'
          ? `${settings.wallhavenTopic ?? 'landscape'}|${settings.wallhavenRange ?? '1M'}`
          : source === 'unsplash'
            ? `topic:${settings.unsplashTopic ?? 'wallpapers'}|${settings.unsplashOrder ?? 'popular'}`
            : '';
    return {
      source,
      rotation: settings.paused ? 'manual' : (settings.rotation ?? 'manual'),
      query,
      apiKey: source === 'unsplash' ? settings.unsplashKey || undefined : undefined,
    };
  },
  isNewBrowserSession: isNewBrowserSessionMock,
  reportUnsplashDownload: reportUnsplashDownloadMock,
}));

const meta = (id: string, overrides: Partial<WallpaperMeta> = {}): WallpaperMeta => ({
  id,
  origin: 'wallhaven',
  sourceKey: 'wallhaven:landscape|1m',
  addedAt: 1,
  lastShownAt: 0,
  favorite: false,
  banned: false,
  hasBlob: true,
  avgColor: '#334455',
  ...overrides,
});

const flushMicrotasks = async (rounds = 8) => {
  for (let index = 0; index < rounds; index += 1) await Promise.resolve();
};

const loadModules = async () => {
  vi.resetModules();
  const [{ useWallpaperRuntime }, { useLayoutStore }, { useToastStore }] = await Promise.all([
    import('./runtime'),
    import('../store/layoutStore'),
    import('../store/toastStore'),
  ]);
  useToastStore.setState({ toasts: [] });
  return { useWallpaperRuntime, useLayoutStore, useToastStore };
};

describe('wallpaper runtime', () => {
  let deferDecode: boolean;
  let decodeResolvers: Array<() => void>;
  let createdUrls: number;

  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    localStorage.setItem('shining_legacy_wallpaper_migrated', '1');

    deferDecode = false;
    decodeResolvers = [];
    createdUrls = 0;

    class FakeImage {
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      decode() {
        if (!deferDecode) return Promise.resolve();
        const { promise, resolve } = Promise.withResolvers<void>();
        decodeResolvers.push(resolve);
        return promise;
      }
      set src(_value: string) {
        // Preload settles through decode().
      }
    }
    vi.stubGlobal('Image', FakeImage);

    vi.spyOn(URL, 'createObjectURL').mockImplementation(() => `blob:${++createdUrls}`);
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);

    engineMock.getState.mockResolvedValue({
      currentId: null,
      back: [],
      forward: [],
      queues: {},
      lastRotatedAt: 0,
      failures: {},
    });
    engineMock.stats.mockResolvedValue({ count: 0, bytes: 0, failures: {} });
    engineMock.refill.mockResolvedValue({ status: 'ok', added: [] });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('B4 a slow decode never paints over a newer image and its objectURL is revoked', async () => {
    deferDecode = true;
    const engineResolvers: Array<PromiseWithResolvers<Displayed>> = [];
    engineMock.show.mockImplementation(() => {
      const deferred = Promise.withResolvers<Displayed>();
      engineResolvers.push(deferred);
      return deferred.promise;
    });

    const { useWallpaperRuntime: store } = await loadModules();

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
    const { useWallpaperRuntime: store, useToastStore } = await loadModules();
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

  it('refillSource transitions empty-state retry to loading and recovers to ready when items are added', async () => {
    const { useWallpaperRuntime: store, useLayoutStore } = await loadModules();
    useLayoutStore.getState().setWallpaperSettings({ source: 'bing', bingMarket: 'zh-CN' });
    store.setState({ current: null, url: null, status: 'error', error: '网络不可用' });

    const deferred = Promise.withResolvers<{ status: string; added: string[]; message?: string }>();
    engineMock.refill.mockImplementationOnce(() => deferred.promise);
    engineMock.showFromSource.mockResolvedValueOnce({
      meta: meta('bing:recovered', { origin: 'bing', sourceKey: 'bing:zh-cn' }),
      blob: new Blob(['ok']),
    });

    const retryPromise = store.getState().refillSource();
    expect(store.getState().status).toBe('loading');
    expect(store.getState().error).toBeNull();

    deferred.resolve({ status: 'ok', added: ['bing:recovered'] });
    await retryPromise;

    expect(store.getState().status).toBe('ready');
    expect(store.getState().current?.id).toBe('bing:recovered');
    expect(store.getState().error).toBeNull();
  });

  it('refillSource rolls back empty-state retry to error on zero added items or thrown error', async () => {
    const { useWallpaperRuntime: store, useLayoutStore } = await loadModules();
    useLayoutStore.getState().setWallpaperSettings({ source: 'bing', bingMarket: 'zh-CN' });

    // Zero added items with explicit failure message.
    store.setState({ current: null, url: null, status: 'error', error: '旧错误' });
    engineMock.refill.mockResolvedValueOnce({ status: 'failed', added: [], message: '网络不可用' });
    await store.getState().refillSource();
    expect(store.getState().status).toBe('error');
    expect(store.getState().error).toBe('网络不可用');

    // Zero added items with no message falls back to stats/empty pool message.
    store.setState({ current: null, url: null, status: 'error', error: null });
    engineMock.refill.mockResolvedValueOnce({ status: 'ok', added: [] });
    await store.getState().refillSource();
    expect(store.getState().status).toBe('error');
    expect(store.getState().error).toBe('没有可用的壁纸');

    // Thrown error restores error status.
    store.setState({ current: null, url: null, status: 'error', error: null });
    engineMock.refill.mockRejectedValueOnce(new Error('连接超时'));
    await store.getState().refillSource();
    expect(store.getState().status).toBe('error');
    expect(store.getState().error).toBe('连接超时');
  });

  it('refillSource ignores stale empty-state retry results after source switch', async () => {
    const { useWallpaperRuntime: store, useLayoutStore } = await loadModules();
    useLayoutStore.getState().setWallpaperSettings({ source: 'bing', bingMarket: 'zh-CN' });
    store.setState({ current: null, url: null, status: 'error', error: '网络不可用' });

    const staleRefill = Promise.withResolvers<{ status: string; added: string[]; message?: string }>();
    engineMock.refill.mockImplementationOnce(() => staleRefill.promise);

    const retryPromise = store.getState().refillSource();
    expect(store.getState().status).toBe('loading');

    // User switches to wallhaven while bing retry is in flight.
    useLayoutStore.getState().setWallpaperSettings({ source: 'wallhaven', wallhavenTopic: 'landscape' });
    engineMock.showFromSource.mockResolvedValueOnce({
      meta: meta('wh:fresh'),
      blob: new Blob(['wh']),
    });
    await store
      .getState()
      .onSettingsChanged({ source: 'bing', query: 'zh-CN' }, { source: 'wallhaven', query: 'landscape|1M' });
    expect(store.getState().status).toBe('ready');
    expect(store.getState().current?.id).toBe('wh:fresh');

    // Stale bing retry fails later and must not overwrite wallhaven ready state.
    staleRefill.resolve({ status: 'failed', added: [], message: '网络不可用' });
    await retryPromise;
    expect(store.getState().status).toBe('ready');
    expect(store.getState().current?.id).toBe('wh:fresh');

    // Also test stale rejection after switching to color.
    store.setState({ current: null, url: null, status: 'error', error: '网络不可用' });
    const staleReject = Promise.withResolvers<{ status: string; added: string[]; message?: string }>();
    engineMock.refill.mockImplementationOnce(() => staleReject.promise);
    const secondRetry = store.getState().refillSource();
    expect(store.getState().status).toBe('loading');

    useLayoutStore.getState().setWallpaperSettings({ source: 'color' });
    await store
      .getState()
      .onSettingsChanged({ source: 'wallhaven', query: 'landscape|1M' }, { source: 'color', query: '' });
    expect(store.getState().status).toBe('ready');

    staleReject.reject(new Error('stale error'));
    await secondRetry;
    expect(store.getState().status).toBe('ready');
    expect(store.getState().error).toBeNull();
  });

  it('refillSource preserves ready status when an active wallpaper is already displayed', async () => {
    const { useWallpaperRuntime: store, useLayoutStore } = await loadModules();
    useLayoutStore.getState().setWallpaperSettings({ source: 'bing', bingMarket: 'zh-CN' });
    const activeMeta = meta('bing:active', { origin: 'bing', sourceKey: 'bing:zh-cn' });
    store.setState({ current: activeMeta, url: 'blob:active', status: 'ready', error: null });

    const deferred = Promise.withResolvers<{ status: string; added: string[]; message?: string }>();
    engineMock.refill.mockImplementationOnce(() => deferred.promise);

    const refillPromise = store.getState().refillSource();
    expect(store.getState().status).toBe('ready');

    deferred.resolve({ status: 'failed', added: [], message: '网络不可用' });
    await refillPromise;
    expect(store.getState().status).toBe('ready');
    expect(store.getState().current?.id).toBe('bing:active');
  });

  it('refillSource ignores duplicate concurrent retry calls for the same source', async () => {
    const { useWallpaperRuntime: store, useLayoutStore } = await loadModules();
    useLayoutStore.getState().setWallpaperSettings({ source: 'bing', bingMarket: 'zh-CN' });
    store.setState({ current: null, url: null, status: 'error', error: '网络不可用' });

    const deferred = Promise.withResolvers<{ status: string; added: string[]; message?: string }>();
    engineMock.refill.mockImplementationOnce(() => deferred.promise);

    const first = store.getState().refillSource();
    const duplicate = store.getState().refillSource();

    expect(store.getState().status).toBe('loading');
    expect(engineMock.refill).toHaveBeenCalledTimes(1);

    deferred.resolve({ status: 'failed', added: [], message: '网络不可用' });
    await Promise.all([first, duplicate]);
    expect(engineMock.refill).toHaveBeenCalledTimes(1);
    expect(store.getState().status).toBe('error');
  });

  it('deduplicates concurrent init() calls and resolves color source cleanly', async () => {
    const { useWallpaperRuntime: store, useLayoutStore } = await loadModules();
    useLayoutStore.getState().setWallpaperSettings({ source: 'bing' });

    const deferred = Promise.withResolvers<Displayed | null>();
    engineMock.resolveOnLoad.mockImplementation(() => deferred.promise);

    const p1 = store.getState().init();
    const p2 = store.getState().init();

    deferred.resolve({ meta: meta('bing:1', { origin: 'bing', sourceKey: 'bing:zh-cn' }), blob: new Blob(['a']) });
    await Promise.all([p1, p2]);
    // A subsequent init() call after completion is also deduplicated.
    await store.getState().init();

    expect(engineMock.resolveOnLoad).toHaveBeenCalledTimes(1);
    expect(store.getState().current?.id).toBe('bing:1');
    expect(store.getState().status).toBe('ready');

    // Fresh module initialized in color mode clears active state and skips resolveOnLoad.
    const colorMods = await loadModules();
    colorMods.useLayoutStore.getState().setWallpaperSettings({ source: 'color' });
    await colorMods.useWallpaperRuntime.getState().init();
    expect(colorMods.useWallpaperRuntime.getState().status).toBe('ready');
    expect(colorMods.useWallpaperRuntime.getState().current).toBeNull();
    expect(engineMock.resolveOnLoad).toHaveBeenCalledTimes(1);
  });

  it('init() falls back through showFromSource and scheduleRefill(true) when library is empty', async () => {
    vi.useFakeTimers();
    const { useWallpaperRuntime: store, useLayoutStore } = await loadModules();
    useLayoutStore.getState().setWallpaperSettings({ source: 'bing', bingMarket: 'zh-CN' });

    engineMock.resolveOnLoad.mockResolvedValueOnce(null);
    engineMock.showFromSource
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({
        meta: meta('bing:refilled', { origin: 'bing', sourceKey: 'bing:zh-cn' }),
        blob: new Blob(['img']),
      });
    engineMock.refill.mockResolvedValueOnce({ status: 'ok', added: ['bing:refilled'] });

    await store.getState().init();
    expect(store.getState().status).toBe('loading');
    expect(engineMock.showFromSource).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(2_000);
    await flushMicrotasks();

    expect(engineMock.refill).toHaveBeenCalledTimes(1);
    expect(engineMock.showFromSource).toHaveBeenCalledTimes(2);
    expect(store.getState().current?.id).toBe('bing:refilled');
    expect(store.getState().status).toBe('ready');
  });

  it('onSettingsChanged drops stale concurrent switch responses and cancels in-flight switches to color', async () => {
    const { useWallpaperRuntime: store, useLayoutStore } = await loadModules();
    const slowWallhaven = Promise.withResolvers<Displayed | null>();
    const fastBing = Promise.withResolvers<Displayed | null>();

    engineMock.showFromSource
      .mockImplementationOnce(() => slowWallhaven.promise)
      .mockImplementationOnce(() => fastBing.promise);

    useLayoutStore.getState().setWallpaperSettings({ source: 'wallhaven', wallhavenTopic: 'landscape' });
    const firstSwitch = store
      .getState()
      .onSettingsChanged({ source: 'bing', query: 'zh-CN' }, { source: 'wallhaven', query: 'landscape|1M' });

    useLayoutStore.getState().setWallpaperSettings({ source: 'bing', bingMarket: 'zh-CN' });
    const secondSwitch = store
      .getState()
      .onSettingsChanged({ source: 'wallhaven', query: 'landscape|1M' }, { source: 'bing', query: 'zh-CN' });

    fastBing.resolve({ meta: meta('bing:fast', { origin: 'bing', sourceKey: 'bing:zh-cn' }), blob: new Blob(['b']) });
    await secondSwitch;
    expect(store.getState().current?.id).toBe('bing:fast');

    // Stale Wallhaven response resolves later and must be ignored.
    slowWallhaven.resolve({ meta: meta('wh:stale'), blob: new Blob(['w']) });
    await firstSwitch;
    expect(store.getState().current?.id).toBe('bing:fast');

    // Switching to color cancels an in-flight remote switch and clears active wallpaper.
    const slowRemote = Promise.withResolvers<Displayed | null>();
    engineMock.showFromSource.mockImplementationOnce(() => slowRemote.promise);

    useLayoutStore.getState().setWallpaperSettings({ source: 'wallhaven', wallhavenTopic: 'landscape' });
    const remoteSwitch = store
      .getState()
      .onSettingsChanged({ source: 'bing', query: 'zh-CN' }, { source: 'wallhaven', query: 'landscape|1M' });

    useLayoutStore.getState().setWallpaperSettings({ source: 'color' });
    await store
      .getState()
      .onSettingsChanged({ source: 'wallhaven', query: 'landscape|1M' }, { source: 'color', query: '' });

    expect(store.getState().current).toBeNull();
    expect(store.getState().status).toBe('ready');
    expect(store.getState().busy).toBe(false);

    slowRemote.resolve({ meta: meta('wh:ignored'), blob: new Blob(['x']) });
    await remoteSwitch;
    expect(store.getState().current).toBeNull();
    expect(store.getState().status).toBe('ready');
  });

  it('notifyLibraryKept toasts remote switch failures with an active wallpaper and suppresses excluded cases', async () => {
    const { useWallpaperRuntime: store, useLayoutStore, useToastStore } = await loadModules();
    const active = meta('bing:active', { origin: 'bing', sourceKey: 'bing:zh-cn' });
    store.setState({ current: active, url: 'blob:active', status: 'ready', error: null });

    // Remote failure with active wallpaper -> shows toast and keeps current.
    useLayoutStore.getState().setWallpaperSettings({ source: 'wallhaven', wallhavenTopic: 'landscape' });
    engineMock.showFromSource.mockRejectedValueOnce(new Error('Wallhaven 接口不可用'));
    await store
      .getState()
      .onSettingsChanged({ source: 'bing', query: 'zh-CN' }, { source: 'wallhaven', query: 'landscape|1M' });
    expect(store.getState().current?.id).toBe('bing:active');
    expect(store.getState().status).toBe('error');
    expect(useToastStore.getState().toasts.at(-1)).toMatchObject({
      message: '新壁纸下载失败：Wallhaven 接口不可用，已保留当前壁纸',
      tone: 'error',
    });

    // Suppressed for local and favorites sources.
    useToastStore.setState({ toasts: [] });
    useLayoutStore.getState().setWallpaperSettings({ source: 'local' });
    engineMock.showFromSource.mockResolvedValueOnce(null);
    await store
      .getState()
      .onSettingsChanged({ source: 'wallhaven', query: 'landscape|1M' }, { source: 'local', query: '' });
    expect(useToastStore.getState().toasts).toEqual([]);

    useLayoutStore.getState().setWallpaperSettings({ source: 'favorites' });
    engineMock.showFromSource.mockResolvedValueOnce(null);
    await store
      .getState()
      .onSettingsChanged({ source: 'local', query: '' }, { source: 'favorites', query: '' });
    expect(useToastStore.getState().toasts).toEqual([]);

    // Suppressed for UNSPLASH_MISSING_KEY_MESSAGE.
    useLayoutStore.getState().setWallpaperSettings({ source: 'unsplash', unsplashKey: '' });
    engineMock.showFromSource.mockRejectedValueOnce(new Error(UNSPLASH_MISSING_KEY_MESSAGE));
    await store
      .getState()
      .onSettingsChanged({ source: 'favorites', query: '' }, { source: 'unsplash', query: 'topic:wallpapers|popular' });
    expect(useToastStore.getState().toasts).toEqual([]);

    // Suppressed when there is no active wallpaper.
    store.setState({ current: null, url: null, status: 'idle', error: null });
    useLayoutStore.getState().setWallpaperSettings({ source: 'wallhaven', wallhavenTopic: 'landscape' });
    engineMock.showFromSource.mockRejectedValueOnce(new Error('Wallhaven 接口不可用'));
    await store
      .getState()
      .onSettingsChanged({ source: 'unsplash', query: 'topic:wallpapers|popular' }, { source: 'wallhaven', query: 'landscape|1M' });
    expect(useToastStore.getState().toasts).toEqual([]);
  });

  it('guards overlapping next() and previous() calls with busy and surfaces next() errors', async () => {
    const { useWallpaperRuntime: store, useLayoutStore, useToastStore } = await loadModules();
    useLayoutStore.getState().setWallpaperSettings({ source: 'bing' });

    const nextDeferred = Promise.withResolvers<Displayed | null>();
    engineMock.next.mockImplementationOnce(() => nextDeferred.promise);

    const firstNext = store.getState().next();
    expect(store.getState().busy).toBe(true);

    // Overlapping next() and previous() must be ignored while busy.
    await store.getState().next();
    await store.getState().previous();
    expect(engineMock.next).toHaveBeenCalledTimes(1);
    expect(engineMock.previous).not.toHaveBeenCalled();

    nextDeferred.resolve({ meta: meta('bing:next', { origin: 'bing', sourceKey: 'bing:zh-cn' }), blob: new Blob(['n']) });
    await firstNext;
    expect(store.getState().busy).toBe(false);
    expect(store.getState().current?.id).toBe('bing:next');

    // next() failure shows error toast and resets busy.
    engineMock.next.mockRejectedValueOnce(new Error('没有更多壁纸了'));
    await store.getState().next();
    expect(store.getState().busy).toBe(false);
    expect(useToastStore.getState().toasts.at(-1)).toMatchObject({
      message: '下一张壁纸获取失败：没有更多壁纸了',
      tone: 'error',
    });

    // previous() also sets busy and blocks overlapping calls.
    const prevDeferred = Promise.withResolvers<Displayed | null>();
    engineMock.previous.mockImplementationOnce(() => prevDeferred.promise);

    const firstPrev = store.getState().previous();
    expect(store.getState().busy).toBe(true);
    await store.getState().previous();
    await store.getState().next();
    expect(engineMock.previous).toHaveBeenCalledTimes(1);
    expect(engineMock.next).toHaveBeenCalledTimes(2);

    prevDeferred.resolve({ meta: meta('bing:prev', { origin: 'bing', sourceKey: 'bing:zh-cn' }), blob: new Blob(['p']) });
    await firstPrev;
    expect(store.getState().busy).toBe(false);
    expect(store.getState().current?.id).toBe('bing:prev');
  });

  it('handles dislikeCurrent() for local, remote, and favorites sources', async () => {
    const { useWallpaperRuntime: store, useLayoutStore, useToastStore } = await loadModules();

    // Local source delegates to removeImage with window.confirm.
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true);
    useLayoutStore.getState().setWallpaperSettings({ source: 'local' });
    store.setState({
      current: meta('local:1', { origin: 'local', sourceKey: 'local' }),
      url: 'blob:local1',
      status: 'ready',
    });
    engineMock.remove.mockResolvedValueOnce({
      meta: meta('local:2', { origin: 'local', sourceKey: 'local' }),
      blob: new Blob(['l2']),
    });

    await store.getState().dislikeCurrent();
    expect(confirmSpy).toHaveBeenCalledTimes(1);
    expect(engineMock.remove).toHaveBeenCalledWith('local:1', expect.objectContaining({ source: 'local' }));
    expect(engineMock.ban).not.toHaveBeenCalled();
    expect(store.getState().current?.id).toBe('local:2');
    expect(useToastStore.getState().toasts.at(-1)?.message).toBe('已从本地图库删除');

    // Remote source with next image available bans current and advances.
    useLayoutStore.getState().setWallpaperSettings({ source: 'bing' });
    store.setState({
      current: meta('bing:bad', { origin: 'bing', sourceKey: 'bing:zh-cn' }),
      url: 'blob:bad',
      status: 'ready',
    });
    engineMock.ban.mockResolvedValueOnce(undefined);
    engineMock.next.mockResolvedValueOnce({
      meta: meta('bing:good', { origin: 'bing', sourceKey: 'bing:zh-cn' }),
      blob: new Blob(['g']),
    });

    await store.getState().dislikeCurrent();
    expect(engineMock.ban).toHaveBeenCalledWith('bing:bad');
    expect(store.getState().current?.id).toBe('bing:good');
    expect(useToastStore.getState().toasts.at(-1)?.message).toBe('已隐藏这张壁纸');

    // Remote source with empty pool clears active, surfaces error, and does NOT trigger a duplicate refill.
    engineMock.refill.mockClear();
    engineMock.ban.mockResolvedValueOnce(undefined);
    engineMock.next.mockRejectedValueOnce(new Error('没有更多壁纸了'));
    await store.getState().dislikeCurrent();
    expect(store.getState().current).toBeNull();
    expect(store.getState().status).toBe('error');
    expect(store.getState().error).toBe('没有更多壁纸了');
    expect(useToastStore.getState().toasts.at(-1)?.message).toBe('没有更多壁纸了');
    expect(engineMock.refill).not.toHaveBeenCalled();

    // Favorites source with empty pool toasts favorites message without calling refill.
    engineMock.refill.mockClear();
    useLayoutStore.getState().setWallpaperSettings({ source: 'favorites' });
    store.setState({
      current: meta('bing:fav1', { origin: 'bing', favorite: true }),
      url: 'blob:fav1',
      status: 'ready',
    });
    engineMock.ban.mockResolvedValueOnce(undefined);
    engineMock.next.mockRejectedValueOnce(new Error('还没有收藏的壁纸'));
    await store.getState().dislikeCurrent();
    expect(store.getState().current).toBeNull();
    expect(useToastStore.getState().toasts.at(-1)?.message).toBe('还没有收藏的壁纸');
    expect(engineMock.refill).not.toHaveBeenCalled();
  });

  it('downloadOriginal() maps MIME types, sanitizes filenames, handles missing blobs, and reports Unsplash downloads', async () => {
    const { useWallpaperRuntime: store, useLayoutStore, useToastStore } = await loadModules();

    const downloads: string[] = [];
    const origCreateElement = document.createElement.bind(document);
    vi.spyOn(document, 'createElement').mockImplementation((tagName: string) => {
      const element = origCreateElement(tagName);
      if (tagName === 'a') {
        vi.spyOn(element as HTMLAnchorElement, 'click').mockImplementation(() => {
          downloads.push((element as HTMLAnchorElement).download);
        });
      }
      return element;
    });

    // Missing blob shows error toast.
    store.setState({ current: meta('wh:missing') });
    engineMock.getBlob.mockResolvedValueOnce(null);
    await store.getState().downloadOriginal();
    expect(useToastStore.getState().toasts.at(-1)).toMatchObject({
      message: '原图不可用',
      tone: 'error',
    });

    // MIME mapping across png, webp, avif, gif, and fallback jpg.
    const mimeCases: Array<[string, string]> = [
      ['image/png', 'png'],
      ['image/webp', 'webp'],
      ['image/avif', 'avif'],
      ['image/gif', 'gif'],
      ['application/octet-stream', 'jpg'],
    ];
    for (const [mime, ext] of mimeCases) {
      store.setState({ current: meta(`wh:${ext}`) });
      engineMock.getBlob.mockResolvedValueOnce(new Blob(['data'], { type: mime }));
      await store.getState().downloadOriginal();
      expect(downloads.at(-1)).toBe(`shining-wh-${ext}.${ext}`);
    }

    // Local filename sanitization strips illegal path chars and falls back to shining-local.
    store.setState({
      current: meta('local:1', { origin: 'local', sourceKey: 'local', title: 'my:bad/file*name?"<>|' }),
    });
    engineMock.getBlob.mockResolvedValueOnce(new Blob(['data'], { type: 'image/png' }));
    await store.getState().downloadOriginal();
    expect(downloads.at(-1)).toBe('mybadfilename.png');

    store.setState({
      current: meta('local:2', { origin: 'local', sourceKey: 'local', title: ':::***' }),
    });
    engineMock.getBlob.mockResolvedValueOnce(new Blob(['data'], { type: 'image/jpeg' }));
    await store.getState().downloadOriginal();
    expect(downloads.at(-1)).toBe('shining-local.jpg');

    // Unsplash download triggers reportUnsplashDownload with downloadLocation and key.
    useLayoutStore.getState().setWallpaperSettings({ source: 'unsplash', unsplashKey: 'secret-key' });
    store.setState({
      current: meta('us:photo1', {
        origin: 'unsplash',
        sourceKey: 'unsplash:topic:wallpapers|popular',
        downloadLocation: 'https://api.unsplash.com/photos/photo1/download',
      }),
    });
    engineMock.getBlob.mockResolvedValueOnce(new Blob(['data'], { type: 'image/jpeg' }));
    await store.getState().downloadOriginal();
    expect(downloads.at(-1)).toBe('shining-us-photo1.jpg');
    expect(reportUnsplashDownloadMock).toHaveBeenCalledWith(
      'https://api.unsplash.com/photos/photo1/download',
      'secret-key',
    );
  });

  it('init() skips isNewBrowserSession() for non-session modes and calls it only in session mode', async () => {
    const skippedModes: Array<'daily' | 'hourly' | 'tab' | 'manual'> = [
      'daily',
      'hourly',
      'tab',
      'manual',
    ];

    for (const rotation of skippedModes) {
      isNewBrowserSessionMock.mockClear();
      engineMock.resolveOnLoad.mockReset();
      engineMock.resolveOnLoad.mockResolvedValueOnce({
        meta: meta(`bing:${rotation}`, { origin: 'bing', sourceKey: 'bing:zh-cn' }),
        blob: new Blob(['ok']),
        canGoBack: false,
      });

      const { useWallpaperRuntime: store, useLayoutStore } = await loadModules();
      useLayoutStore.getState().setWallpaperSettings({ source: 'bing', rotation, paused: false });
      await store.getState().init();

      expect(isNewBrowserSessionMock).not.toHaveBeenCalled();
      expect(engineMock.resolveOnLoad).toHaveBeenCalledWith(
        expect.objectContaining({ rotation }),
        { isNewSession: false },
      );
    }

    // Session mode calls isNewBrowserSession() and forwards its result.
    isNewBrowserSessionMock.mockClear();
    isNewBrowserSessionMock.mockResolvedValueOnce(true);
    engineMock.resolveOnLoad.mockReset();
    engineMock.resolveOnLoad.mockResolvedValueOnce({
      meta: meta('bing:session', { origin: 'bing', sourceKey: 'bing:zh-cn' }),
      blob: new Blob(['ok']),
      canGoBack: true,
    });

    const sessionMods = await loadModules();
    sessionMods.useLayoutStore.getState().setWallpaperSettings({
      source: 'bing',
      rotation: 'session',
      paused: false,
    });
    await sessionMods.useWallpaperRuntime.getState().init();

    expect(isNewBrowserSessionMock).toHaveBeenCalledTimes(1);
    expect(engineMock.resolveOnLoad).toHaveBeenCalledWith(
      expect.objectContaining({ rotation: 'session' }),
      { isNewSession: true },
    );

    // Paused session mode maps to manual and skips isNewBrowserSession().
    isNewBrowserSessionMock.mockClear();
    engineMock.resolveOnLoad.mockReset();
    engineMock.resolveOnLoad.mockResolvedValueOnce({
      meta: meta('bing:paused', { origin: 'bing', sourceKey: 'bing:zh-cn' }),
      blob: new Blob(['ok']),
      canGoBack: false,
    });

    const pausedMods = await loadModules();
    pausedMods.useLayoutStore.getState().setWallpaperSettings({
      source: 'bing',
      rotation: 'session',
      paused: true,
    });
    await pausedMods.useWallpaperRuntime.getState().init();
    expect(isNewBrowserSessionMock).not.toHaveBeenCalled();
  });

  it('apply() sets canGoBack directly without calling wallpaperEngine.getState() when provided', async () => {
    const { useWallpaperRuntime: store, useLayoutStore } = await loadModules();
    useLayoutStore.getState().setWallpaperSettings({ source: 'bing', rotation: 'daily' });

    engineMock.resolveOnLoad.mockResolvedValueOnce({
      meta: meta('bing:1', { origin: 'bing', sourceKey: 'bing:zh-cn' }),
      blob: new Blob(['1']),
      canGoBack: true,
    });
    await store.getState().init();
    expect(store.getState().canGoBack).toBe(true);
    expect(engineMock.getState).not.toHaveBeenCalled();

    engineMock.next.mockResolvedValueOnce({
      meta: meta('bing:2', { origin: 'bing', sourceKey: 'bing:zh-cn' }),
      blob: new Blob(['2']),
      canGoBack: false,
    });
    await store.getState().next();
    expect(store.getState().canGoBack).toBe(false);
    expect(engineMock.getState).not.toHaveBeenCalled();

    // Backward compatibility: falls back to getState() when canGoBack is omitted.
    engineMock.getState.mockResolvedValueOnce({
      currentId: 'bing:3',
      back: ['bing:2'],
      forward: [],
      queues: {},
      lastRotatedAt: 0,
      failures: {},
    });
    engineMock.show.mockResolvedValueOnce({
      meta: meta('bing:3', { origin: 'bing', sourceKey: 'bing:zh-cn' }),
      blob: new Blob(['3']),
    });
    await store.getState().show('bing:3');
    await flushMicrotasks();
    expect(engineMock.getState).toHaveBeenCalledTimes(1);
    expect(store.getState().canGoBack).toBe(true);
  });

  it('preload() awaits image.decode(), rejects on decode or load errors, and falls back when decode is absent', async () => {
    const decodeDeferred = Promise.withResolvers<void>();
    class DecodeImage {
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      decode() {
        return decodeDeferred.promise;
      }
      set src(_value: string) {
        // Trigger onload synchronously before decode settles.
        this.onload?.();
      }
    }
    vi.stubGlobal('Image', DecodeImage);

    const { preload } = await import('./runtime');
    let settled = false;
    const promise = preload('blob:decode-wait').then(() => {
      settled = true;
    });
    await flushMicrotasks();
    expect(settled).toBe(false);

    decodeDeferred.resolve();
    await promise;
    expect(settled).toBe(true);

    // Decode rejection surfaces an error so corrupted blobs do not mark runtime ready.
    class RejectDecodeImage {
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      decode() {
        return Promise.reject(new Error('corrupt image'));
      }
      set src(_value: string) {
        // no-op
      }
    }
    vi.stubGlobal('Image', RejectDecodeImage);
    await expect(preload('blob:decode-error')).rejects.toThrow('corrupt image');

    // Fallback to onload / onerror when image.decode is unavailable.
    let lastFallbackImg: { onload: (() => void) | null; onerror: (() => void) | null } | null = null;
    class NoDecodeImage {
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      set src(_value: string) {
        // eslint-disable-next-line @typescript-eslint/no-this-alias
        lastFallbackImg = this;
      }
    }
    vi.stubGlobal('Image', NoDecodeImage);
    let fallbackDone = false;
    const fallbackPromise = preload('blob:no-decode').then(() => {
      fallbackDone = true;
    });
    await flushMicrotasks();
    expect(fallbackDone).toBe(false);
    lastFallbackImg!.onload?.();
    await fallbackPromise;
    expect(fallbackDone).toBe(true);

    const errorPromise = preload('blob:no-decode-error');
    lastFallbackImg!.onerror?.();
    await expect(errorPromise).rejects.toThrow('壁纸图片解码失败');
  });

  it('init() transitions to error and revokes object URL when a corrupted blob fails decode', async () => {
    class CorruptImage {
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      decode() {
        return Promise.reject(new Error('壁纸图片解码失败'));
      }
      set src(_value: string) {
        // no-op
      }
    }
    vi.stubGlobal('Image', CorruptImage);

    const { useWallpaperRuntime: store, useLayoutStore } = await loadModules();
    useLayoutStore.getState().setWallpaperSettings({ source: 'bing' });
    engineMock.resolveOnLoad.mockResolvedValueOnce({
      meta: meta('bing:corrupt', { origin: 'bing', sourceKey: 'bing:zh-cn' }),
      blob: new Blob(['bad']),
    });

    await store.getState().init();

    expect(store.getState().status).toBe('error');
    expect(store.getState().current).toBeNull();
    expect(store.getState().error).toBe('壁纸图片解码失败');
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:1');
  });
});
