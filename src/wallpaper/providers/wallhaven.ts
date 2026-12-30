/**
 * Wallhaven 4K provider (docs/redesign/DESIGN.md §4, §8.3, §12.1).
 *
 * `query` is `<keyword>|<range>`; results come from the toplist for that range. Pages are read
 * sequentially through the persisted cursor (`wp_cursor:<sourceKey>`): 1, 2, … up to
 * `meta.last_page`, then back to 1. One page per call, topped up with at most one extra page when
 * the first cannot fill `limit`. Results are never shuffled — toplist order is the point.
 */
import { providerState, type ProviderStateStore } from '../providerState';
import type { ProviderContext, RemoteCandidate, WallpaperProvider } from '../types';
import { createCandidateCache } from './candidateCache';
import {
  FetchAbortError,
  parseRetryAfterMs,
  readBoundedJson,
} from '../../utils/fetchResilience';
import {
  fetchWithTimeout,
  FetchTimeoutError,
  PROVIDER_FETCH_TIMEOUT_MS,
  type FetchLike,
} from './fetchWithTimeout';
import { isRecord } from '../../utils/record';

export const WALLHAVEN_API = 'https://wallhaven.cc/api/v1/search';
export const WALLHAVEN_MAX_BYTES = 12 * 1024 * 1024;
export const WALLHAVEN_MAX_JSON_BYTES = 2 * 1024 * 1024;
export const WALLHAVEN_RATE_MESSAGE = 'Wallhaven 请求过于频繁';
export const WALLHAVEN_RANGES = ['1w', '1M', '1y'] as const;
export type WallhavenRange = (typeof WALLHAVEN_RANGES)[number];

const DEFAULT_RANGE: WallhavenRange = '1M';
const CURSOR_PREFIX = 'wp_cursor:';
const CANDIDATES_PREFIX = 'wallhaven_candidates:';
const RATE_KEY = 'wallhaven_rate';

interface WallhavenRate {
  cooldownUntil?: number;
}

interface WallhavenItem {
  id?: unknown;
  url?: unknown;
  path?: unknown;
  dimension_x?: unknown;
  dimension_y?: unknown;
  file_size?: unknown;
}

interface WallhavenResponse {
  data?: unknown;
  meta?: { last_page?: unknown };
}

interface Cursor {
  nextPage: number;
  totalPages: number;
}

export interface WallhavenProviderOptions {
  fetch?: FetchLike;
  state?: ProviderStateStore;
  now?: () => number;
  timeoutMs?: number;
}

const parseQuery = (raw: string): { keyword: string; range: WallhavenRange } => {
  const [head = '', tail = ''] = raw.split('|');
  return {
    keyword: head.trim() || 'landscape',
    range: WALLHAVEN_RANGES.find((value) => value === tail.trim()) ?? DEFAULT_RANGE,
  };
};

export function createWallhavenProvider(options: WallhavenProviderOptions = {}): WallpaperProvider {
  const fetchImpl = options.fetch ?? ((input, init) => fetch(input, init));
  const state = options.state ?? providerState;
  const now = options.now ?? Date.now;
  const timeoutMs = options.timeoutMs ?? PROVIDER_FETCH_TIMEOUT_MS;
  const cache = createCandidateCache({ state, now, prefix: CANDIDATES_PREFIX });

  const readCursor = async (sourceKey: string): Promise<Cursor> => {
    const stored = await state.get<Cursor>(`${CURSOR_PREFIX}${sourceKey}`);
    const totalPages =
      typeof stored?.totalPages === 'number' && stored.totalPages > 0
        ? Math.floor(stored.totalPages)
        : 1;
    const nextPage =
      typeof stored?.nextPage === 'number' && stored.nextPage >= 1 && stored.nextPage <= totalPages
        ? Math.floor(stored.nextPage)
        : 1;
    return { nextPage, totalPages };
  };

  const writeCursor = async (sourceKey: string, page: number, totalPages: number) => {
    await state.set<Cursor>(`${CURSOR_PREFIX}${sourceKey}`, {
      nextPage: page >= totalPages ? 1 : page + 1,
      totalPages,
    });
  };

  const requestPage = async (
    keyword: string,
    range: WallhavenRange,
    page: number,
    signal?: AbortSignal,
  ): Promise<{ items: WallhavenItem[]; lastPage: number }> => {
    const stamp = now();
    const rate = await state.get<WallhavenRate>(RATE_KEY);
    if (typeof rate?.cooldownUntil === 'number' && stamp < rate.cooldownUntil) {
      throw new Error(WALLHAVEN_RATE_MESSAGE);
    }

    const params = new URLSearchParams({
      q: keyword,
      categories: '100',
      purity: '100',
      atleast: '3840x2160',
      ratios: '16x9',
      sorting: 'toplist',
      topRange: range,
      page: String(page),
    });
    let response: Response;
    try {
      response = await fetchWithTimeout(
        fetchImpl,
        `${WALLHAVEN_API}?${params.toString()}`,
        { signal },
        timeoutMs,
      );
    } catch (error) {
      if (error instanceof FetchTimeoutError) throw new Error(error.message);
      if (error instanceof FetchAbortError) throw error;
      throw new Error('网络不可用');
    }
    if (response.status === 429) {
      const completedAt = now();
      const cooldownMs = parseRetryAfterMs(response.headers.get('Retry-After'), { now: completedAt });
      await state.set<WallhavenRate>(RATE_KEY, { cooldownUntil: completedAt + cooldownMs });
      throw new Error(WALLHAVEN_RATE_MESSAGE);
    }
    if (!response.ok) throw new Error(`Wallhaven 返回 ${response.status}`);
    let parsed: unknown;
    try {
      parsed = await readBoundedJson(response, WALLHAVEN_MAX_JSON_BYTES);
    } catch {
      throw new Error('Wallhaven 接口不可用');
    }
    if (!isRecord(parsed)) throw new Error('Wallhaven 接口不可用');
    const payload = parsed as WallhavenResponse;
    const items = Array.isArray(payload.data) ? (payload.data.filter(isRecord) as WallhavenItem[]) : [];
    const rawLastPage = isRecord(payload.meta) ? payload.meta.last_page : undefined;
    const lastPage =
      typeof rawLastPage === 'number' && Number.isFinite(rawLastPage)
        ? Math.max(1, Math.floor(rawLastPage))
        : 1;
    return { items, lastPage };
  };

  const toCandidate = (item: WallhavenItem, ctx: ProviderContext): RemoteCandidate | null => {
    const id = typeof item.id === 'string' ? item.id : '';
    const downloadUrl = typeof item.path === 'string' ? item.path : '';
    if (!id || !downloadUrl) return null;
    const bytes = typeof item.file_size === 'number' ? item.file_size : undefined;
    if (bytes !== undefined && bytes > WALLHAVEN_MAX_BYTES) return null;
    const candidate: RemoteCandidate = {
      id: `wh:${id}`,
      source: 'wallhaven',
      sourceKey: ctx.sourceKey,
      downloadUrl,
      pageUrl: typeof item.url === 'string' ? item.url : undefined,
      width: typeof item.dimension_x === 'number' ? item.dimension_x : undefined,
      height: typeof item.dimension_y === 'number' ? item.dimension_y : undefined,
      bytes,
    };
    return candidate;
  };

  /** Maps a whole page; excludeIds is applied when the cache is read, never when it is filled. */
  const collect = (items: WallhavenItem[], ctx: ProviderContext, seen: Set<string>): RemoteCandidate[] => {
    const result: RemoteCandidate[] = [];
    for (const item of items) {
      const candidate = toCandidate(item, ctx);
      if (!candidate || seen.has(candidate.id)) continue;
      seen.add(candidate.id);
      result.push(candidate);
    }
    return result;
  };

  return {
    async listCandidates(ctx: ProviderContext): Promise<RemoteCandidate[]> {
      if (ctx.limit <= 0) return [];
      const { keyword, range } = parseQuery(ctx.query);
      const seen = new Set<string>();
      const usable = (pool: RemoteCandidate[]) =>
        pool.filter((candidate) => !ctx.excludeIds.has(candidate.id));

      let pool = await cache.read(ctx.sourceKey);

      /** Requests the cursor page, stores the whole page and returns the reported last page. */
      const requestMore = async (): Promise<number> => {
        const cursor = await readCursor(ctx.sourceKey);
        const page = cursor.nextPage;
        const result = await requestPage(keyword, range, page, ctx.signal);
        await writeCursor(ctx.sourceKey, page, result.lastPage);
        pool = await cache.append(ctx.sourceKey, collect(result.items, ctx, seen), ctx.excludeIds);
        return result.lastPage;
      };

      if (usable(pool).length < ctx.limit) {
        const lastPage = await requestMore();
        if (usable(pool).length < ctx.limit && lastPage > 1) {
          try {
            await requestMore();
          } catch (error) {
            if (error instanceof FetchAbortError || usable(pool).length === 0) {
              throw error;
            }
          }
        }
      }

      return usable(pool).slice(0, ctx.limit);
    },
  };
}

export const wallhavenProvider: WallpaperProvider = createWallhavenProvider();
