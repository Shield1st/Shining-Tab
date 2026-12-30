/**
 * Unsplash provider (docs/redesign/DESIGN.md §11, §12.1).
 *
 * One list request buys `per_page=30` candidates. Candidates are cached per sourceKey for 24 h
 * and served before any request; pagination is a persisted cursor (`wp_cursor:<sourceKey>`);
 * a persisted ledger (`unsplash_rate`) keeps us inside the demo quota (self-limited to 30
 * requests per hour, paused while `X-Ratelimit-Remaining` is below 10).
 *
 * Automated tests must inject `fetch` and `state`; nothing here may reach api.unsplash.com.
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

export const UNSPLASH_API = 'https://api.unsplash.com';
export const UNSPLASH_PER_PAGE = 30;
export const UNSPLASH_RATE_WINDOW_MS = 60 * 60 * 1000;
export const UNSPLASH_RATE_LIMIT = 30;
export const UNSPLASH_MIN_REMAINING = 10;
export const UNSPLASH_MIN_WIDTH = 3000;
export const UNSPLASH_MIN_RATIO = 1.3;
export const UNSPLASH_MIN_LIKES = 20;
export const UNSPLASH_MAX_JSON_BYTES = 2 * 1024 * 1024;

export const UNSPLASH_RATE_MESSAGE = 'Unsplash 请求接近每小时上限，稍后自动重试';
export const UNSPLASH_MISSING_KEY_MESSAGE = '未填写 Unsplash Access Key';
export const UNSPLASH_INVALID_KEY_MESSAGE = 'Unsplash Access Key 无效';
export const UNSPLASH_FORBIDDEN_MESSAGE = 'Unsplash 请求被拒绝（可能已达上限）';

const CANDIDATES_PREFIX = 'unsplash_candidates:';
const CURSOR_PREFIX = 'wp_cursor:';
const RATE_KEY = 'unsplash_rate';
const DOWNLOAD_PARAMS = 'w=3840&q=85&fm=jpg&fit=max';

export interface UnsplashProviderOptions {
  fetch?: FetchLike;
  state?: ProviderStateStore;
  now?: () => number;
  timeoutMs?: number;
}

export interface UnsplashProvider extends WallpaperProvider {
  /** Reports a user-initiated download (Unsplash API requirement). Failures stay silent. */
  reportDownload(downloadLocation: string, apiKey: string, signal?: AbortSignal): Promise<void>;
}

interface UnsplashRate {
  requests: number[];
  lastRemaining?: number;
  lastRemainingAt?: number;
  cooldownUntil?: number;
}

interface Cursor {
  nextPage: number;
  totalPages: number;
}

type Query =
  | { kind: 'topic'; slug: string; order: 'popular' | 'latest' }
  | { kind: 'search'; keyword: string };

const parseQuery = (raw: string): Query => {
  const value = raw.trim();
  if (value.startsWith('search:')) {
    return { kind: 'search', keyword: value.slice('search:'.length).trim() || 'wallpapers' };
  }
  const [head = '', tail = ''] = value.replace(/^topic:/, '').split('|');
  return {
    kind: 'topic',
    slug: head.trim() || 'wallpapers',
    order: tail.trim() === 'latest' ? 'latest' : 'popular',
  };
};

const capitalize = (value: unknown): string | undefined => {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed ? trimmed.charAt(0).toUpperCase() + trimmed.slice(1) : undefined;
};

const photoToCandidate = (photo: Record<string, unknown>, sourceKey: string): RemoteCandidate | null => {
  const id = typeof photo.id === 'string' ? photo.id.trim() : '';
  const urls = isRecord(photo.urls) ? photo.urls : {};
  const rawUrl = typeof urls.raw === 'string' ? urls.raw : '';
  const width = typeof photo.width === 'number' ? photo.width : 0;
  const height = typeof photo.height === 'number' ? photo.height : 0;
  if (!id || !rawUrl) return null;
  if (width < UNSPLASH_MIN_WIDTH || height <= 0) return null;
  if (width / height < UNSPLASH_MIN_RATIO) return null;

  const user = isRecord(photo.user) ? photo.user : {};
  const links = isRecord(photo.links) ? photo.links : {};
  return {
    id: `us:${id}`,
    source: 'unsplash',
    sourceKey,
    downloadUrl: rawUrl.includes('?')
      ? `${rawUrl}&${DOWNLOAD_PARAMS}`
      : `${rawUrl}?${DOWNLOAD_PARAMS}`,
    title: capitalize(photo.alt_description) ?? capitalize(photo.description),
    author: typeof user.name === 'string' && user.name.trim() ? user.name.trim() : undefined,
    pageUrl: typeof links.html === 'string' ? links.html : undefined,
    downloadLocation: typeof links.download_location === 'string' ? links.download_location : undefined,
    width,
    height,
  };
};

const lastPageFromLink = (header: string | null): number | undefined => {
  if (!header) return undefined;
  const match = /<([^>]+)>\s*;\s*rel="?last"?/.exec(header);
  if (!match) return undefined;
  try {
    const page = Number(new URL(match[1]).searchParams.get('page'));
    return Number.isFinite(page) && page > 0 ? Math.floor(page) : undefined;
  } catch {
    return undefined;
  }
};

/**
 * `Link: rel="last"` wins, then `X-Total` / per_page. The search endpoint sends `total_pages`
 * in the body; when nothing is available, a short page marks the end and a full page means
 * "assume another one exists".
 */
const resolveTotalPages = (
  response: Response,
  payload: Record<string, unknown> | null,
  received: number,
  page: number,
): number => {
  const linked = lastPageFromLink(response.headers.get('Link'));
  if (linked !== undefined) return linked;

  const headerTotal = response.headers.get('X-Total');
  if (headerTotal !== null) {
    const total = Number(headerTotal);
    if (Number.isFinite(total) && total > 0) return Math.ceil(total / UNSPLASH_PER_PAGE);
  }

  const bodyPages = payload && typeof payload.total_pages === 'number' ? payload.total_pages : undefined;
  if (bodyPages !== undefined && Number.isFinite(bodyPages) && bodyPages > 0) {
    return Math.floor(bodyPages);
  }

  return received >= UNSPLASH_PER_PAGE ? page + 1 : Math.max(1, page);
};

const normalizeRate = (stored: UnsplashRate | undefined, now: number): UnsplashRate => ({
  requests: Array.isArray(stored?.requests)
    ? stored.requests.filter((stamp) => typeof stamp === 'number' && now - stamp < UNSPLASH_RATE_WINDOW_MS)
    : [],
  lastRemaining: typeof stored?.lastRemaining === 'number' ? stored.lastRemaining : undefined,
  lastRemainingAt: typeof stored?.lastRemainingAt === 'number' ? stored.lastRemainingAt : undefined,
  cooldownUntil:
    typeof stored?.cooldownUntil === 'number' && stored.cooldownUntil > now
      ? stored.cooldownUntil
      : undefined,
});

export function createUnsplashProvider(options: UnsplashProviderOptions = {}): UnsplashProvider {
  const fetchImpl = options.fetch ?? ((input, init) => fetch(input, init));
  const state = options.state ?? providerState;
  const now = options.now ?? Date.now;
  const timeoutMs = options.timeoutMs ?? PROVIDER_FETCH_TIMEOUT_MS;
  const cache = createCandidateCache({ state, now, prefix: CANDIDATES_PREFIX });

  /** Self-throttles, counts responses after HTTP receipt, persists 429 cooldowns, and maps HTTP statuses. */
  const request = async (url: string, apiKey: string, signal?: AbortSignal): Promise<Response> => {
    const stamp = now();
    const rate = normalizeRate(await state.get<UnsplashRate>(RATE_KEY), stamp);
    if (
      rate.requests.length >= UNSPLASH_RATE_LIMIT ||
      (rate.cooldownUntil !== undefined && stamp < rate.cooldownUntil) ||
      (rate.lastRemaining !== undefined &&
        rate.lastRemaining < UNSPLASH_MIN_REMAINING &&
        rate.lastRemainingAt !== undefined &&
        stamp - rate.lastRemainingAt < UNSPLASH_RATE_WINDOW_MS)
    ) {
      throw new Error(UNSPLASH_RATE_MESSAGE);
    }

    let response: Response;
    try {
      response = await fetchWithTimeout(
        fetchImpl,
        url,
        {
          signal,
          headers: { Authorization: `Client-ID ${apiKey}`, 'Accept-Version': 'v1' },
        },
        timeoutMs,
      );
    } catch (error) {
      if (error instanceof FetchTimeoutError) throw new Error(error.message);
      if (error instanceof FetchAbortError) throw error;
      throw new Error('网络不可用');
    }

    const completedAt = now();
    rate.requests.push(completedAt);

    const remaining = response.headers.get('X-Ratelimit-Remaining');
    if (remaining !== null && remaining.trim() !== '' && Number.isFinite(Number(remaining))) {
      rate.lastRemaining = Number(remaining);
      rate.lastRemainingAt = completedAt;
    }

    if (response.status === 429) {
      const cooldownMs = parseRetryAfterMs(response.headers.get('Retry-After'), { now: completedAt });
      rate.cooldownUntil = completedAt + cooldownMs;
      await state.set<UnsplashRate>(RATE_KEY, rate);
      throw new Error(UNSPLASH_RATE_MESSAGE);
    }

    await state.set<UnsplashRate>(RATE_KEY, rate);

    if (response.status === 401) throw new Error(UNSPLASH_INVALID_KEY_MESSAGE);
    if (response.status === 403) throw new Error(UNSPLASH_FORBIDDEN_MESSAGE);
    if (!response.ok) throw new Error(`Unsplash 返回 ${response.status}`);
    return response;
  };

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

  const fetchPage = async (
    query: Query,
    ctx: ProviderContext,
    apiKey: string,
  ): Promise<RemoteCandidate[]> => {
    const page = (await readCursor(ctx.sourceKey)).nextPage;
    const url =
      query.kind === 'topic'
        ? `${UNSPLASH_API}/topics/${encodeURIComponent(query.slug)}/photos?order_by=${query.order}` +
          `&orientation=landscape&content_filter=high&per_page=${UNSPLASH_PER_PAGE}&page=${page}`
        : `${UNSPLASH_API}/search/photos?query=${encodeURIComponent(query.keyword)}` +
          `&orientation=landscape&content_filter=high&order_by=relevant&per_page=${UNSPLASH_PER_PAGE}&page=${page}`;

    const response = await request(url, apiKey, ctx.signal);
    let parsed: unknown;
    try {
      parsed = await readBoundedJson(response, UNSPLASH_MAX_JSON_BYTES);
    } catch {
      throw new Error('Unsplash 接口不可用');
    }

    const raw = (
      query.kind === 'search'
        ? isRecord(parsed) && Array.isArray(parsed.results)
          ? parsed.results
          : []
        : Array.isArray(parsed)
          ? parsed
          : []
    ).filter(isRecord);

    if (query.kind === 'search') {
      raw.sort((a, b) => {
        const left = typeof a.likes === 'number' ? a.likes : 0;
        const right = typeof b.likes === 'number' ? b.likes : 0;
        return right - left;
      });
    }

    const candidates = raw
      .filter((photo) => query.kind !== 'search' || (typeof photo.likes === 'number' ? photo.likes : 0) >= UNSPLASH_MIN_LIKES)
      .map((photo) => photoToCandidate(photo, ctx.sourceKey))
      .filter((candidate): candidate is RemoteCandidate => candidate !== null);

    const totalPages = resolveTotalPages(response, isRecord(parsed) ? parsed : null, raw.length, page);
    await state.set<Cursor>(`${CURSOR_PREFIX}${ctx.sourceKey}`, {
      nextPage: page >= totalPages ? 1 : page + 1,
      totalPages,
    });
    return candidates;
  };

  return {
    async listCandidates(ctx: ProviderContext): Promise<RemoteCandidate[]> {
      if (ctx.limit <= 0) return [];
      const apiKey = ctx.apiKey?.trim() ?? '';
      if (!apiKey) throw new Error(UNSPLASH_MISSING_KEY_MESSAGE);

      const cached = await cache.read(ctx.sourceKey);
      let pool = cached;

      if (cached.filter((candidate) => !ctx.excludeIds.has(candidate.id)).length < ctx.limit) {
        const fresh = await fetchPage(parseQuery(ctx.query), ctx, apiKey);
        if (fresh.length > 0) pool = await cache.append(ctx.sourceKey, fresh, ctx.excludeIds);
      }

      return pool.filter((candidate) => !ctx.excludeIds.has(candidate.id)).slice(0, ctx.limit);
    },

    async reportDownload(downloadLocation: string, apiKey: string, signal?: AbortSignal): Promise<void> {
      const key = apiKey?.trim() ?? '';
      if (!downloadLocation || !key) return;
      try {
        await request(downloadLocation, key, signal);
      } catch {
        // The user already has the image; download statistics are best effort.
      }
    },
  };
}

export const unsplashProvider: UnsplashProvider = createUnsplashProvider();

export const reportUnsplashDownload = (downloadLocation: string, apiKey: string): Promise<void> =>
  unsplashProvider.reportDownload(downloadLocation, apiKey);
