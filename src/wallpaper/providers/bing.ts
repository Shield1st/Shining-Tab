/**
 * Bing daily wallpaper provider (docs/redesign/DESIGN.md §4, §8.3, §13.5).
 *
 * Requests the two HPImageArchive windows (`idx=0` and `idx=7`, 8 each) so the library covers
 * roughly 15 days. `query` is the market: `zh-CN` (default) reads cn.bing.com, every other
 * market reads www.bing.com. One failing window is tolerated; both failing is an error.
 */
import type { ProviderContext, RemoteCandidate, WallpaperProvider } from '../types';
import {
  fetchWithTimeout,
  FetchTimeoutError,
  PROVIDER_FETCH_TIMEOUT_MS,
  type FetchLike,
} from './fetchWithTimeout';
import { isRecord } from '../../utils/record';

const BING_CN_ORIGIN = 'https://cn.bing.com';
const BING_WWW_ORIGIN = 'https://www.bing.com';
const DEFAULT_MARKET = 'zh-CN';
const WINDOW_STARTS = [0, 7] as const;
const WINDOW_SIZE = 8;

export interface BingProviderOptions {
  fetch?: FetchLike;
  timeoutMs?: number;
}

interface BingImage {
  startdate?: unknown;
  urlbase?: unknown;
  title?: unknown;
  copyright?: unknown;
  copyrightlink?: unknown;
}

interface BingArchiveResponse {
  images?: unknown;
}

/** Distinguishes timeout, fetch-level failure (network/offline), and bad HTTP/JSON responses. */
class BingRequestError extends Error {
  readonly kind: 'timeout' | 'network' | 'api';

  constructor(message: string, kind: 'timeout' | 'network' | 'api') {
    super(message);
    this.name = 'BingRequestError';
    this.kind = kind;
  }
}

/** Bing `title` is often empty; fall back to the part of `copyright` before "(" or "，". */
const resolveTitle = (image: BingImage): string | undefined => {
  if (typeof image.title === 'string' && image.title.trim()) return image.title.trim();
  if (typeof image.copyright !== 'string') return undefined;
  const separator = image.copyright.search(/[（(，,]/);
  const head = (separator === -1 ? image.copyright : image.copyright.slice(0, separator)).trim();
  return head || undefined;
};

export function createBingProvider(options: BingProviderOptions = {}): WallpaperProvider {
  const fetchImpl = options.fetch ?? ((input, init) => fetch(input, init));
  const timeoutMs = options.timeoutMs ?? PROVIDER_FETCH_TIMEOUT_MS;

  const fetchWindow = async (
    origin: string,
    market: string,
    idx: number,
    signal?: AbortSignal,
  ): Promise<BingImage[]> => {
    const url = `${origin}/HPImageArchive.aspx?format=js&idx=${idx}&n=${WINDOW_SIZE}&mkt=${encodeURIComponent(market)}`;
    let response: Response;
    try {
      response = await fetchWithTimeout(fetchImpl, url, { signal }, timeoutMs);
    } catch (error) {
      if (error instanceof FetchTimeoutError) throw new BingRequestError(error.message, 'timeout');
      throw new BingRequestError('网络不可用', 'network');
    }
    if (!response.ok) throw new BingRequestError('Bing 接口不可用', 'api');
    let payload: BingArchiveResponse;
    try {
      payload = (await response.json()) as BingArchiveResponse;
    } catch {
      throw new BingRequestError('Bing 接口不可用', 'api');
    }
    if (!Array.isArray(payload.images)) throw new BingRequestError('Bing 接口不可用', 'api');
    return payload.images.filter(isRecord) as BingImage[];
  };

  return {
    async listCandidates(ctx: ProviderContext): Promise<RemoteCandidate[]> {
      if (ctx.limit <= 0) return [];

      const market = ctx.query.trim() || DEFAULT_MARKET;
      const china = market.toLowerCase() === 'zh-cn';
      const origin = china ? BING_CN_ORIGIN : BING_WWW_ORIGIN;

      const settled = await Promise.allSettled(
        WINDOW_STARTS.map((idx) => fetchWindow(origin, market, idx, ctx.signal)),
      );
      const images: BingImage[] = [];
      const failures: BingRequestError[] = [];
      let succeeded = false;
      for (const result of settled) {
        if (result.status === 'fulfilled') {
          succeeded = true;
          images.push(...result.value);
        } else {
          failures.push(
            result.reason instanceof BingRequestError
              ? result.reason
              : new BingRequestError('Bing 接口不可用', 'api'),
          );
        }
      }
      if (!succeeded) {
        const message =
          failures.length > 0 && failures.every((failure) => failure.kind === 'timeout')
            ? '请求超时'
            : failures.length > 0 && failures.every((failure) => failure.kind !== 'api')
              ? '网络不可用'
              : 'Bing 接口不可用';
        throw new Error(message);
      }

      const seen = new Set<string>();
      const candidates: RemoteCandidate[] = [];
      for (const image of images) {
        const startdate = typeof image.startdate === 'string' ? image.startdate : '';
        const urlbase = typeof image.urlbase === 'string' ? image.urlbase : '';
        if (!startdate || !urlbase) continue;
        // zh-CN keeps the marketplace-less id so libraries from earlier versions still match.
        const id = china ? `bing:${startdate}` : `bing:${market}:${startdate}`;
        if (seen.has(id) || ctx.excludeIds.has(id)) continue;
        seen.add(id);
        candidates.push({
          id,
          source: 'bing',
          sourceKey: ctx.sourceKey,
          downloadUrl: `${origin}${urlbase}_UHD.jpg`,
          title: resolveTitle(image),
          copyright: typeof image.copyright === 'string' ? image.copyright : undefined,
          pageUrl: typeof image.copyrightlink === 'string' ? image.copyrightlink : undefined,
          width: 3840,
          height: 2160,
          publishedAt: startdate,
        });
      }

      candidates.sort((a, b) => (b.publishedAt ?? '').localeCompare(a.publishedAt ?? ''));
      return candidates.slice(0, ctx.limit);
    },
  };
}

export const bingProvider: WallpaperProvider = createBingProvider();
