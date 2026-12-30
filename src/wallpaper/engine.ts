/**
 * Wallpaper engine: library, rotation, prefetch queues, history, GC.
 * CORE MODULE (docs/redesign/DESIGN.md §5, §8.2, §9) — omp may call but must not modify.
 *
 * Invariants:
 * - Every state change happens inside one readwrite transaction that re-reads the state
 *   (multiple tabs and the service worker share the database).
 * - Network / decode work never happens inside a transaction.
 * - Favorites and local images are never garbage-collected.
 * - Banned / evicted remote images keep a tombstone meta (hasBlob=false) so they are not re-downloaded.
 */
import {
  ALL_STORES,
  STORE_BLOBS,
  STORE_META,
  STORE_STATE,
  STORE_THUMBS,
  type Tx,
  type WallpaperDb,
} from './db';
import { backoffMs, isRotationDue } from './rotation';
import { isAllowedWallpaperMime, sanitizeHttpUrl } from '../utils/safeUrl';
import {
  createEmptyState,
  isRemoteSource,
  sourceKeyOf,
  WallpaperError,
  type Displayed,
  type EngineConfig,
  type EngineState,
  type ImageAnalysis,
  type RefillResult,
  type RemoteCandidate,
  type RemoteSourceId,
  type SourceKey,
  type WallpaperBackup,
  type WallpaperLibrarySnapshot,
  type WallpaperMeta,
  type WallpaperProvider,
  type WallpaperStats,
} from './types';

export const QUEUE_TARGET = 3;
export const KEEP_DOWNLOADED = 30;
export const MAX_TOMBSTONES = 500;
export const MAX_BACK = 30;
export const MIN_BYTES = 50 * 1024;
export const MAX_BYTES = 12 * 1024 * 1024;
export const MAX_LOCAL_BYTES = 40 * 1024 * 1024;
export const MANUAL_LOCK_TIMEOUT_MS = 10_000;
export const DISCOVERY_TIMEOUT_MS = 30_000;
const STATE_KEY = 'engine';
const REFILL_LOCK = 'shining-wallpaper-refill';
const LOCK_WAIT_BUSY_MESSAGE = '壁纸正在更新中，请稍后再试';

export const LOCK_BUSY: unique symbol = Symbol('lock-busy');

/**
 * Returns the Web Lock name for a refill operation.
 *
 * Bing, Wallhaven, and favorites are isolated per sourceKey so a slow source never blocks
 * switching to another source. All Unsplash queries share one lock to protect the global
 * hourly rate ledger (`unsplash_rate`).
 */
export const refillLockKeyOf = (config: Pick<EngineConfig, 'source' | 'query'>): string => {
  if (config.source === 'unsplash') return `${REFILL_LOCK}:unsplash`;
  return `${REFILL_LOCK}:${sourceKeyOf(config)}`;
};

export interface EngineDeps {
  db: WallpaperDb;
  providers: Partial<Record<RemoteSourceId, WallpaperProvider>>;
  analyze: (blob: Blob) => Promise<ImageAnalysis>;
  fetchBlob: (url: string, signal?: AbortSignal) => Promise<Blob>;
  /** Runs fn under an exclusive named lock. ifAvailable=true → return LOCK_BUSY when held elsewhere. */
  withLock: <T>(
    name: string,
    ifAvailable: boolean,
    fn: () => Promise<T>,
    signal?: AbortSignal,
  ) => Promise<T | typeof LOCK_BUSY>;
  now?: () => number;
  random?: () => number;
  createId?: () => string;
  broadcast?: (message: { type: 'changed' }) => void;
  manualLockTimeoutMs?: number;
  discoveryTimeoutMs?: number;
}

export interface WallpaperEngine {
  resolveOnLoad(config: EngineConfig, opts: { isNewSession: boolean }): Promise<Displayed | null>;
  next(config: EngineConfig): Promise<Displayed | null>;
  previous(): Promise<Displayed | null>;
  showFromSource(config: EngineConfig): Promise<Displayed | null>;
  show(id: string): Promise<Displayed | null>;
  getCurrent(): Promise<Displayed | null>;
  getState(): Promise<EngineState>;
  setFavorite(id: string, favorite: boolean): Promise<WallpaperMeta | null>;
  ban(id: string): Promise<void>;
  addLocalImages(files: Blob[]): Promise<WallpaperMeta[]>;
  remove(id: string, config?: EngineConfig): Promise<Displayed | null>;
  /**
   * Library listing (no banned / no-image entries except favorites awaiting re-download).
   * `recent: true` → only shown images that still have a blob, newest shown first; `limit` caps the result.
   */
  list(filter?: {
    sourceKey?: SourceKey;
    favorite?: boolean;
    origin?: WallpaperMeta['origin'];
    recent?: boolean;
    limit?: number;
  }): Promise<WallpaperMeta[]>;
  getBlob(id: string): Promise<Blob | null>;
  getThumb(id: string): Promise<Blob | null>;
  getThumbs(ids: string[]): Promise<Map<string, Blob | null>>;
  refill(config: EngineConfig, opts?: { manual?: boolean; target?: number }): Promise<RefillResult>;
  clearCache(): Promise<number>;
  stats(): Promise<WallpaperStats>;
  getLibrarySnapshot(): Promise<WallpaperLibrarySnapshot>;
  exportForBackup(): Promise<WallpaperBackup>;
  /**
   * Restores user wallpaper data from a backup. With `replace` (backup import = "覆盖当前所有数据"):
   * existing local images are deleted, existing favorites are unmarked and the current/history/queues
   * are reset first; downloaded remote cache (not user data) is kept and re-pooled.
   */
  importFromBackup(backup: WallpaperBackup, opts?: { replace?: boolean }): Promise<void>;
  migrateLegacyLocalWallpaper(blob: Blob): Promise<WallpaperMeta | null>;
}

// ---------------------------------------------------------------------------
// helpers (pure)

const isUsable = (meta: WallpaperMeta | undefined): meta is WallpaperMeta =>
  Boolean(meta && !meta.banned && meta.hasBlob);

const inPool = (meta: WallpaperMeta, sourceKey: SourceKey): boolean => {
  if (sourceKey === 'favorites') return meta.favorite;
  if (sourceKey === 'local') return meta.origin === 'local';
  return meta.sourceKey === sourceKey;
};

type ListFilter = Parameters<WallpaperEngine['list']>[0];

const filterMetas = (metas: WallpaperMeta[], filter: ListFilter = {}): WallpaperMeta[] => {
  const filtered = metas
    .filter((meta) => !meta.banned)
    .filter((meta) => (filter.favorite === undefined ? true : meta.favorite === filter.favorite))
    .filter((meta) => (filter.origin ? meta.origin === filter.origin : true))
    .filter((meta) => (filter.sourceKey ? inPool(meta, filter.sourceKey) : true))
    .filter((meta) => (filter.recent ? meta.hasBlob && meta.lastShownAt > 0 : meta.hasBlob || meta.favorite))
    .sort((a, b) => (filter.recent ? b.lastShownAt - a.lastShownAt : b.addedAt - a.addedAt));
  return filter.limit !== undefined ? filtered.slice(0, Math.max(0, filter.limit)) : filtered;
};

const computeStats = (metas: WallpaperMeta[], state: EngineState): WallpaperStats => {
  const stored = metas.filter((meta) => meta.hasBlob);
  return {
    count: stored.length,
    bytes: stored.reduce((sum, meta) => sum + (meta.bytes ?? 0), 0),
    failures: state.failures,
  };
};

const normalizeState = (raw: Partial<EngineState> | undefined): EngineState => {
  const base = createEmptyState();
  if (!raw) return base;
  return {
    currentId: typeof raw.currentId === 'string' ? raw.currentId : null,
    back: Array.isArray(raw.back) ? raw.back.slice(0, MAX_BACK) : [],
    forward: Array.isArray(raw.forward) ? raw.forward.slice(0, MAX_BACK) : [],
    queues: raw.queues && typeof raw.queues === 'object' ? raw.queues : {},
    lastRotatedAt: typeof raw.lastRotatedAt === 'number' ? raw.lastRotatedAt : 0,
    failures: raw.failures && typeof raw.failures === 'object' ? raw.failures : {},
  };
};

const removeEverywhere = (state: EngineState, id: string) => {
  state.back = state.back.filter((entry) => entry !== id);
  state.forward = state.forward.filter((entry) => entry !== id);
  for (const key of Object.keys(state.queues)) {
    state.queues[key] = state.queues[key].filter((entry) => entry !== id);
  }
};

/** Bing queues stay sorted newest-first by publishedAt; others append. */
const insertIntoQueue = (
  queue: string[],
  meta: WallpaperMeta,
  metas: Map<string, WallpaperMeta>,
): string[] => {
  const next = queue.filter((entry) => entry !== meta.id);
  if (meta.origin !== 'bing' || !meta.publishedAt) {
    next.push(meta.id);
    return next;
  }
  const index = next.findIndex((entry) => {
    const other = metas.get(entry);
    return !other?.publishedAt || other.publishedAt < meta.publishedAt!;
  });
  if (index === -1) next.push(meta.id);
  else next.splice(index, 0, meta.id);
  return next;
};

const errorMessage = (error: unknown): string => {
  if (error instanceof Error && error.message) return error.message;
  return String(error || '未知错误');
};

const bytesToBase64 = (bytes: Uint8Array): string => {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
};

const blobToDataUrl = async (blob: Blob): Promise<string> =>
  `data:${blob.type || 'application/octet-stream'};base64,${bytesToBase64(new Uint8Array(await blob.arrayBuffer()))}`;

const safeLastShownAt = (meta: WallpaperMeta): number =>
  typeof meta.lastShownAt === 'number' && Number.isFinite(meta.lastShownAt) ? meta.lastShownAt : 0;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isFiniteNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);

const sanitizeBackupWallpaperMeta = (
  raw: unknown,
  overrides: Partial<WallpaperMeta> = {},
): WallpaperMeta => {
  if (!isRecord(raw)) throw new WallpaperError('备份文件中的壁纸元数据无效');
  if (typeof raw.id !== 'string' || raw.id.trim().length === 0) {
    throw new WallpaperError('备份文件中的壁纸元数据无效');
  }
  const rawOrigin = overrides.origin ?? raw.origin;
  const origin: WallpaperMeta['origin'] =
    rawOrigin === 'local' || (typeof rawOrigin === 'string' && isRemoteSource(rawOrigin))
      ? rawOrigin
      : (() => {
          throw new WallpaperError('备份文件中的壁纸元数据无效');
        })();
  const rawSourceKey = overrides.sourceKey ?? raw.sourceKey;
  if (typeof rawSourceKey !== 'string' || rawSourceKey.trim().length === 0) {
    throw new WallpaperError('备份文件中的壁纸元数据无效');
  }

  const sanitized: WallpaperMeta = {
    id: raw.id,
    origin,
    sourceKey: rawSourceKey,
    addedAt: isFiniteNumber(raw.addedAt) ? raw.addedAt : 0,
    lastShownAt: isFiniteNumber(raw.lastShownAt) ? raw.lastShownAt : 0,
    favorite: typeof overrides.favorite === 'boolean' ? overrides.favorite : Boolean(raw.favorite),
    banned: typeof overrides.banned === 'boolean' ? overrides.banned : Boolean(raw.banned),
    hasBlob: typeof overrides.hasBlob === 'boolean' ? overrides.hasBlob : Boolean(raw.hasBlob),
  };

  if (typeof raw.title === 'string') sanitized.title = raw.title;
  if (typeof raw.author === 'string') sanitized.author = raw.author;
  if (typeof raw.copyright === 'string') sanitized.copyright = raw.copyright;
  if (typeof raw.pageUrl === 'string') {
    const safePageUrl = sanitizeHttpUrl(raw.pageUrl);
    if (safePageUrl) sanitized.pageUrl = safePageUrl;
  }
  if (typeof raw.downloadUrl === 'string') {
    const safeDownloadUrl = sanitizeHttpUrl(raw.downloadUrl);
    if (safeDownloadUrl) sanitized.downloadUrl = safeDownloadUrl;
  }
  if (typeof raw.downloadLocation === 'string') {
    const safeDownloadLocation = sanitizeHttpUrl(raw.downloadLocation);
    if (safeDownloadLocation) sanitized.downloadLocation = safeDownloadLocation;
  }
  if (isFiniteNumber(raw.width)) sanitized.width = raw.width;
  if (isFiniteNumber(raw.height)) sanitized.height = raw.height;
  if (isFiniteNumber(raw.bytes)) sanitized.bytes = raw.bytes;
  if (typeof raw.mimeType === 'string' && isAllowedWallpaperMime(raw.mimeType)) {
    sanitized.mimeType = raw.mimeType.split(';')[0].trim().toLowerCase();
  }
  if (typeof raw.publishedAt === 'string') sanitized.publishedAt = raw.publishedAt;
  if (typeof raw.avgColor === 'string') sanitized.avgColor = raw.avgColor;
  if (isFiniteNumber(raw.lumaCenter)) sanitized.lumaCenter = raw.lumaCenter;

  if (isFiniteNumber(overrides.width)) sanitized.width = overrides.width;
  if (isFiniteNumber(overrides.height)) sanitized.height = overrides.height;
  if (isFiniteNumber(overrides.bytes)) sanitized.bytes = overrides.bytes;
  if (typeof overrides.mimeType === 'string') sanitized.mimeType = overrides.mimeType;
  if (typeof overrides.avgColor === 'string') sanitized.avgColor = overrides.avgColor;
  if (isFiniteNumber(overrides.lumaCenter)) sanitized.lumaCenter = overrides.lumaCenter;

  return sanitized;
};

const dataUrlToBlob = (dataUrl: string): Blob => {
  if (typeof dataUrl !== 'string') throw new WallpaperError('图片数据格式无效');
  const match = /^data:([^;,]+);base64,(.+)$/s.exec(dataUrl);
  if (!match) throw new WallpaperError('图片数据格式无效');
  const [, rawType, rawPayload] = match;
  const type = rawType.trim().toLowerCase();
  if (!isAllowedWallpaperMime(type)) {
    throw new WallpaperError('不支持的图片格式');
  }
  const payload = rawPayload.replace(/\s+/g, '');
  if (!payload) throw new WallpaperError('图片数据格式无效');
  const padding = payload.endsWith('==') ? 2 : payload.endsWith('=') ? 1 : 0;
  const estimatedBytes = Math.floor((payload.length * 3) / 4) - padding;
  if (estimatedBytes <= 0) throw new WallpaperError('图片数据格式无效');
  if (estimatedBytes > MAX_LOCAL_BYTES) {
    throw new WallpaperError('图片不能超过 40MB');
  }
  try {
    const binary = atob(payload);
    if (binary.length === 0) throw new WallpaperError('图片数据格式无效');
    if (binary.length > MAX_LOCAL_BYTES) {
      throw new WallpaperError('图片不能超过 40MB');
    }
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    return new Blob([bytes], { type });
  } catch (error) {
    if (error instanceof WallpaperError) throw error;
    throw new WallpaperError('图片数据格式无效');
  }
};

const defaultCreateId = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

// ---------------------------------------------------------------------------

export const createWallpaperEngine = (deps: EngineDeps): WallpaperEngine => {
  const now = deps.now ?? (() => Date.now());
  const random = deps.random ?? Math.random;
  const createId = deps.createId ?? defaultCreateId;
  const broadcast = () => deps.broadcast?.({ type: 'changed' });
  const manualLockTimeoutMs = deps.manualLockTimeoutMs ?? MANUAL_LOCK_TIMEOUT_MS;
  const discoveryTimeoutMs = deps.discoveryTimeoutMs ?? DISCOVERY_TIMEOUT_MS;
  const { db } = deps;

  // ----- transaction helpers ---------------------------------------------

  const loadState = async (tx: Tx) => normalizeState(await tx.get<EngineState>(STORE_STATE, STATE_KEY));
  const saveState = (tx: Tx, state: EngineState) => tx.put(STORE_STATE, state, STATE_KEY);
  const loadMetas = async (tx: Tx) => {
    const list = await tx.getAll<WallpaperMeta>(STORE_META);
    return new Map(list.map((meta) => [meta.id, meta]));
  };

  /** Chooses the next id for a pool; dequeues consumed queue entries. Does not change currentId. */
  const pickNext = (
    state: EngineState,
    metas: Map<string, WallpaperMeta>,
    sourceKey: SourceKey,
  ): string | null => {
    const queue = state.queues[sourceKey];
    if (queue) {
      while (queue.length > 0) {
        const id = queue.shift()!;
        const meta = metas.get(id);
        if (isUsable(meta) && id !== state.currentId && inPool(meta, sourceKey)) return id;
      }
    }

    const pool = [...metas.values()].filter(
      (meta) => isUsable(meta) && inPool(meta, sourceKey) && meta.id !== state.currentId,
    );
    if (pool.length === 0) return null;
    const oldest = Math.min(...pool.map(safeLastShownAt));
    const candidates = pool.filter((meta) => safeLastShownAt(meta) === oldest);
    return candidates[Math.floor(random() * candidates.length) % candidates.length].id;
  };

  type ShowMode = 'rotate' | 'forward' | 'back';

  const setCurrent = async (
    tx: Tx,
    state: EngineState,
    metas: Map<string, WallpaperMeta>,
    id: string,
    mode: ShowMode,
  ) => {
    const previous = state.currentId;
    if (previous && previous !== id) {
      if (mode === 'back') {
        state.forward = [previous, ...state.forward.filter((entry) => entry !== previous)].slice(0, MAX_BACK);
      } else {
        state.back = [previous, ...state.back.filter((entry) => entry !== previous)].slice(0, MAX_BACK);
      }
    }
    if (mode === 'rotate') state.forward = [];
    for (const key of Object.keys(state.queues)) {
      state.queues[key] = state.queues[key].filter((entry) => entry !== id);
    }
    state.back = state.back.filter((entry) => entry !== id);
    state.forward = state.forward.filter((entry) => entry !== id);
    state.currentId = id;
    state.lastRotatedAt = now();

    const meta = metas.get(id);
    if (meta) {
      meta.lastShownAt = now();
      await tx.put(STORE_META, meta);
    }
  };

  const loadDisplayed = async (id: string | null, canGoBack?: boolean): Promise<Displayed | null> => {
    if (!id) return null;
    return db.run([STORE_META, STORE_BLOBS], 'readonly', async (tx) => {
      const meta = await tx.get<WallpaperMeta>(STORE_META, id);
      if (!isUsable(meta)) return null;
      const blob = await tx.get<Blob>(STORE_BLOBS, id);
      if (!blob) return null;
      return canGoBack === undefined ? { meta, blob } : { meta, blob, canGoBack };
    });
  };

  const fallbackAny = (metas: Map<string, WallpaperMeta>): string | null => {
    let best: WallpaperMeta | null = null;
    for (const meta of metas.values()) {
      if (!isUsable(meta)) continue;
      if (!best || safeLastShownAt(meta) > safeLastShownAt(best)) best = meta;
    }
    return best?.id ?? null;
  };

  const deleteImageData = async (tx: Tx, id: string) => {
    await tx.delete(STORE_BLOBS, id);
    await tx.delete(STORE_THUMBS, id);
  };

  // ----- GC ----------------------------------------------------------------

  const collectGarbage = () =>
    db.run(ALL_STORES, 'readwrite', async (tx) => {
      const state = await loadState(tx);
      const metas = await loadMetas(tx);
      const protectedIds = new Set<string>([
        ...(state.currentId ? [state.currentId] : []),
        ...Object.values(state.queues).flat(),
        ...state.back.slice(0, 5),
        ...state.forward.slice(0, 5),
      ]);

      const removable = [...metas.values()]
        .filter(
          (meta) =>
            meta.origin !== 'local' && !meta.favorite && meta.hasBlob && !meta.banned && !protectedIds.has(meta.id),
        )
        .sort((a, b) => Math.max(b.lastShownAt, b.addedAt) - Math.max(a.lastShownAt, a.addedAt));

      let changed = false;
      for (const meta of removable.slice(KEEP_DOWNLOADED)) {
        meta.hasBlob = false;
        await tx.put(STORE_META, meta);
        await deleteImageData(tx, meta.id);
        removeEverywhere(state, meta.id);
        changed = true;
      }

      const tombstones = [...metas.values()]
        .filter((meta) => !meta.hasBlob && !meta.favorite && meta.origin !== 'local')
        .sort((a, b) => b.addedAt - a.addedAt);
      for (const meta of tombstones.slice(MAX_TOMBSTONES)) {
        await tx.delete(STORE_META, meta.id);
        changed = true;
      }

      if (changed) await saveState(tx, state);
      return changed;
    });

  // ----- downloading -------------------------------------------------------

  const downloadCandidate = async (candidate: RemoteCandidate): Promise<{ blob: Blob; analysis: ImageAnalysis }> => {
    if (candidate.bytes && candidate.bytes > MAX_BYTES) throw new WallpaperError('图片过大');
    const blob = await deps.fetchBlob(candidate.downloadUrl);
    if (!blob.type.startsWith('image/')) throw new WallpaperError('下载内容不是图片');
    if (blob.size < MIN_BYTES) throw new WallpaperError('图片文件过小');
    if (blob.size > MAX_BYTES) throw new WallpaperError('图片过大');
    const analysis = await deps.analyze(blob);
    return { blob, analysis };
  };

  const recordFailure = (sourceKey: SourceKey, message: string) =>
    db.run([STORE_STATE], 'readwrite', async (tx) => {
      const state = await loadState(tx);
      const previous = state.failures[sourceKey];
      state.failures[sourceKey] = { count: (previous?.count ?? 0) + 1, lastAt: now(), message };
      await saveState(tx, state);
    });

  const clearFailure = (sourceKey: SourceKey) =>
    db.run([STORE_STATE], 'readwrite', async (tx) => {
      const state = await loadState(tx);
      if (!state.failures[sourceKey]) return;
      delete state.failures[sourceKey];
      await saveState(tx, state);
    });

  /** Re-downloads favorites restored from a backup without image data. */
  const restoreMissingFavorites = async (): Promise<RefillResult> => {
    const missing = await db.run([STORE_META], 'readonly', async (tx) =>
      (await tx.getAll<WallpaperMeta>(STORE_META)).filter(
        (meta) => meta.favorite && !meta.hasBlob && !meta.banned && meta.downloadUrl,
      ),
    );
    const added: string[] = [];
    let lastError: string | undefined;
    for (const meta of missing) {
      try {
        const { blob, analysis } = await downloadCandidate({
          id: meta.id,
          source: meta.origin === 'local' ? 'bing' : meta.origin,
          sourceKey: meta.sourceKey,
          downloadUrl: meta.downloadUrl!,
        });
        await db.run([STORE_META, STORE_BLOBS, STORE_THUMBS], 'readwrite', async (tx) => {
          const current = await tx.get<WallpaperMeta>(STORE_META, meta.id);
          if (!current) return;
          await tx.put(STORE_BLOBS, blob, meta.id);
          if (analysis.thumb) await tx.put(STORE_THUMBS, analysis.thumb, meta.id);
          await tx.put(STORE_META, {
            ...current,
            hasBlob: true,
            bytes: blob.size,
            mimeType: blob.type,
            avgColor: analysis.avgColor,
            lumaCenter: analysis.lumaCenter,
          } satisfies WallpaperMeta);
        });
        added.push(meta.id);
      } catch (error) {
        lastError = errorMessage(error);
      }
    }
    if (added.length > 0) broadcast();
    if (missing.length > 0 && added.length === 0) return { status: 'failed', added, message: lastError };
    return { status: 'ok', added };
  };

  const refillRemote = async (
    config: EngineConfig,
    sourceKey: SourceKey,
    opts: { manual: boolean; target: number },
  ): Promise<RefillResult> => {
    const provider = deps.providers[config.source as RemoteSourceId];
    if (!provider) return { status: 'failed', added: [], message: '该来源暂不可用' };
    const snapshot = await db.run([STORE_STATE, STORE_META], 'readonly', async (tx) => ({
      state: await loadState(tx),
      metas: await loadMetas(tx),
    }));

    const failure = snapshot.state.failures[sourceKey];
    if (!opts.manual && failure && now() - failure.lastAt < backoffMs(failure.count)) {
      return { status: 'backoff', added: [], message: failure.message };
    }

    const queued = (snapshot.state.queues[sourceKey] ?? []).filter((id) => isUsable(snapshot.metas.get(id)));
    const need = opts.target - queued.length;
    if (need <= 0) return { status: 'full', added: [] };

    const excludeIds = new Set(snapshot.metas.keys());
    let candidates: RemoteCandidate[];
    const discoveryController = new AbortController();
    const discoveryTimer = setTimeout(() => discoveryController.abort(), discoveryTimeoutMs);
    try {
      candidates = await provider.listCandidates({
        sourceKey,
        query: config.query,
        apiKey: config.apiKey,
        excludeIds,
        limit: need * 3,
        signal: discoveryController.signal,
      });
    } catch (error) {
      const message = discoveryController.signal.aborted ? '请求超时' : errorMessage(error);
      await recordFailure(sourceKey, message);
      return { status: 'failed', added: [], message };
    } finally {
      clearTimeout(discoveryTimer);
    }

    const added: string[] = [];
    let lastError: string | undefined;
    for (const candidate of candidates) {
      if (added.length >= need) break;
      if (excludeIds.has(candidate.id)) continue;
      excludeIds.add(candidate.id);
      try {
        const { blob, analysis } = await downloadCandidate(candidate);
        const stored = await db.run(ALL_STORES, 'readwrite', async (tx) => {
          if (await tx.get<WallpaperMeta>(STORE_META, candidate.id)) return false;
          const meta: WallpaperMeta = {
            id: candidate.id,
            origin: candidate.source,
            sourceKey,
            title: candidate.title,
            author: candidate.author,
            copyright: candidate.copyright,
            pageUrl: candidate.pageUrl,
            downloadUrl: candidate.downloadUrl,
            downloadLocation: candidate.downloadLocation,
            width: analysis.width ?? candidate.width,
            height: analysis.height ?? candidate.height,
            bytes: blob.size,
            mimeType: blob.type,
            publishedAt: candidate.publishedAt,
            addedAt: now(),
            lastShownAt: 0,
            favorite: false,
            banned: false,
            hasBlob: true,
            avgColor: analysis.avgColor,
            lumaCenter: analysis.lumaCenter,
          };
          await tx.put(STORE_META, meta);
          await tx.put(STORE_BLOBS, blob, meta.id);
          if (analysis.thumb) await tx.put(STORE_THUMBS, analysis.thumb, meta.id);
          const state = await loadState(tx);
          const metas = await loadMetas(tx);
          state.queues[sourceKey] = insertIntoQueue(state.queues[sourceKey] ?? [], meta, metas);
          await saveState(tx, state);
          return true;
        });
        if (stored) added.push(candidate.id);
      } catch (error) {
        lastError = errorMessage(error);
      }
    }

    if (added.length > 0) {
      await clearFailure(sourceKey);
      await collectGarbage();
      broadcast();
      return { status: 'ok', added };
    }
    if (candidates.length === 0) {
      return { status: 'ok', added, message: '暂时没有新的壁纸' };
    }
    const message = lastError ?? '下载失败';
    await recordFailure(sourceKey, message);
    return { status: 'failed', added, message };
  };

  const refill: WallpaperEngine['refill'] = async (config, opts = {}) => {
    const manual = opts.manual ?? false;
    const target = opts.target ?? QUEUE_TARGET;
    if (config.source === 'local') return { status: 'skipped', added: [] };

    const lockName = refillLockKeyOf(config);
    const run = () =>
      config.source === 'favorites'
        ? restoreMissingFavorites()
        : refillRemote(config, sourceKeyOf(config), { manual, target });

    if (!manual) {
      const result = await deps.withLock(lockName, true, run);
      return result === LOCK_BUSY ? { status: 'busy', added: [] } : result;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), manualLockTimeoutMs);
    let acquired = false;
    let result: RefillResult | typeof LOCK_BUSY;
    try {
      result = await deps.withLock(
        lockName,
        false,
        () => {
          acquired = true;
          clearTimeout(timer);
          return run();
        },
        controller.signal,
      );
    } catch (error) {
      if (
        !acquired &&
        (controller.signal.aborted || (error instanceof DOMException && error.name === 'AbortError'))
      ) {
        return { status: 'busy', added: [], message: LOCK_WAIT_BUSY_MESSAGE };
      }
      throw error;
    } finally {
      clearTimeout(timer);
    }
    return result === LOCK_BUSY ? { status: 'busy', added: [], message: LOCK_WAIT_BUSY_MESSAGE } : result;
  };

  // ----- public: showing ---------------------------------------------------

  const resolveOnLoad: WallpaperEngine['resolveOnLoad'] = async (config, { isNewSession }) => {
    const sourceKey = sourceKeyOf(config);
    const fast = await db.run([STORE_STATE, STORE_META, STORE_BLOBS], 'readonly', async (tx) => {
      const state = await loadState(tx);
      if (!state.currentId) return null;
      const current = await tx.get<WallpaperMeta>(STORE_META, state.currentId);
      const currentUsable = isUsable(current);
      const due = isRotationDue(config.rotation, {
        now: now(),
        lastRotatedAt: state.lastRotatedAt,
        isNewSession,
        hasCurrent: currentUsable,
      });
      if (due || !currentUsable || !inPool(current, sourceKey)) return null;
      const blob = await tx.get<Blob>(STORE_BLOBS, state.currentId);
      if (!blob) return null;
      return { meta: current, blob, canGoBack: state.back.length > 0 } satisfies Displayed;
    });
    if (fast) return fast;

    return db.run([STORE_STATE, STORE_META, STORE_BLOBS], 'readwrite', async (tx) => {
      const state = await loadState(tx);
      const metas = await loadMetas(tx);
      const current = state.currentId ? metas.get(state.currentId) : undefined;
      let currentUsable = isUsable(current);
      let currentBlob: Blob | undefined;
      if (currentUsable && state.currentId) {
        currentBlob = await tx.get<Blob>(STORE_BLOBS, state.currentId);
        if (!currentBlob) {
          current!.hasBlob = false;
          await tx.put(STORE_META, current!);
          currentUsable = false;
        }
      }
      const due = isRotationDue(config.rotation, {
        now: now(),
        lastRotatedAt: state.lastRotatedAt,
        isNewSession,
        hasCurrent: currentUsable,
      });
      const currentInPool = currentUsable && inPool(current!, sourceKey);

      if (!due && currentInPool && currentBlob) {
        return { meta: current!, blob: currentBlob, canGoBack: state.back.length > 0 } satisfies Displayed;
      }

      const next = pickNext(state, metas, sourceKey);
      if (next) {
        await setCurrent(tx, state, metas, next, 'rotate');
        await saveState(tx, state);
        const meta = metas.get(next);
        const blob = await tx.get<Blob>(STORE_BLOBS, next);
        return meta && blob ? { meta, blob, canGoBack: state.back.length > 0 } : null;
      }
      if (currentUsable && currentBlob) {
        return { meta: current!, blob: currentBlob, canGoBack: state.back.length > 0 } satisfies Displayed;
      }
      const fallback = fallbackAny(metas);
      if (fallback) {
        await setCurrent(tx, state, metas, fallback, 'rotate');
        await saveState(tx, state);
        const meta = metas.get(fallback);
        const blob = await tx.get<Blob>(STORE_BLOBS, fallback);
        return meta && blob ? { meta, blob, canGoBack: state.back.length > 0 } : null;
      }
      return null;
    });
  };

  /** Tries to show the next image without network. */
  const advanceLocally = (sourceKey: SourceKey, useForward: boolean) =>
    db.run([STORE_STATE, STORE_META], 'readwrite', async (tx) => {
      const state = await loadState(tx);
      const metas = await loadMetas(tx);
      if (useForward) {
        while (state.forward.length > 0) {
          const id = state.forward.shift()!;
          if (isUsable(metas.get(id)) && id !== state.currentId) {
            await setCurrent(tx, state, metas, id, 'forward');
            await saveState(tx, state);
            return { id, canGoBack: state.back.length > 0 };
          }
        }
      }
      const next = pickNext(state, metas, sourceKey);
      if (next) {
        await setCurrent(tx, state, metas, next, 'rotate');
        await saveState(tx, state);
        return { id: next, canGoBack: state.back.length > 0 };
      }
      await saveState(tx, state);
      return null;
    });

  const emptyPoolMessage = async (sourceKey: SourceKey): Promise<string> => {
    const metas = await db.run([STORE_META], 'readonly', (tx) => tx.getAll<WallpaperMeta>(STORE_META));
    const pool = metas.filter((meta) => isUsable(meta) && inPool(meta, sourceKey));
    if (pool.length === 0) {
      if (sourceKey === 'local') return '本地图库为空';
      if (sourceKey === 'favorites') return '还没有收藏的壁纸';
      return '没有可用的壁纸';
    }
    return '没有更多壁纸了';
  };

  const next: WallpaperEngine['next'] = async (config) => {
    const sourceKey = sourceKeyOf(config);
    let advanced = await advanceLocally(sourceKey, true);
    if (!advanced) {
      if (config.source === 'local' || config.source === 'favorites') {
        throw new WallpaperError(await emptyPoolMessage(sourceKey));
      }
      const result = await refill(config, { manual: true, target: 1 });
      advanced = await advanceLocally(sourceKey, false);
      if (!advanced) throw new WallpaperError(result.message ?? (await emptyPoolMessage(sourceKey)));
    }
    broadcast();
    void refill(config).catch(() => undefined);
    return loadDisplayed(advanced.id, advanced.canGoBack);
  };

  const previous: WallpaperEngine['previous'] = async () => {
    const selected = await db.run([STORE_STATE, STORE_META], 'readwrite', async (tx) => {
      const state = await loadState(tx);
      const metas = await loadMetas(tx);
      while (state.back.length > 0) {
        const candidate = state.back.shift()!;
        if (isUsable(metas.get(candidate)) && candidate !== state.currentId) {
          await setCurrent(tx, state, metas, candidate, 'back');
          await saveState(tx, state);
          return { id: candidate, canGoBack: state.back.length > 0 };
        }
      }
      await saveState(tx, state);
      return null;
    });
    if (selected) broadcast();
    return selected ? loadDisplayed(selected.id, selected.canGoBack) : null;
  };

  const showFromSource: WallpaperEngine['showFromSource'] = async (config) => {
    const sourceKey = sourceKeyOf(config);
    const pickInPool = () =>
      db.run([STORE_STATE, STORE_META], 'readwrite', async (tx) => {
        const state = await loadState(tx);
        const metas = await loadMetas(tx);
        const current = state.currentId ? metas.get(state.currentId) : undefined;
        if (isUsable(current) && inPool(current, sourceKey)) {
          return { id: state.currentId!, canGoBack: state.back.length > 0 };
        }
        const nextId = pickNext(state, metas, sourceKey);
        if (!nextId) return null;
        await setCurrent(tx, state, metas, nextId, 'rotate');
        await saveState(tx, state);
        return { id: nextId, canGoBack: state.back.length > 0 };
      });

    let selected = await pickInPool();
    if (!selected && isRemoteSource(config.source)) {
      await refill(config, { manual: true, target: 1 });
      selected = await pickInPool();
    }
    if (selected) {
      broadcast();
      void refill(config).catch(() => undefined);
    }
    return selected ? loadDisplayed(selected.id, selected.canGoBack) : null;
  };

  const show: WallpaperEngine['show'] = async (id) => {
    const selected = await db.run([STORE_STATE, STORE_META], 'readwrite', async (tx) => {
      const state = await loadState(tx);
      const metas = await loadMetas(tx);
      if (!isUsable(metas.get(id))) return null;
      if (state.currentId !== id) {
        await setCurrent(tx, state, metas, id, 'rotate');
        await saveState(tx, state);
      }
      return { canGoBack: state.back.length > 0 };
    });
    if (selected) broadcast();
    return selected ? loadDisplayed(id, selected.canGoBack) : null;
  };

  const getState: WallpaperEngine['getState'] = () =>
    db.run([STORE_STATE], 'readonly', (tx) => loadState(tx));

  const getCurrent: WallpaperEngine['getCurrent'] = async () => {
    const state = await getState();
    return loadDisplayed(state.currentId, state.back.length > 0);
  };

  // ----- public: library ---------------------------------------------------

  const setFavorite: WallpaperEngine['setFavorite'] = async (id, favorite) => {
    const meta = await db.run([STORE_META], 'readwrite', async (tx) => {
      const existing = await tx.get<WallpaperMeta>(STORE_META, id);
      if (!existing || existing.banned) return null;
      const updated = { ...existing, favorite };
      await tx.put(STORE_META, updated);
      return updated;
    });
    if (meta) broadcast();
    return meta;
  };

  const ban: WallpaperEngine['ban'] = async (id) => {
    await db.run(ALL_STORES, 'readwrite', async (tx) => {
      const existing = await tx.get<WallpaperMeta>(STORE_META, id);
      const state = await loadState(tx);
      if (existing) {
        if (existing.origin === 'local') {
          await tx.delete(STORE_META, id);
        } else {
          await tx.put(STORE_META, { ...existing, banned: true, favorite: false, hasBlob: false });
        }
      }
      await deleteImageData(tx, id);
      removeEverywhere(state, id);
      if (state.currentId === id) state.currentId = null;
      await saveState(tx, state);
    });
    broadcast();
  };

  const addLocalImages: WallpaperEngine['addLocalImages'] = async (files) => {
    const added: WallpaperMeta[] = [];
    for (const file of files) {
      if (!file.type.startsWith('image/')) throw new WallpaperError('只支持图片文件');
      if (file.size > MAX_LOCAL_BYTES) throw new WallpaperError('图片不能超过 40MB');
      const analysis = await deps.analyze(file);
      const name = (file as Blob & { name?: string }).name;
      const meta: WallpaperMeta = {
        id: `local:${createId()}`,
        origin: 'local',
        sourceKey: 'local',
        title: name ? name.replace(/\.[^.]+$/, '') : '本地图片',
        width: analysis.width,
        height: analysis.height,
        bytes: file.size,
        mimeType: file.type,
        addedAt: now(),
        lastShownAt: 0,
        favorite: false,
        banned: false,
        hasBlob: true,
        avgColor: analysis.avgColor,
        lumaCenter: analysis.lumaCenter,
      };
      // Store a plain Blob (File objects keep a name/lastModified we do not need).
      const blob = new Blob([await file.arrayBuffer()], { type: file.type });
      await db.run([STORE_META, STORE_BLOBS, STORE_THUMBS], 'readwrite', async (tx) => {
        await tx.put(STORE_META, meta);
        await tx.put(STORE_BLOBS, blob, meta.id);
        if (analysis.thumb) await tx.put(STORE_THUMBS, analysis.thumb, meta.id);
      });
      added.push(meta);
    }
    if (added.length > 0) broadcast();
    return added;
  };

  const remove: WallpaperEngine['remove'] = async (id, config) => {
    const result = await db.run(ALL_STORES, 'readwrite', async (tx) => {
      const state = await loadState(tx);
      const metas = await loadMetas(tx);
      await tx.delete(STORE_META, id);
      await deleteImageData(tx, id);
      metas.delete(id);
      removeEverywhere(state, id);
      let replacement: string | null = null;
      if (state.currentId === id) {
        state.currentId = null;
        if (config) {
          replacement = pickNext(state, metas, sourceKeyOf(config)) ?? fallbackAny(metas);
          if (replacement) await setCurrent(tx, state, metas, replacement, 'rotate');
        }
      }
      await saveState(tx, state);
      return { replacement, canGoBack: state.back.length > 0 };
    });
    broadcast();
    return loadDisplayed(result.replacement, result.canGoBack);
  };

  const list: WallpaperEngine['list'] = async (filter = {}) => {
    const metas = await db.run([STORE_META], 'readonly', (tx) => tx.getAll<WallpaperMeta>(STORE_META));
    return filterMetas(metas, filter);
  };

  const getBlob: WallpaperEngine['getBlob'] = (id) =>
    db.run([STORE_BLOBS], 'readonly', async (tx) => (await tx.get<Blob>(STORE_BLOBS, id)) ?? null);

  const getThumb: WallpaperEngine['getThumb'] = (id) =>
    db.run([STORE_THUMBS], 'readonly', async (tx) => (await tx.get<Blob>(STORE_THUMBS, id)) ?? null);

  const getThumbs: WallpaperEngine['getThumbs'] = async (ids) => {
    const uniqueIds = [...new Set(ids)];
    const result = new Map<string, Blob | null>();
    if (uniqueIds.length === 0) return result;

    return db.run([STORE_THUMBS, STORE_BLOBS], 'readonly', async (tx) => {
      const thumbs = await Promise.all(uniqueIds.map((id) => tx.get<Blob>(STORE_THUMBS, id)));
      const missingIds: string[] = [];
      uniqueIds.forEach((id, index) => {
        const thumb = thumbs[index];
        if (thumb) result.set(id, thumb);
        else missingIds.push(id);
      });
      if (missingIds.length > 0) {
        const blobs = await Promise.all(missingIds.map((id) => tx.get<Blob>(STORE_BLOBS, id)));
        missingIds.forEach((id, index) => {
          result.set(id, blobs[index] ?? null);
        });
      }
      return result;
    });
  };

  const clearCache: WallpaperEngine['clearCache'] = async () => {
    const removed = await db.run(ALL_STORES, 'readwrite', async (tx) => {
      const state = await loadState(tx);
      const metas = await loadMetas(tx);
      let count = 0;
      for (const meta of metas.values()) {
        if (meta.origin === 'local' || meta.favorite || meta.banned || meta.id === state.currentId) continue;
        await tx.delete(STORE_META, meta.id);
        await deleteImageData(tx, meta.id);
        removeEverywhere(state, meta.id);
        if (meta.hasBlob) count += 1;
      }
      state.failures = {};
      await saveState(tx, state);
      return count;
    });
    broadcast();
    return removed;
  };

  const stats: WallpaperEngine['stats'] = () =>
    db.run([STORE_META, STORE_STATE], 'readonly', async (tx) => {
      const [metas, state] = await Promise.all([
        tx.getAll<WallpaperMeta>(STORE_META),
        loadState(tx),
      ]);
      return computeStats(metas, state);
    });

  const getLibrarySnapshot: WallpaperEngine['getLibrarySnapshot'] = () =>
    db.run([STORE_META, STORE_STATE], 'readonly', async (tx) => {
      const [metas, state] = await Promise.all([
        tx.getAll<WallpaperMeta>(STORE_META),
        loadState(tx),
      ]);
      return {
        locals: filterMetas(metas, { origin: 'local' }),
        favorites: filterMetas(metas, { favorite: true }),
        recent: filterMetas(metas, { recent: true, limit: 20 }),
        stats: computeStats(metas, state),
      };
    });

  // ----- backup ------------------------------------------------------------

  const exportForBackup: WallpaperEngine['exportForBackup'] = async () => {
    const { metas, blobs } = await db.run([STORE_META, STORE_BLOBS], 'readonly', async (tx) => {
      const all = await tx.getAll<WallpaperMeta>(STORE_META);
      const localMetas = all.filter((meta) => meta.origin === 'local' && meta.hasBlob);
      const localBlobs: (Blob | undefined)[] = [];
      for (const meta of localMetas) localBlobs.push(await tx.get<Blob>(STORE_BLOBS, meta.id));
      return { metas: all, blobs: localBlobs.map((blob, index) => ({ meta: localMetas[index], blob })) };
    });

    const local: WallpaperBackup['local'] = [];
    for (const { meta, blob } of blobs) {
      if (blob) local.push({ meta, dataUrl: await blobToDataUrl(blob) });
    }
    const favorites = metas.filter((meta) => meta.favorite && meta.origin !== 'local');
    return { local, favorites };
  };

  const importFromBackup: WallpaperEngine['importFromBackup'] = async (backup, opts = {}) => {
    const stagedLocal: { meta: WallpaperMeta; blob: Blob; thumb: Blob | null }[] = [];
    for (const entry of backup.local ?? []) {
      if (!isRecord(entry)) throw new WallpaperError('备份文件中的壁纸元数据无效');
      const baseMeta = sanitizeBackupWallpaperMeta(entry.meta, {
        origin: 'local',
        sourceKey: 'local',
        hasBlob: true,
        banned: false,
      });
      const blob = dataUrlToBlob(entry.dataUrl);
      if (blob.size > MAX_LOCAL_BYTES) {
        throw new WallpaperError('图片不能超过 40MB');
      }
      let analysis: ImageAnalysis;
      try {
        analysis = await deps.analyze(blob);
      } catch (error) {
        if (error instanceof WallpaperError) throw error;
        throw new WallpaperError('图片数据无法解码，请检查备份文件');
      }
      const meta = sanitizeBackupWallpaperMeta(baseMeta, {
        origin: 'local',
        sourceKey: 'local',
        hasBlob: true,
        banned: false,
        bytes: blob.size,
        mimeType: blob.type,
        width: analysis.width ?? baseMeta.width,
        height: analysis.height ?? baseMeta.height,
        avgColor: analysis.avgColor,
        lumaCenter: analysis.lumaCenter,
      });
      stagedLocal.push({ meta, blob, thumb: analysis.thumb ?? null });
    }
    const stagedFavorites: WallpaperMeta[] = [];
    for (const favorite of backup.favorites ?? []) {
      stagedFavorites.push(
        sanitizeBackupWallpaperMeta(favorite, {
          favorite: true,
          banned: false,
          hasBlob: false,
        }),
      );
    }

    await db.run(ALL_STORES, 'readwrite', async (tx) => {
      if (opts.replace) {
        const metas = await loadMetas(tx);
        for (const meta of metas.values()) {
          if (meta.origin === 'local') {
            await tx.delete(STORE_META, meta.id);
            await deleteImageData(tx, meta.id);
          } else if (meta.favorite) {
            await tx.put(STORE_META, { ...meta, favorite: false });
          }
        }
        const state = await loadState(tx);
        await saveState(tx, { ...createEmptyState(), failures: state.failures });
      }

      for (const { meta, blob, thumb } of stagedLocal) {
        await tx.put(STORE_META, meta);
        await tx.put(STORE_BLOBS, blob, meta.id);
        if (thumb) await tx.put(STORE_THUMBS, thumb, meta.id);
      }

      for (const favorite of stagedFavorites) {
        const existing = await tx.get<WallpaperMeta>(STORE_META, favorite.id);
        if (existing) {
          await tx.put(STORE_META, { ...existing, favorite: true, banned: false });
        } else {
          await tx.put(STORE_META, favorite);
        }
      }
    });
    broadcast();
  };

  const migrateLegacyLocalWallpaper: WallpaperEngine['migrateLegacyLocalWallpaper'] = async (blob) => {
    if (!blob.type.startsWith('image/')) return null;
    const [meta] = await addLocalImages([blob]);
    return meta ?? null;
  };

  return {
    resolveOnLoad,
    next,
    previous,
    showFromSource,
    show,
    getCurrent,
    getState,
    setFavorite,
    ban,
    addLocalImages,
    remove,
    list,
    getBlob,
    getThumb,
    getThumbs,
    refill,
    clearCache,
    stats,
    getLibrarySnapshot,
    exportForBackup,
    importFromBackup,
    migrateLegacyLocalWallpaper,
  };
};

/** Default lock implementation using the Web Locks API (pages and service worker share it per origin). */
export const webLocks: EngineDeps['withLock'] = async (name, ifAvailable, fn, signal) => {
  if (typeof navigator === 'undefined' || !navigator.locks) return fn();
  if (ifAvailable) {
    return navigator.locks.request(name, { ifAvailable: true }, async (lock) => {
      if (!lock) return LOCK_BUSY;
      return fn();
    });
  }
  if (signal?.aborted) return LOCK_BUSY;
  let acquired = false;
  try {
    return await navigator.locks.request(name, signal ? { signal } : {}, async (lock) => {
      if (!lock) return LOCK_BUSY;
      acquired = true;
      return fn();
    });
  } catch (error) {
    if (!acquired && (signal?.aborted || (error instanceof DOMException && error.name === 'AbortError'))) {
      return LOCK_BUSY;
    }
    throw error;
  }
};
