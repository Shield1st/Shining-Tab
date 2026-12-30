import { describe, expect, it, vi } from 'vitest';
import { indexedDB } from 'fake-indexeddb';
import {
  openWallpaperDb,
  STORE_BLOBS,
  STORE_META,
  STORE_STATE,
  STORE_THUMBS,
  type WallpaperDb,
} from './db';
import {
  createWallpaperEngine,
  KEEP_DOWNLOADED,
  LOCK_BUSY,
  MAX_BACK,
  MAX_BYTES,
  MAX_LOCAL_BYTES,
  MIN_BYTES,
  refillLockKeyOf,
  webLocks,
  type EngineDeps,
  type WallpaperEngine,
} from './engine';
import { createMemoryProviderState } from './providerState';
import { createUnsplashProvider } from './providers/unsplash';
import { engineConfigFrom } from './index';
import { DEFAULT_WALLPAPER_SETTINGS } from '../store/migrations';
import {
  createEmptyState,
  sourceKeyOf,
  type EngineConfig,
  type EngineState,
  type ImageAnalysis,
  type ProviderContext,
  type RemoteCandidate,
  type WallpaperMeta,
  type WallpaperProvider,
} from './types';

const STATE_KEY = 'engine';

const BING_KEY = sourceKeyOf({ source: 'bing', query: 'zh-CN' });
const WALLHAVEN_KEY = sourceKeyOf({ source: 'wallhaven', query: 'landscape|1M' });

const config = (patch: Partial<EngineConfig> = {}): EngineConfig => ({
  source: 'bing',
  rotation: 'tab',
  query: 'zh-CN',
  ...patch,
});

const localConfig = (): EngineConfig => config({ source: 'local', rotation: 'manual' });

const imageBlob = (): Blob => new Blob([new Uint8Array(60 * 1024)], { type: 'image/jpeg' });
const thumbBlob = (): Blob => new Blob([new Uint8Array(64)], { type: 'image/webp' });

const analysis = (): ImageAnalysis => ({
  avgColor: '#123456',
  lumaCenter: 0.42,
  thumb: thumbBlob(),
  width: 3840,
  height: 2160,
});

const candidate = (id: string, overrides: Partial<RemoteCandidate> = {}): RemoteCandidate => ({
  id,
  source: 'bing',
  sourceKey: BING_KEY,
  downloadUrl: `https://example.test/${encodeURIComponent(id)}.jpg`,
  publishedAt: id.replace(/^bing:/, ''),
  width: 3840,
  height: 2160,
  ...overrides,
});

interface FakeProvider extends WallpaperProvider {
  calls: ProviderContext[];
  setCandidates(list: RemoteCandidate[]): void;
  setError(error: Error | null): void;
  setIgnoreExclude(ignore: boolean): void;
}

const createFakeProvider = (initial: RemoteCandidate[] = []): FakeProvider => {
  let candidates = initial;
  let error: Error | null = null;
  let ignoreExclude = false;
  const calls: ProviderContext[] = [];
  return {
    calls,
    setCandidates(list) {
      candidates = list;
    },
    setError(value) {
      error = value;
    },
    setIgnoreExclude(value) {
      ignoreExclude = value;
    },
    async listCandidates(ctx) {
      calls.push({ ...ctx, excludeIds: new Set(ctx.excludeIds) });
      if (error) throw error;
      return ignoreExclude ? candidates : candidates.filter((item) => !ctx.excludeIds.has(item.id));
    },
  };
};

interface Harness {
  engine: WallpaperEngine;
  db: WallpaperDb;
  provider: FakeProvider;
  wallhaven: FakeProvider;
  analyze: ReturnType<typeof vi.fn<EngineDeps['analyze']>>;
  now: { value: number };
  setLockBusy(busy: boolean): void;
}

const createHarness = (
  options: {
    now?: number;
    lockBusy?: boolean;
    wallhaven?: FakeProvider;
    unsplash?: WallpaperProvider;
    fetchBlob?: EngineDeps['fetchBlob'];
  } = {},
): Harness => {
  const db = openWallpaperDb(indexedDB, `test-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`);
  const provider = createFakeProvider();
  const wallhaven = options.wallhaven ?? createFakeProvider();
  const now = { value: options.now ?? 1_700_000_000_000 };
  let lockBusy = options.lockBusy ?? false;

  const withLock: EngineDeps['withLock'] = async (name, ifAvailable, fn) => {
    void name;
    void ifAvailable;
    return lockBusy ? LOCK_BUSY : fn();
  };

  const analyzeMock = vi.fn<EngineDeps['analyze']>(async () => analysis());

  const engine = createWallpaperEngine({
    db,
    providers: {
      bing: provider,
      wallhaven,
      ...(options.unsplash ? { unsplash: options.unsplash } : {}),
    },
    analyze: analyzeMock,
    fetchBlob: options.fetchBlob ?? vi.fn(async () => imageBlob()),
    withLock,
    now: () => now.value,
    random: () => 0,
    broadcast: () => undefined,
  });

  return {
    engine,
    db,
    provider,
    wallhaven,
    analyze: analyzeMock,
    now,
    setLockBusy(busy) {
      lockBusy = busy;
    },
  };
};

const readState = (db: WallpaperDb): Promise<EngineState | undefined> =>
  db.run([STORE_STATE], 'readonly', (tx) => tx.get<EngineState>(STORE_STATE, STATE_KEY));

const writeState = (db: WallpaperDb, state: EngineState): Promise<void> =>
  db.run([STORE_STATE], 'readwrite', (tx) => tx.put(STORE_STATE, state, STATE_KEY));

const putImage = async (
  db: WallpaperDb,
  id: string,
  overrides: Partial<WallpaperMeta> = {},
  data: Blob = imageBlob(),
): Promise<WallpaperMeta> => {
  const meta: WallpaperMeta = {
    id,
    origin: 'bing',
    sourceKey: BING_KEY,
    addedAt: 1,
    lastShownAt: 0,
    favorite: false,
    banned: false,
    hasBlob: true,
    avgColor: '#222222',
    lumaCenter: 0.5,
    ...overrides,
  };
  await db.run([STORE_META, STORE_BLOBS], 'readwrite', async (tx) => {
    await tx.put(STORE_META, meta);
    await tx.put(STORE_BLOBS, data, id);
  });
  return meta;
};

describe('wallpaper engine', () => {
  it('W-01 first load prefetches three images and next shows the queue head', async () => {
    const h = createHarness();
    h.provider.setCandidates([
      candidate('bing:20261111'),
      candidate('bing:20261112'),
      candidate('bing:20261113'),
    ]);

    await expect(h.engine.resolveOnLoad(config(), { isNewSession: false })).resolves.toBeNull();
    const result = await h.engine.refill(config());
    expect(result).toMatchObject({ status: 'ok' });
    expect(result.added).toHaveLength(3);

    const state = await readState(h.db);
    expect(state?.queues[BING_KEY]).toHaveLength(3);
    const first = state?.queues[BING_KEY][0];

    const displayed = await h.engine.next(config());
    expect(displayed?.meta.id).toBe(first);
    expect(displayed?.meta.avgColor).toBe('#123456');
    expect(displayed?.meta.lumaCenter).toBe(0.42);
  });

  it('W-02 tab mode rotates on every load', async () => {
    const h = createHarness();
    h.provider.setCandidates([candidate('bing:20261110'), candidate('bing:20261111')]);
    await h.engine.refill(config({ rotation: 'tab' }));

    const first = await h.engine.resolveOnLoad(config({ rotation: 'tab' }), { isNewSession: false });
    const second = await h.engine.resolveOnLoad(config({ rotation: 'tab' }), { isNewSession: false });

    expect(first?.meta.id).toBeTruthy();
    expect(second?.meta.id).toBeTruthy();
    expect(second?.meta.id).not.toBe(first?.meta.id);
  });

  it('W-03 session mode rotates only on a new browser session', async () => {
    const h = createHarness();
    h.provider.setCandidates([candidate('bing:20261110'), candidate('bing:20261111')]);
    await h.engine.refill(config({ rotation: 'session' }));

    const first = await h.engine.resolveOnLoad(config({ rotation: 'session' }), { isNewSession: false });
    const second = await h.engine.resolveOnLoad(config({ rotation: 'session' }), { isNewSession: false });
    const third = await h.engine.resolveOnLoad(config({ rotation: 'session' }), { isNewSession: true });

    expect(second?.meta.id).toBe(first?.meta.id);
    expect(third?.meta.id).not.toBe(second?.meta.id);
  });

  it('W-04 daily mode rotates when the local date changes, once', async () => {
    const h = createHarness();
    h.provider.setCandidates([candidate('bing:20261110'), candidate('bing:20261111')]);
    await h.engine.refill(config({ rotation: 'daily' }));
    const first = await h.engine.resolveOnLoad(config({ rotation: 'daily' }), { isNewSession: false });

    const yesterday = new Date(2026, 10, 15, 23, 59).getTime();
    const today = new Date(2026, 10, 16, 0, 1).getTime();
    h.now.value = today;
    const state = await readState(h.db);
    expect(state).toBeTruthy();
    state!.lastRotatedAt = yesterday;
    await writeState(h.db, state!);

    const second = await h.engine.resolveOnLoad(config({ rotation: 'daily' }), { isNewSession: false });
    const third = await h.engine.resolveOnLoad(config({ rotation: 'daily' }), { isNewSession: false });

    expect(second?.meta.id).not.toBe(first?.meta.id);
    expect(third?.meta.id).toBe(second?.meta.id);
  });

  it('W-05 hourly mode switches at exactly one hour, not before', async () => {
    const h = createHarness();
    h.provider.setCandidates([candidate('bing:20261110'), candidate('bing:20261111')]);
    await h.engine.refill(config({ rotation: 'hourly' }));
    const first = await h.engine.resolveOnLoad(config({ rotation: 'hourly' }), { isNewSession: false });

    const state = await readState(h.db);
    state!.lastRotatedAt = h.now.value - 3_599_000;
    await writeState(h.db, state!);
    const unchanged = await h.engine.resolveOnLoad(config({ rotation: 'hourly' }), { isNewSession: false });
    expect(unchanged?.meta.id).toBe(first?.meta.id);

    const dueState = await readState(h.db);
    dueState!.lastRotatedAt = h.now.value - 3_600_000;
    await writeState(h.db, dueState!);
    const rotated = await h.engine.resolveOnLoad(config({ rotation: 'hourly' }), { isNewSession: false });
    expect(rotated?.meta.id).not.toBe(first?.meta.id);
  });

  it('W-06 manual mode keeps the current image but still picks one when none exists', async () => {
    const h = createHarness();
    h.provider.setCandidates([candidate('bing:20261110'), candidate('bing:20261111')]);
    await h.engine.refill(config({ rotation: 'manual' }));
    const first = await h.engine.resolveOnLoad(config({ rotation: 'manual' }), { isNewSession: false });
    const second = await h.engine.resolveOnLoad(config({ rotation: 'manual' }), { isNewSession: false });
    expect(second?.meta.id).toBe(first?.meta.id);

    const empty = createHarness();
    empty.provider.setCandidates([candidate('bing:20261112')]);
    await empty.engine.refill(config({ rotation: 'manual' }));
    await expect(empty.engine.resolveOnLoad(config({ rotation: 'manual' }), { isNewSession: false })).resolves.toMatchObject({
      meta: { id: 'bing:20261112' },
    });
  });

  it('W-07 offline refill records a failure, keeps the current image, then backs off', async () => {
    const h = createHarness();
    h.provider.setCandidates([candidate('bing:20261110')]);
    await h.engine.refill(config());
    const current = await h.engine.resolveOnLoad(config(), { isNewSession: false });

    h.provider.setError(new Error('网络不可用'));
    const failed = await h.engine.refill(config());
    expect(failed.status).toBe('failed');
    expect(failed.message).toBeTruthy();

    const state = await readState(h.db);
    expect(state?.failures[BING_KEY].count).toBe(1);
    expect(state?.failures[BING_KEY].message).toBeTruthy();
    expect(state?.currentId).toBe(current?.meta.id);

    const backedOff = await h.engine.refill(config());
    expect(backedOff.status).toBe('backoff');
  });

  it('W-08 returns busy without touching the provider when the refill lock is held', async () => {
    const h = createHarness({ lockBusy: true });
    h.provider.setCandidates([candidate('bing:20261110')]);

    const result = await h.engine.refill(config());
    expect(result.status).toBe('busy');
    expect(h.provider.calls).toHaveLength(0);
  });

  it('W-09 walks back/forward history and returns null when history is empty', async () => {
    const h = createHarness();
    await putImage(h.db, 'bing:a', { addedAt: 1 });
    await putImage(h.db, 'bing:b', { addedAt: 2 });
    await putImage(h.db, 'bing:c', { addedAt: 3 });

    expect((await h.engine.show('bing:a'))?.meta.id).toBe('bing:a');
    expect((await h.engine.next(config()))?.meta.id).toBe('bing:b');
    expect((await h.engine.next(config()))?.meta.id).toBe('bing:c');
    expect((await h.engine.previous())?.meta.id).toBe('bing:b');
    expect((await h.engine.previous())?.meta.id).toBe('bing:a');
    expect((await h.engine.next(config()))?.meta.id).toBe('bing:b');
    expect((await h.engine.previous())?.meta.id).toBe('bing:a');
    await expect(h.engine.previous()).resolves.toBeNull();
  });

  it('W-10 favorites survive clearCache and the favorites source only rotates them', async () => {
    const h = createHarness();
    await putImage(h.db, 'bing:a', { addedAt: 1 });
    await putImage(h.db, 'bing:b', { addedAt: 2 });
    await h.engine.show('bing:a');
    await h.engine.setFavorite('bing:a', true);

    expect(await h.engine.clearCache()).toBe(1);
    expect(await h.engine.getBlob('bing:a')).not.toBeNull();
    expect(await h.engine.getBlob('bing:b')).toBeNull();
    expect((await h.engine.list({ favorite: true })).map((meta) => meta.id)).toEqual(['bing:a']);

    const displayed = await h.engine.resolveOnLoad(
      config({ source: 'favorites', rotation: 'tab' }),
      { isNewSession: false },
    );
    expect(displayed?.meta.id).toBe('bing:a');
  });

  it('W-11 banning deletes the blob, removes it from queues, and never re-downloads it', async () => {
    const h = createHarness();
    h.provider.setCandidates([
      candidate('bing:a', { publishedAt: undefined }),
      candidate('bing:b', { publishedAt: undefined }),
    ]);
    await h.engine.refill(config());
    const current = await h.engine.resolveOnLoad(config(), { isNewSession: false });
    expect(current?.meta.id).toBe('bing:a');

    await h.engine.ban('bing:a');
    expect(await h.engine.getBlob('bing:a')).toBeNull();

    h.provider.setIgnoreExclude(true);
    h.provider.setCandidates([candidate('bing:a')]);
    const retried = await h.engine.refill(config(), { manual: true });
    expect(retried.added).toEqual([]);
    expect(await h.engine.getBlob('bing:a')).toBeNull();
    expect(h.provider.calls.at(-1)?.excludeIds.has('bing:a')).toBe(true);

    h.provider.setIgnoreExclude(false);
    h.provider.setCandidates([candidate('bing:b')]);
    const displayed = await h.engine.next(config());
    expect(displayed?.meta.id).toBe('bing:b');
  });

  it('W-12 garbage collection keeps 30 spare images plus favorites, locals, current, queues', async () => {
    const h = createHarness();
    for (let i = 0; i < 35; i += 1) {
      await putImage(h.db, `bing:img-${String(i).padStart(2, '0')}`, {
        addedAt: i + 1,
        lastShownAt: i + 1,
      });
    }
    await putImage(h.db, 'bing:fav-1', { favorite: true, addedAt: 100 });
    await putImage(h.db, 'bing:fav-2', { favorite: true, addedAt: 101 });
    await putImage(h.db, 'local:1', { origin: 'local', sourceKey: 'local', addedAt: 102 });
    expect((await h.engine.show('bing:img-34'))?.meta.id).toBe('bing:img-34');

    h.provider.setCandidates([candidate('bing:new')]);
    await h.engine.refill(config());

    const state = await readState(h.db);
    const metas = await h.db.run([STORE_META], 'readonly', (tx) => tx.getAll<WallpaperMeta>(STORE_META));
    const queued = new Set(Object.values(state?.queues ?? {}).flat());
    const spares = metas.filter(
      (meta) =>
        meta.hasBlob &&
        meta.origin !== 'local' &&
        !meta.favorite &&
        !meta.banned &&
        meta.id !== state?.currentId &&
        !queued.has(meta.id),
    );

    expect(spares).toHaveLength(30);
    expect(await h.engine.getBlob('bing:fav-1')).not.toBeNull();
    expect(await h.engine.getBlob('bing:fav-2')).not.toBeNull();
    expect(await h.engine.getBlob('local:1')).not.toBeNull();
  });

  it('W-12 GC keeps the current image and back history, staying under the ~40 image bound', async () => {
    const h = createHarness();
    for (let i = 0; i < 45; i += 1) {
      await putImage(h.db, `bing:img-${String(i).padStart(2, '0')}`, {
        addedAt: i + 1,
        lastShownAt: i + 1,
      });
    }
    expect((await h.engine.show('bing:img-00'))?.meta.id).toBe('bing:img-00');

    const back = ['bing:img-01', 'bing:img-02', 'bing:img-03', 'bing:img-04', 'bing:img-05'];
    const state = createEmptyState();
    state.currentId = 'bing:img-00';
    state.back = back;
    state.lastRotatedAt = h.now.value;
    await writeState(h.db, state);

    h.provider.setCandidates([candidate('bing:new')]);
    await h.engine.refill(config());

    const metas = await h.db.run([STORE_META], 'readonly', (tx) => tx.getAll<WallpaperMeta>(STORE_META));
    const stored = metas.filter((meta) => meta.hasBlob && meta.origin !== 'local' && !meta.favorite);
    const protectedIds = new Set(['bing:img-00', ...back]);
    const spares = stored.filter(
      (meta) => !protectedIds.has(meta.id) && meta.id !== 'bing:new',
    );

    expect(stored.length).toBeLessThanOrEqual(40);
    expect(spares.length).toBeLessThanOrEqual(KEEP_DOWNLOADED);
    for (const id of ['bing:img-00', ...back]) {
      expect(await h.engine.getBlob(id)).not.toBeNull();
    }
  });

  it('W-13 Bing queues stay sorted newest first after a refill', async () => {
    const h = createHarness();
    await putImage(h.db, 'bing:20261110', { publishedAt: '20261110' });
    const state = createEmptyState();
    state.queues[BING_KEY] = ['bing:20261110'];
    await writeState(h.db, state);

    h.provider.setCandidates([candidate('bing:20261116', { publishedAt: '20261116' })]);
    await h.engine.refill(config());

    expect((await readState(h.db))?.queues[BING_KEY][0]).toBe('bing:20261116');
  });

  it('W-16 local images are both shown and removing the current one falls back', async () => {
    const h = createHarness();
    const added = await h.engine.addLocalImages([imageBlob(), imageBlob()]);
    expect(added).toHaveLength(2);

    const first = await h.engine.next(localConfig());
    const second = await h.engine.next(localConfig());
    expect(first?.meta.id).toBeTruthy();
    expect(second?.meta.id).toBeTruthy();
    expect(second?.meta.id).not.toBe(first?.meta.id);

    const replacement = await h.engine.remove(second!.meta.id, localConfig());
    expect(replacement?.meta.id).toBe(first?.meta.id);
  });

  it('W-17 switching to Wallhaven downloads one image; failure keeps the Bing image', async () => {
    const wallhaven = createFakeProvider([
      candidate('wh:1', { source: 'wallhaven', sourceKey: WALLHAVEN_KEY }),
    ]);
    const h = createHarness({ wallhaven });
    await putImage(h.db, 'bing:a');
    await h.engine.show('bing:a');

    const displayed = await h.engine.showFromSource(config({ source: 'wallhaven', query: 'landscape|1M' }));
    expect(displayed?.meta.id).toBe('wh:1');
    expect((await readState(h.db))?.currentId).toBe('wh:1');

    const broken = createHarness({ wallhaven: createFakeProvider() });
    broken.wallhaven.setError(new Error('Wallhaven 返回 500'));
    await putImage(broken.db, 'bing:a');
    await broken.engine.show('bing:a');

    await expect(
      broken.engine.showFromSource(config({ source: 'wallhaven', query: 'landscape|1M' })),
    ).resolves.toBeNull();
    expect((await readState(broken.db))?.currentId).toBe('bing:a');
  });

  it('U-06 a 401 from Unsplash lands in failures as the invalid-key message', async () => {
    const fetchMock = vi.fn(async () => new Response('denied', { status: 401 }));
    const unsplash = createUnsplashProvider({
      fetch: fetchMock,
      state: createMemoryProviderState(),
      now: () => 1_700_000_000_000,
    });
    const h = createHarness({ unsplash });

    const result = await h.engine.refill(
      config({ source: 'unsplash', query: 'topic:wallpapers|popular', apiKey: 'demo-key' }),
    );

    expect(result).toMatchObject({ status: 'failed', message: 'Unsplash Access Key 无效' });
    const state = await readState(h.db);
    const key = sourceKeyOf({ source: 'unsplash', query: 'topic:wallpapers|popular' });
    expect(state?.failures[key]).toMatchObject({ count: 1, message: 'Unsplash Access Key 无效' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('B3 importFromBackup(replace) mirrors the backup library and resets current/history/queues', async () => {
    const h = createHarness();
    await putImage(h.db, 'local:old', { origin: 'local', sourceKey: 'local' });
    await putImage(h.db, 'bing:fav-old', { favorite: true });
    expect((await h.engine.show('local:old'))?.meta.id).toBe('local:old');

    const bytesA = new Uint8Array([1, 2, 3, 4, 5]);
    const bytesB = new Uint8Array([9, 8, 7, 6, 5, 4]);
    const dataUrl = (bytes: Uint8Array) =>
      `data:image/jpeg;base64,${btoa(String.fromCharCode(...bytes))}`;
    const localMeta = (id: string, title: string): WallpaperMeta => ({
      id,
      origin: 'local',
      sourceKey: 'local',
      title,
      addedAt: 1,
      lastShownAt: 0,
      favorite: false,
      banned: false,
      hasBlob: false,
    });
    const favorite: WallpaperMeta = {
      id: 'bing:fav-new',
      origin: 'bing',
      sourceKey: BING_KEY,
      addedAt: 2,
      lastShownAt: 0,
      favorite: true,
      banned: false,
      hasBlob: false,
      publishedAt: '20260202',
    };

    await h.engine.importFromBackup(
      {
        local: [
          { meta: localMeta('local:A', 'A'), dataUrl: dataUrl(bytesA) },
          { meta: localMeta('local:B', 'B'), dataUrl: dataUrl(bytesB) },
        ],
        favorites: [favorite],
      },
      { replace: true },
    );

    const locals = await h.engine.list({ origin: 'local' });
    expect(locals.map((meta) => meta.id).sort()).toEqual(['local:A', 'local:B']);
    expect(new Uint8Array(await (await h.engine.getBlob('local:A'))!.arrayBuffer())).toEqual(bytesA);
    expect(new Uint8Array(await (await h.engine.getBlob('local:B'))!.arrayBuffer())).toEqual(bytesB);
    expect(await h.engine.getBlob('local:old')).toBeNull();

    const favorites = await h.engine.list({ favorite: true });
    expect(favorites.map((meta) => meta.id)).toEqual(['bing:fav-new']);
    const metas = await h.db.run([STORE_META], 'readonly', (tx) => tx.getAll<WallpaperMeta>(STORE_META));
    expect(metas.find((meta) => meta.id === 'bing:fav-old')?.favorite).toBe(false);

    const state = await readState(h.db);
    expect(state?.currentId).toBeNull();
    expect(state?.back).toEqual([]);
    expect(state?.forward).toEqual([]);
    expect(state?.queues).toEqual({});
  });

  it('B3 importFromBackup without replace keeps existing local images and favorites', async () => {
    const h = createHarness();
    await putImage(h.db, 'local:old', { origin: 'local', sourceKey: 'local' });
    await putImage(h.db, 'bing:fav-old', { favorite: true });

    await h.engine.importFromBackup({
      local: [
        {
          meta: {
            id: 'local:new',
            origin: 'local',
            sourceKey: 'local',
            title: 'new',
            addedAt: 1,
            lastShownAt: 0,
            favorite: false,
            banned: false,
            hasBlob: false,
          },
          dataUrl: 'data:image/jpeg;base64,AQID',
        },
      ],
      favorites: [],
    });

    const locals = await h.engine.list({ origin: 'local' });
    expect(locals.map((meta) => meta.id).sort()).toEqual(['local:new', 'local:old']);
    expect((await h.engine.list({ favorite: true })).map((meta) => meta.id)).toEqual(['bing:fav-old']);
  });

  it('importFromBackup rejects invalid base64 without deleting existing local wallpapers or favorites', async () => {
    const h = createHarness();
    const oldBlob = imageBlob();
    await putImage(h.db, 'local:old', { origin: 'local', sourceKey: 'local' }, oldBlob);
    await putImage(h.db, 'bing:fav-old', { favorite: true });
    await h.engine.show('local:old');

    await expect(
      h.engine.importFromBackup(
        {
          local: [
            {
              meta: {
                id: 'local:good',
                origin: 'local',
                sourceKey: 'local',
                addedAt: 1,
                lastShownAt: 0,
                favorite: false,
                banned: false,
                hasBlob: true,
              },
              dataUrl: 'data:image/png;base64,QUJD',
            },
            {
              meta: {
                id: 'local:bad',
                origin: 'local',
                sourceKey: 'local',
                addedAt: 2,
                lastShownAt: 0,
                favorite: false,
                banned: false,
                hasBlob: true,
              },
              dataUrl: 'data:image/png;base64,!!!not-base64!!!',
            },
          ],
          favorites: [],
        },
        { replace: true },
      ),
    ).rejects.toThrow('图片数据格式无效');

    expect((await h.engine.list({ origin: 'local' })).map((meta) => meta.id)).toEqual(['local:old']);
    expect(await h.engine.getBlob('local:old')).not.toBeNull();
    expect(await h.engine.getBlob('local:good')).toBeNull();
    expect((await h.engine.list({ favorite: true })).map((meta) => meta.id)).toEqual(['bing:fav-old']);
    expect((await readState(h.db))?.currentId).toBe('local:old');
  });

  it('importFromBackup rolls back meta, blobs, thumbs, and state when IndexedDB write fails', async () => {
    const h = createHarness();
    const oldThumb = thumbBlob();
    await putImage(h.db, 'local:old', { origin: 'local', sourceKey: 'local' });
    await h.db.run([STORE_THUMBS], 'readwrite', (tx) => tx.put(STORE_THUMBS, oldThumb, 'local:old'));
    await putImage(h.db, 'bing:fav-old', { favorite: true });
    await h.engine.show('local:old');

    const priorState = await readState(h.db);
    let blobPuts = 0;
    const failingDb: WallpaperDb = {
      run: (stores, mode, fn) =>
        h.db.run(stores, mode, (tx) =>
          fn({
            ...tx,
            put: async (store, value, key) => {
              if (store === STORE_BLOBS) {
                blobPuts += 1;
                if (blobPuts === 2) {
                  throw new DOMException('Quota exceeded', 'QuotaExceededError');
                }
              }
              return tx.put(store, value, key);
            },
          }),
        ),
    };

    const failingEngine = createWallpaperEngine({
      db: failingDb,
      providers: {},
      analyze: vi.fn(async () => analysis()),
      fetchBlob: vi.fn(async () => imageBlob()),
      withLock: async (_name, _ifAvailable, fn) => fn(),
      now: () => h.now.value,
      random: () => 0,
      broadcast: () => undefined,
    });

    await expect(
      failingEngine.importFromBackup(
        {
          local: [
            {
              meta: {
                id: 'local:new-1',
                origin: 'local',
                sourceKey: 'local',
                addedAt: 10,
                lastShownAt: 0,
                favorite: false,
                banned: false,
                hasBlob: true,
              },
              dataUrl: 'data:image/png;base64,QUJD',
            },
            {
              meta: {
                id: 'local:new-2',
                origin: 'local',
                sourceKey: 'local',
                addedAt: 11,
                lastShownAt: 0,
                favorite: false,
                banned: false,
                hasBlob: true,
              },
              dataUrl: 'data:image/png;base64,REVG',
            },
          ],
          favorites: [
            {
              id: 'bing:fav-new',
              origin: 'bing',
              sourceKey: BING_KEY,
              addedAt: 12,
              lastShownAt: 0,
              favorite: true,
              banned: false,
              hasBlob: false,
            },
          ],
        },
        { replace: true },
      ),
    ).rejects.toThrow('Quota exceeded');

    const metas = await h.db.run([STORE_META], 'readonly', (tx) => tx.getAll<WallpaperMeta>(STORE_META));
    expect(metas.map((meta) => meta.id).sort()).toEqual(['bing:fav-old', 'local:old']);
    expect(metas.find((meta) => meta.id === 'bing:fav-old')?.favorite).toBe(true);
    expect(await h.engine.getBlob('local:old')).not.toBeNull();
    expect(await h.engine.getBlob('local:new-1')).toBeNull();
    expect(await h.engine.getThumb('local:old')).not.toBeNull();
    expect(await h.engine.getThumb('local:new-1')).toBeNull();
    expect(await readState(h.db)).toEqual(priorState);
  });

  it('importFromBackup rejects unsafe MIME types, >40MB blobs, and decode failures before mutating IndexedDB', async () => {
    const h = createHarness();
    const oldBlob = imageBlob();
    await putImage(h.db, 'local:old', { origin: 'local', sourceKey: 'local' }, oldBlob);
    await putImage(h.db, 'bing:fav-old', { favorite: true });
    await h.engine.show('local:old');

    const localEntry = (id: string, dataUrl: string) => ({
      meta: {
        id,
        origin: 'local' as const,
        sourceKey: 'local',
        addedAt: 1,
        lastShownAt: 0,
        favorite: false,
        banned: false,
        hasBlob: true,
      },
      dataUrl,
    });

    // 1. Unsafe MIME types (HTML & SVG)
    await expect(
      h.engine.importFromBackup(
        {
          local: [localEntry('local:html', 'data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==')],
          favorites: [],
        },
        { replace: true },
      ),
    ).rejects.toThrow('不支持的图片格式');

    await expect(
      h.engine.importFromBackup(
        {
          local: [localEntry('local:svg', 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=')],
          favorites: [],
        },
        { replace: true },
      ),
    ).rejects.toThrow('不支持的图片格式');

    // 2. Blob exceeding MAX_LOCAL_BYTES (40MB)
    const overLimitBase64 = 'A'.repeat(Math.ceil(((40 * 1024 * 1024 + 3) * 4) / 3));
    await expect(
      h.engine.importFromBackup(
        {
          local: [localEntry('local:huge', `data:image/png;base64,${overLimitBase64}`)],
          favorites: [],
        },
        { replace: true },
      ),
    ).rejects.toThrow('图片不能超过 40MB');

    // 3. Undecodable image bytes (deps.analyze rejects — must not be swallowed)
    h.analyze.mockRejectedValueOnce(new Error('decode failed'));
    await expect(
      h.engine.importFromBackup(
        {
          local: [
            localEntry('local:corrupt', 'data:image/png;base64,QUJD'),
          ],
          favorites: [],
        },
        { replace: true },
      ),
    ).rejects.toThrow('图片数据无法解码，请检查备份文件');

    // Existing IndexedDB state must be completely untouched after all rejections.
    expect((await h.engine.list({ origin: 'local' })).map((meta) => meta.id)).toEqual(['local:old']);
    expect(await h.engine.getBlob('local:old')).not.toBeNull();
    expect((await h.engine.list({ favorite: true })).map((meta) => meta.id)).toEqual(['bing:fav-old']);
    expect((await readState(h.db))?.currentId).toBe('local:old');
  });

  it('importFromBackup strips unvalidated WallpaperMeta fields on local and favorite entries', async () => {
    const h = createHarness();
    await h.engine.importFromBackup(
      {
        local: [
          {
            meta: {
              id: 'local:clean',
              origin: 'local',
              sourceKey: 'local',
              title: 'Clean',
              addedAt: 10,
              lastShownAt: 0,
              favorite: false,
              banned: false,
              hasBlob: true,
              pageUrl: 'javascript:alert(1)',
              extraInjected: 'should-be-dropped',
            } as unknown as WallpaperMeta,
            dataUrl: 'data:image/png;base64,QUJD',
          },
        ],
        favorites: [
          {
            id: 'bing:clean-fav',
            origin: 'bing',
            sourceKey: BING_KEY,
            addedAt: 20,
            lastShownAt: 0,
            favorite: true,
            banned: false,
            hasBlob: false,
            downloadUrl: 'https://bing.com/test.jpg',
            pageUrl: 'data:text/html,evil',
            extraFavField: 'should-be-dropped',
          } as unknown as WallpaperMeta,
        ],
      },
      { replace: true },
    );

    const locals = await h.engine.list({ origin: 'local' });
    expect(locals).toHaveLength(1);
    expect(locals[0]).not.toHaveProperty('extraInjected');
    expect(locals[0].pageUrl).toBeUndefined();

    const favs = await h.engine.list({ favorite: true });
    expect(favs).toHaveLength(1);
    expect(favs[0]).not.toHaveProperty('extraFavField');
    expect(favs[0].pageUrl).toBeUndefined();
    expect(favs[0].downloadUrl).toBe('https://bing.com/test.jpg');
  });

  it('pickNext does not throw when stored records have missing or non-numeric lastShownAt', async () => {
    const h = createHarness();
    await putImage(h.db, 'bing:missing', {
      lastShownAt: undefined as unknown as number,
    });
    await putImage(h.db, 'bing:nan', {
      lastShownAt: Number.NaN,
    });
    await putImage(h.db, 'bing:valid', {
      lastShownAt: 100,
    });

    const displayed = await h.engine.next(config());
    expect(displayed).not.toBeNull();
    expect(['bing:missing', 'bing:nan']).toContain(displayed?.meta.id);
  });

  it('K-05 paused maps to manual rotation and two loads keep the same image', async () => {
    const h = createHarness();
    h.provider.setCandidates([candidate('bing:20261110'), candidate('bing:20261111')]);
    const pausedConfig = engineConfigFrom({
      ...DEFAULT_WALLPAPER_SETTINGS,
      source: 'bing',
      rotation: 'tab',
      paused: true,
    });
    expect(pausedConfig.rotation).toBe('manual');

    await h.engine.refill(pausedConfig, { manual: true });
    const first = await h.engine.resolveOnLoad(pausedConfig, { isNewSession: false });
    const second = await h.engine.resolveOnLoad(pausedConfig, { isNewSession: false });

    expect(first?.meta.id).toBeTruthy();
    expect(second?.meta.id).toBe(first?.meta.id);
  });
});

/** In-memory Web Locks simulator supporting per-name mutual exclusion, ifAvailable, and AbortSignal. */
const createMemoryLocks = () => {
  const held = new Set<string>();
  const queues = new Map<string, Array<{ grant: () => void; cancel: () => void }>>();
  const requestedNames: string[] = [];

  const release = (name: string) => {
    const queue = queues.get(name);
    const next = queue?.shift();
    if (next) {
      next.grant();
    } else {
      held.delete(name);
    }
  };

  const withLock: EngineDeps['withLock'] = async (name, ifAvailable, fn, signal) => {
    requestedNames.push(name);
    if (held.has(name)) {
      if (ifAvailable) return LOCK_BUSY;
      if (signal?.aborted) return LOCK_BUSY;

      const acquired = await new Promise<boolean>((resolve) => {
        const entry = {
          grant: () => {
            signal?.removeEventListener('abort', onAbort);
            resolve(true);
          },
          cancel: () => resolve(false),
        };
        const onAbort = () => {
          const queue = queues.get(name);
          if (queue) {
            const idx = queue.indexOf(entry);
            if (idx !== -1) queue.splice(idx, 1);
          }
          entry.cancel();
        };
        signal?.addEventListener('abort', onAbort, { once: true });
        const queue = queues.get(name) ?? [];
        queue.push(entry);
        queues.set(name, queue);
      });

      if (!acquired) return LOCK_BUSY;
    } else {
      held.add(name);
    }

    try {
      return await fn();
    } finally {
      release(name);
    }
  };

  return { withLock, requestedNames, held };
};

describe('wallpaper engine lock scoping and timeouts', () => {
  it('scopes refill locks per sourceKey and shares one lock across all Unsplash queries', () => {
    expect(refillLockKeyOf({ source: 'bing', query: 'zh-CN' })).toBe(
      'shining-wallpaper-refill:bing:zh-cn',
    );
    expect(refillLockKeyOf({ source: 'wallhaven', query: 'landscape|1M' })).toBe(
      'shining-wallpaper-refill:wallhaven:landscape|1m',
    );
    expect(refillLockKeyOf({ source: 'unsplash', query: 'topic:wallpapers|popular' })).toBe(
      'shining-wallpaper-refill:unsplash',
    );
    expect(refillLockKeyOf({ source: 'unsplash', query: 'search:mountains' })).toBe(
      'shining-wallpaper-refill:unsplash',
    );
    expect(refillLockKeyOf({ source: 'favorites', query: '' })).toBe(
      'shining-wallpaper-refill:favorites',
    );
  });

  it('allows a concurrent Bing refill while a Wallhaven refill is stalled in flight', async () => {
    const locks = createMemoryLocks();
    const db = openWallpaperDb(
      indexedDB,
      `test-isolation-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`,
    );
    const wallhavenGate = Promise.withResolvers<RemoteCandidate[]>();
    const wallhaven: WallpaperProvider = {
      listCandidates: vi.fn(() => wallhavenGate.promise),
    };
    const bing = createFakeProvider([candidate('bing:20261116')]);

    const engine = createWallpaperEngine({
      db,
      providers: { bing, wallhaven },
      analyze: vi.fn(async () => analysis()),
      fetchBlob: vi.fn(async () => imageBlob()),
      withLock: locks.withLock,
      now: () => 1_700_000_000_000,
      random: () => 0,
      broadcast: () => undefined,
    });

    const wallhavenRefill = engine.refill(config({ source: 'wallhaven', query: 'landscape|1M' }));
    await Promise.resolve();
    await Promise.resolve();

    const bingResult = await engine.refill(config({ source: 'bing', query: 'zh-CN' }), {
      manual: true,
      target: 1,
    });
    expect(bingResult).toEqual({ status: 'ok', added: ['bing:20261116'] });

    wallhavenGate.resolve([
      candidate('wh:1', { source: 'wallhaven', sourceKey: WALLHAVEN_KEY }),
    ]);
    const wallhavenResult = await wallhavenRefill;
    expect(wallhavenResult).toEqual({ status: 'ok', added: ['wh:1'] });

    const state = await readState(db);
    expect(state?.queues[BING_KEY]).toContain('bing:20261116');
    expect(state?.queues[WALLHAVEN_KEY]).toContain('wh:1');
  });

  it('serializes concurrent refills for different Unsplash queries under the shared Unsplash lock', async () => {
    const locks = createMemoryLocks();
    const db = openWallpaperDb(
      indexedDB,
      `test-unsplash-serial-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`,
    );
    const providerState = createMemoryProviderState();
    const order: string[] = [];
    const firstFetchStarted = Promise.withResolvers<void>();
    const firstFetchGate = Promise.withResolvers<Response>();
    let fetchCount = 0;

    const makeUnsplashResponse = (id: string) =>
      new Response(
        JSON.stringify([
          {
            id,
            width: 3840,
            height: 2160,
            alt_description: `photo ${id}`,
            urls: { raw: `https://images.unsplash.com/${id}` },
            links: { html: `https://unsplash.com/photos/${id}` },
            user: { name: 'Tester' },
          },
        ]),
        {
          status: 200,
          headers: { 'content-type': 'application/json', 'X-Ratelimit-Remaining': '40' },
        },
      );

    const unsplash = createUnsplashProvider({
      state: providerState,
      now: () => 1_700_000_000_000,
      fetch: async (input) => {
        fetchCount += 1;
        order.push(`start:${fetchCount}:${new URL(input).pathname}`);
        if (fetchCount === 1) {
          firstFetchStarted.resolve();
          const response = await firstFetchGate.promise;
          order.push('end:1');
          return response;
        }
        order.push(`end:${fetchCount}`);
        return makeUnsplashResponse('second');
      },
    });

    const engine = createWallpaperEngine({
      db,
      providers: { unsplash },
      analyze: vi.fn(async () => analysis()),
      fetchBlob: vi.fn(async () => imageBlob()),
      withLock: locks.withLock,
      now: () => 1_700_000_000_000,
      random: () => 0,
      broadcast: () => undefined,
    });

    const first = engine.refill(
      config({ source: 'unsplash', query: 'topic:wallpapers|popular', apiKey: 'demo-key' }),
      { manual: true, target: 1 },
    );
    const second = engine.refill(
      config({ source: 'unsplash', query: 'topic:nature|popular', apiKey: 'demo-key' }),
      { manual: true, target: 1 },
    );

    await firstFetchStarted.promise;
    expect(order).toEqual(['start:1:/topics/wallpapers/photos']);

    firstFetchGate.resolve(makeUnsplashResponse('first'));
    const [firstResult, secondResult] = await Promise.all([first, second]);

    expect(firstResult).toEqual({ status: 'ok', added: ['us:first'] });
    expect(secondResult).toEqual({ status: 'ok', added: ['us:second'] });
    expect(order).toEqual([
      'start:1:/topics/wallpapers/photos',
      'end:1',
      'start:2:/topics/nature/photos',
      'end:2',
    ]);
    const rate = await providerState.get<{ requests: number[] }>('unsplash_rate');
    expect(rate?.requests).toHaveLength(2);
  });

  it('aborts a manual refill cleanly after manualLockTimeoutMs when the same source lock is held', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      const locks = createMemoryLocks();
      const db = openWallpaperDb(
        indexedDB,
        `test-lock-wait-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`,
      );
      const bingStarted = Promise.withResolvers<void>();
      const bingGate = Promise.withResolvers<RemoteCandidate[]>();
      const bing: WallpaperProvider = {
        listCandidates: vi.fn(() => {
          bingStarted.resolve();
          return bingGate.promise;
        }),
      };

      const engine = createWallpaperEngine({
        db,
        providers: { bing },
        analyze: vi.fn(async () => analysis()),
        fetchBlob: vi.fn(async () => imageBlob()),
        withLock: locks.withLock,
        now: () => 1_700_000_000_000,
        random: () => 0,
        broadcast: () => undefined,
        manualLockTimeoutMs: 500,
        discoveryTimeoutMs: 60_000,
      });

      const background = engine.refill(config());
      await bingStarted.promise;

      const manual = engine.refill(config(), { manual: true });
      await vi.advanceTimersByTimeAsync(500);

      const manualResult = await manual;
      expect(manualResult).toEqual({
        status: 'busy',
        added: [],
        message: '壁纸正在更新中，请稍后再试',
      });

      bingGate.resolve([candidate('bing:20261116')]);
      const bgResult = await background;
      expect(bgResult).toEqual({ status: 'ok', added: ['bing:20261116'] });
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it('passes a discovery AbortSignal to provider.listCandidates and times out hung discovery', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      const db = openWallpaperDb(
        indexedDB,
        `test-discovery-signal-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`,
      );
      const discoveryStarted = Promise.withResolvers<void>();
      let receivedSignal: AbortSignal | undefined;
      const bing: WallpaperProvider = {
        listCandidates: (ctx) =>
          new Promise<RemoteCandidate[]>((_resolve, reject) => {
            receivedSignal = ctx.signal;
            discoveryStarted.resolve();
            ctx.signal?.addEventListener(
              'abort',
              () => reject(new DOMException('Aborted', 'AbortError')),
              { once: true },
            );
          }),
      };

      const engine = createWallpaperEngine({
        db,
        providers: { bing },
        analyze: vi.fn(async () => analysis()),
        fetchBlob: vi.fn(async () => imageBlob()),
        withLock: async (_name, _ifAvailable, fn) => fn(),
        now: () => 1_700_000_000_000,
        random: () => 0,
        broadcast: () => undefined,
        discoveryTimeoutMs: 1_000,
      });

      const pending = engine.refill(config());
      await discoveryStarted.promise;
      expect(receivedSignal).toBeDefined();
      expect(receivedSignal?.aborted).toBe(false);

      await vi.advanceTimersByTimeAsync(1_000);
      const result = await pending;
      expect(result).toEqual({ status: 'failed', added: [], message: '请求超时' });
      expect(receivedSignal?.aborted).toBe(true);
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it('webLocks omits signal when ifAvailable=true and maps AbortError before grant to LOCK_BUSY', async () => {
    const requestMock = vi.fn();
    const originalNavigator = globalThis.navigator;
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: { locks: { request: requestMock } },
    });

    try {
      requestMock.mockImplementationOnce(async (_name, opts, cb) => {
        expect(opts).toEqual({ ifAvailable: true });
        return cb(null);
      });
      const bgController = new AbortController();
      await expect(
        webLocks('test-lock', true, async () => 'ok', bgController.signal),
      ).resolves.toBe(LOCK_BUSY);

      const manualController = new AbortController();
      requestMock.mockImplementationOnce(async (_name, opts) => {
        expect(opts).toEqual({ signal: manualController.signal });
        manualController.abort();
        throw new DOMException('The lock request is aborted.', 'AbortError');
      });
      await expect(
        webLocks('test-lock', false, async () => 'ok', manualController.signal),
      ).resolves.toBe(LOCK_BUSY);

      // An AbortError thrown by fn() AFTER acquiring the lock must propagate, not become LOCK_BUSY.
      const acquiredController = new AbortController();
      requestMock.mockImplementationOnce(async (_name, _opts, cb) => cb({ name: 'test-lock' }));
      await expect(
        webLocks(
          'test-lock',
          false,
          async () => {
            throw new DOMException('Inner abort', 'AbortError');
          },
          acquiredController.signal,
        ),
      ).rejects.toThrow('Inner abort');
    } finally {
      Object.defineProperty(globalThis, 'navigator', {
        configurable: true,
        value: originalNavigator,
      });
    }
  });
});

const sizedBlob = (size: number, type: string): Blob => {
  const blob = new Blob([new Uint8Array(1)], { type });
  Object.defineProperty(blob, 'size', { value: size });
  return blob;
};

describe('wallpaper engine validation, favorites restore, backup export, and state recovery', () => {
  it('enforces downloadCandidate MIME, MIN_BYTES, and MAX_BYTES guards during refill', async () => {
    // Candidate metadata bytes > MAX_BYTES is rejected before calling fetchBlob.
    const fetchMock = vi.fn(async () => imageBlob());
    const oversizedMeta = createHarness({ fetchBlob: fetchMock });
    oversizedMeta.provider.setCandidates([candidate('bing:too-big-meta', { bytes: MAX_BYTES + 1 })]);
    await expect(oversizedMeta.engine.refill(config(), { manual: true })).resolves.toEqual({
      status: 'failed',
      added: [],
      message: '图片过大',
    });
    expect(fetchMock).not.toHaveBeenCalled();

    // Non-image MIME type is rejected.
    const badMime = createHarness({
      fetchBlob: async () => new Blob([new Uint8Array(MIN_BYTES + 1)], { type: 'text/html' }),
    });
    badMime.provider.setCandidates([candidate('bing:html')]);
    await expect(badMime.engine.refill(config(), { manual: true })).resolves.toEqual({
      status: 'failed',
      added: [],
      message: '下载内容不是图片',
    });

    // Blob smaller than MIN_BYTES is rejected.
    const tooSmall = createHarness({
      fetchBlob: async () => new Blob([new Uint8Array(MIN_BYTES - 1)], { type: 'image/jpeg' }),
    });
    tooSmall.provider.setCandidates([candidate('bing:tiny')]);
    await expect(tooSmall.engine.refill(config(), { manual: true })).resolves.toEqual({
      status: 'failed',
      added: [],
      message: '图片文件过小',
    });

    // Downloaded blob larger than MAX_BYTES is rejected.
    const tooLarge = createHarness({
      fetchBlob: async () => sizedBlob(MAX_BYTES + 1, 'image/jpeg'),
    });
    tooLarge.provider.setCandidates([candidate('bing:huge')]);
    await expect(tooLarge.engine.refill(config(), { manual: true })).resolves.toEqual({
      status: 'failed',
      added: [],
      message: '图片过大',
    });
  });

  it('rejects non-image files and files over 40 MB in addLocalImages', async () => {
    const h = createHarness();
    const nonImage = new Blob(['plain text'], { type: 'text/plain' });
    await expect(h.engine.addLocalImages([nonImage])).rejects.toThrow('只支持图片文件');

    const oversized = sizedBlob(MAX_LOCAL_BYTES + 1, 'image/png');
    await expect(h.engine.addLocalImages([oversized])).rejects.toThrow('图片不能超过 40MB');
    expect(await h.engine.list({ origin: 'local' })).toEqual([]);
  });

  it('restores missing favorites via refill on favorites and reports failure when downloads fail', async () => {
    const h = createHarness();
    const missingFav: WallpaperMeta = {
      id: 'bing:fav-missing',
      origin: 'bing',
      sourceKey: BING_KEY,
      downloadUrl: 'https://example.test/fav-missing.jpg',
      addedAt: 10,
      lastShownAt: 0,
      favorite: true,
      banned: false,
      hasBlob: false,
    };
    await h.db.run([STORE_META], 'readwrite', (tx) => tx.put(STORE_META, missingFav));

    const result = await h.engine.refill(config({ source: 'favorites', query: '' }), { manual: true });
    expect(result).toEqual({ status: 'ok', added: ['bing:fav-missing'] });
    expect(await h.engine.getBlob('bing:fav-missing')).not.toBeNull();
    expect(await h.engine.getThumb('bing:fav-missing')).not.toBeNull();
    const restored = (await h.engine.list({ favorite: true })).find((item) => item.id === 'bing:fav-missing');
    expect(restored).toMatchObject({
      hasBlob: true,
      mimeType: 'image/jpeg',
      avgColor: '#123456',
      lumaCenter: 0.42,
    });

    // When all missing favorites fail to download, refill returns status: 'failed'.
    const failing = createHarness({
      fetchBlob: async () => {
        throw new Error('下载失败（HTTP 503）');
      },
    });
    await failing.db.run([STORE_META], 'readwrite', (tx) => tx.put(STORE_META, missingFav));
    await expect(
      failing.engine.refill(config({ source: 'favorites', query: '' }), { manual: true }),
    ).resolves.toEqual({
      status: 'failed',
      added: [],
      message: '下载失败（HTTP 503）',
    });
  });

  it('exportForBackup round-trips local images and non-local favorites', async () => {
    const h = createHarness();
    const localBytes = new Uint8Array([10, 20, 30, 40, 50]);
    const localBlob = new Blob([localBytes], { type: 'image/png' });
    await putImage(
      h.db,
      'local:fav-local',
      { origin: 'local', sourceKey: 'local', title: 'Mine', favorite: true, mimeType: 'image/png' },
      localBlob,
    );
    await putImage(h.db, 'bing:fav-remote', { favorite: true, publishedAt: '20261116' });
    await putImage(h.db, 'bing:regular', { favorite: false });

    const backup = await h.engine.exportForBackup();
    expect(backup.local).toHaveLength(1);
    expect(backup.local[0].meta.id).toBe('local:fav-local');
    expect(backup.local[0].dataUrl.startsWith('data:image/png;base64,')).toBe(true);
    // Local favorites live in `local`, not duplicated in `favorites`.
    expect(backup.favorites.map((item) => item.id)).toEqual(['bing:fav-remote']);

    // Round-trip into a fresh engine instance.
    const target = createHarness();
    await target.engine.importFromBackup(backup, { replace: true });
    const restoredLocal = await target.engine.getBlob('local:fav-local');
    expect(restoredLocal).not.toBeNull();
    expect(new Uint8Array(await restoredLocal!.arrayBuffer())).toEqual(localBytes);
    expect((await target.engine.list({ favorite: true })).map((item) => item.id).sort()).toEqual([
      'bing:fav-remote',
      'local:fav-local',
    ]);
  });

  it('throws localized empty-pool messages on next() for local, favorites, and remote sources', async () => {
    const h = createHarness();

    await expect(h.engine.next(localConfig())).rejects.toThrow('本地图库为空');
    await expect(h.engine.next(config({ source: 'favorites', query: '' }))).rejects.toThrow(
      '还没有收藏的壁纸',
    );

    // When only the current image is in the local pool, next() reports no more wallpapers.
    await putImage(h.db, 'local:only', { origin: 'local', sourceKey: 'local' });
    await h.engine.show('local:only');
    await expect(h.engine.next(localConfig())).rejects.toThrow('没有更多壁纸了');

    // Remote source with zero candidates returns the refill message.
    h.provider.setCandidates([]);
    await expect(h.engine.next(config())).rejects.toThrow('暂时没有新的壁纸');

    // Remote source with provider error surfaces that error message.
    h.provider.setError(new Error('Bing 接口不可用'));
    await expect(h.engine.next(config())).rejects.toThrow('Bing 接口不可用');
  });

  it('recovers cleanly from corrupted persisted state via normalizeState', async () => {
    const h = createHarness();
    const overlongBack = Array.from({ length: MAX_BACK + 10 }, (_, i) => `bing:b${i}`);
    const corrupted = {
      currentId: 12345,
      back: overlongBack,
      forward: 'not-an-array',
      queues: null,
      lastRotatedAt: 'yesterday',
      failures: 'broken',
    };
    await h.db.run([STORE_STATE], 'readwrite', (tx) => tx.put(STORE_STATE, corrupted, STATE_KEY));

    const recovered = await h.engine.getState();
    expect(recovered.currentId).toBeNull();
    expect(recovered.back).toHaveLength(MAX_BACK);
    expect(recovered.back[0]).toBe('bing:b0');
    expect(recovered.forward).toEqual([]);
    expect(recovered.queues).toEqual({});
    expect(recovered.lastRotatedAt).toBe(0);
    expect(recovered.failures).toEqual({});
  });

  it('resolveOnLoad fast path uses 1 readonly transaction without getAll(STORE_META) and returns blob + canGoBack', async () => {
    const h = createHarness();
    await putImage(h.db, 'bing:prev', { lastShownAt: h.now.value - 10_000 });
    await putImage(h.db, 'bing:curr', { lastShownAt: h.now.value });
    await writeState(h.db, {
      ...createEmptyState(),
      currentId: 'bing:curr',
      back: ['bing:prev'],
      lastRotatedAt: h.now.value,
    });

    const txLog: Array<{ stores: string[]; mode: IDBTransactionMode; getAllStores: string[] }> = [];
    const instrumentedDb: WallpaperDb = {
      run(stores, mode, fn) {
        const entry = { stores: [...stores], mode, getAllStores: [] as string[] };
        txLog.push(entry);
        return h.db.run(stores, mode, (tx) =>
          fn({
            ...tx,
            getAll: <T,>(store: Parameters<typeof tx.getAll>[0]) => {
              entry.getAllStores.push(store);
              return tx.getAll<T>(store);
            },
          }),
        );
      },
    };
    const instrumentedEngine = createWallpaperEngine({
      db: instrumentedDb,
      providers: { bing: h.provider },
      analyze: vi.fn(async () => analysis()),
      fetchBlob: vi.fn(async () => imageBlob()),
      withLock: async (_name, _ifAvailable, fn) => fn(),
      now: () => h.now.value,
      random: () => 0,
    });

    const displayed = await instrumentedEngine.resolveOnLoad(config({ rotation: 'daily' }), {
      isNewSession: false,
    });

    expect(displayed?.meta.id).toBe('bing:curr');
    expect(displayed?.blob).toBeInstanceOf(Blob);
    expect(displayed?.canGoBack).toBe(true);
    expect(txLog).toHaveLength(1);
    expect(txLog[0].mode).toBe('readonly');
    expect(txLog[0].stores).toEqual([STORE_STATE, STORE_META, STORE_BLOBS]);
    expect(txLog[0].getAllStores).toEqual([]);

    // Also verify canGoBack === false when back stack is empty.
    await writeState(h.db, {
      ...createEmptyState(),
      currentId: 'bing:curr',
      back: [],
      lastRotatedAt: h.now.value,
    });
    txLog.length = 0;
    const noBack = await instrumentedEngine.resolveOnLoad(config({ rotation: 'daily' }), {
      isNewSession: false,
    });
    expect(noBack?.canGoBack).toBe(false);
    expect(txLog).toHaveLength(1);
    expect(txLog[0].mode).toBe('readonly');
  });

  it('resolveOnLoad falls back to readwrite on due rotation, unusable current, and missing blob while updating history', async () => {
    const h = createHarness();
    await putImage(h.db, 'bing:1', { lastShownAt: h.now.value });
    await putImage(h.db, 'bing:2', { lastShownAt: 0 });
    await putImage(h.db, 'bing:3', { lastShownAt: 0 });
    await writeState(h.db, {
      ...createEmptyState(),
      currentId: 'bing:1',
      queues: { [BING_KEY]: ['bing:2', 'bing:3'] },
      lastRotatedAt: h.now.value - 2 * 3_600_000,
    });

    // 1. Due rotation (hourly) falls back to readwrite and pushes previous to back history.
    const rotated = await h.engine.resolveOnLoad(config({ rotation: 'hourly' }), { isNewSession: false });
    expect(rotated?.meta.id).toBe('bing:2');
    expect(rotated?.canGoBack).toBe(true);
    expect((await readState(h.db))?.back[0]).toBe('bing:1');

    // 2. Unusable current entry (banned) falls back to readwrite and selects next usable entry.
    await h.db.run([STORE_META], 'readwrite', async (tx) => {
      const curr = await tx.get<WallpaperMeta>(STORE_META, 'bing:2');
      if (curr) await tx.put(STORE_META, { ...curr, banned: true });
    });
    const afterUnusable = await h.engine.resolveOnLoad(config({ rotation: 'manual' }), {
      isNewSession: false,
    });
    expect(afterUnusable?.meta.id).toBe('bing:3');
    expect(afterUnusable?.canGoBack).toBe(true);
    expect((await readState(h.db))?.currentId).toBe('bing:3');

    // 3. Missing blob in STORE_BLOBS for current entry falls back to readwrite, marks hasBlob=false, and rotates.
    await h.db.run([STORE_BLOBS], 'readwrite', (tx) => tx.delete(STORE_BLOBS, 'bing:3'));
    const afterMissingBlob = await h.engine.resolveOnLoad(config({ rotation: 'manual' }), {
      isNewSession: false,
    });
    expect(afterMissingBlob?.meta.id).toBe('bing:1');
    expect(afterMissingBlob?.blob).toBeInstanceOf(Blob);
    expect(afterMissingBlob?.canGoBack).toBe(true);
    const brokenMeta = await h.db.run([STORE_META], 'readonly', (tx) =>
      tx.get<WallpaperMeta>(STORE_META, 'bing:3'),
    );
    expect(brokenMeta?.hasBlob).toBe(false);
    expect((await readState(h.db))?.back[0]).toBe('bing:3');
  });

  it('getLibrarySnapshot executes 1 readonly transaction and matches list() and stats()', async () => {
    const h = createHarness();
    await putImage(h.db, 'local:1', { origin: 'local', sourceKey: 'local', addedAt: 100, bytes: 1000 });
    await putImage(h.db, 'local:2', {
      origin: 'local',
      sourceKey: 'local',
      addedAt: 200,
      favorite: true,
      bytes: 2000,
    });
    // Seed 25 recent remote images to verify the 20-item cap and ordering.
    for (let i = 1; i <= 25; i += 1) {
      await putImage(h.db, `bing:r${i}`, {
        addedAt: i,
        lastShownAt: 1000 + i,
        favorite: i === 25,
        bytes: 500,
      });
    }
    await writeState(h.db, {
      ...createEmptyState(),
      failures: { [BING_KEY]: { count: 1, lastAt: h.now.value, message: '网络超时' } },
    });

    const txModes: IDBTransactionMode[] = [];
    const instrumentedDb: WallpaperDb = {
      run(stores, mode, fn) {
        txModes.push(mode);
        return h.db.run(stores, mode, fn);
      },
    };
    const instrumentedEngine = createWallpaperEngine({
      db: instrumentedDb,
      providers: { bing: h.provider },
      analyze: vi.fn(async () => analysis()),
      fetchBlob: vi.fn(async () => imageBlob()),
      withLock: async (_name, _ifAvailable, fn) => fn(),
      now: () => h.now.value,
      random: () => 0,
    });

    const snapshot = await instrumentedEngine.getLibrarySnapshot();
    expect(txModes).toEqual(['readonly']);

    const [expectedLocals, expectedFavorites, expectedRecent, expectedStats] = await Promise.all([
      h.engine.list({ origin: 'local' }),
      h.engine.list({ favorite: true }),
      h.engine.list({ recent: true, limit: 20 }),
      h.engine.stats(),
    ]);

    expect(snapshot.locals).toEqual(expectedLocals);
    expect(snapshot.favorites).toEqual(expectedFavorites);
    expect(snapshot.recent).toEqual(expectedRecent);
    expect(snapshot.recent).toHaveLength(20);
    expect(snapshot.stats).toEqual(expectedStats);
  });

  it('getThumbs batches multiple IDs into 1 readonly transaction with STORE_BLOBS fallback', async () => {
    const h = createHarness();
    const thumbA = new Blob(['thumb-a'], { type: 'image/webp' });
    const blobA = new Blob(['full-a'], { type: 'image/jpeg' });
    const blobB = new Blob(['full-b'], { type: 'image/jpeg' });

    await putImage(h.db, 'bing:a', {}, blobA);
    await h.db.run([STORE_THUMBS], 'readwrite', (tx) => tx.put(STORE_THUMBS, thumbA, 'bing:a'));
    await putImage(h.db, 'bing:b', {}, blobB); // No thumb stored -> must fall back to STORE_BLOBS.

    const txLog: Array<{ stores: string[]; mode: IDBTransactionMode }> = [];
    const instrumentedDb: WallpaperDb = {
      run(stores, mode, fn) {
        txLog.push({ stores: [...stores], mode });
        return h.db.run(stores, mode, fn);
      },
    };
    const instrumentedEngine = createWallpaperEngine({
      db: instrumentedDb,
      providers: { bing: h.provider },
      analyze: vi.fn(async () => analysis()),
      fetchBlob: vi.fn(async () => imageBlob()),
      withLock: async (_name, _ifAvailable, fn) => fn(),
      now: () => h.now.value,
      random: () => 0,
    });

    // Empty request opens zero transactions.
    const empty = await instrumentedEngine.getThumbs([]);
    expect(empty.size).toBe(0);
    expect(txLog).toHaveLength(0);

    // Duplicate IDs + thumb hit + blob fallback + missing ID all resolve in 1 readonly transaction.
    const map = await instrumentedEngine.getThumbs(['bing:a', 'bing:b', 'bing:a', 'bing:missing']);
    expect(txLog).toEqual([{ stores: [STORE_THUMBS, STORE_BLOBS], mode: 'readonly' }]);
    expect(await map.get('bing:a')?.text()).toBe('thumb-a');
    expect(await map.get('bing:b')?.text()).toBe('full-b');
    expect(map.get('bing:missing')).toBeNull();
  });
});
