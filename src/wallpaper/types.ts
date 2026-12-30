/**
 * Wallpaper engine types. CORE MODULE (see docs/redesign/DESIGN.md §9) — do not modify without review.
 */

export type ImageSourceId = 'bing' | 'unsplash' | 'wallhaven' | 'favorites' | 'local';
export type WallpaperSourceId = ImageSourceId | 'color';
export type RotationMode = 'tab' | 'session' | 'hourly' | 'daily' | 'manual';
export type RemoteSourceId = 'bing' | 'unsplash' | 'wallhaven';
export const REMOTE_SOURCES: RemoteSourceId[] = ['bing', 'unsplash', 'wallhaven'];
export const isRemoteSource = (source: string): source is RemoteSourceId =>
  (REMOTE_SOURCES as string[]).includes(source);

/** '<remote source>:<query>' (e.g. 'bing:zh-CN', 'unsplash:topic:wallpapers|popular', 'wallhaven:landscape|1M') | 'favorites' | 'local' */
export type SourceKey = string;

export interface WallpaperMeta {
  /** 'bing:<YYYYMMDD>' (zh-CN) | 'bing:<market>:<YYYYMMDD>' | 'us:<id>' | 'wh:<id>' | 'local:<uuid>' */
  id: string;
  /** Where the image came from (favorites are not a origin; they are a flag). */
  origin: RemoteSourceId | 'local';
  /** Pool this image belongs to, e.g. 'wallhaven:landscape'. Local images use 'local'. */
  sourceKey: SourceKey;
  title?: string;
  author?: string;
  copyright?: string;
  pageUrl?: string;
  downloadUrl?: string;
  /** Unsplash: API endpoint to report a user-initiated download. */
  downloadLocation?: string;
  width?: number;
  height?: number;
  bytes?: number;
  mimeType?: string;
  publishedAt?: string;
  addedAt: number;
  /** 0 = never shown */
  lastShownAt: number;
  favorite: boolean;
  banned: boolean;
  /** true when the image blob is stored locally */
  hasBlob: boolean;
  avgColor?: string;
  lumaCenter?: number;
}

export interface RemoteCandidate {
  id: string;
  source: RemoteSourceId;
  sourceKey: SourceKey;
  downloadUrl: string;
  title?: string;
  author?: string;
  copyright?: string;
  pageUrl?: string;
  downloadLocation?: string;
  width?: number;
  height?: number;
  bytes?: number;
  publishedAt?: string;
}

export interface ProviderContext {
  sourceKey: SourceKey;
  /** Provider-specific query string (see DESIGN §12.4 / §13.5). */
  query: string;
  apiKey?: string;
  excludeIds: Set<string>;
  limit: number;
  signal?: AbortSignal;
}

export interface WallpaperProvider {
  listCandidates(ctx: ProviderContext): Promise<RemoteCandidate[]>;
}

export interface ImageAnalysis {
  avgColor: string;
  lumaCenter: number;
  thumb: Blob | null;
  width?: number;
  height?: number;
}

export interface FailureInfo {
  count: number;
  lastAt: number;
  message: string;
}

export interface EngineState {
  currentId: string | null;
  back: string[];
  forward: string[];
  queues: Record<SourceKey, string[]>;
  lastRotatedAt: number;
  failures: Record<SourceKey, FailureInfo>;
}

export interface EngineConfig {
  source: ImageSourceId;
  rotation: RotationMode;
  /**
   * Provider-specific query (DESIGN §12.4, §13.5): bing → market ('zh-CN');
   * unsplash → 'topic:<slug>|<popular|latest>' or 'search:<keyword>'; wallhaven → '<keyword>|<1w|1M|1y>'.
   * Ignored for favorites / local.
   */
  query: string;
  /** Unsplash Access Key. */
  apiKey?: string;
}

export interface Displayed {
  meta: WallpaperMeta;
  blob: Blob;
  canGoBack?: boolean;
}

export interface WallpaperStats {
  count: number;
  bytes: number;
  failures: EngineState['failures'];
}

export interface WallpaperLibrarySnapshot {
  locals: WallpaperMeta[];
  favorites: WallpaperMeta[];
  recent: WallpaperMeta[];
  stats: WallpaperStats;
}

export type RefillStatus = 'ok' | 'full' | 'busy' | 'backoff' | 'failed' | 'skipped';

export interface RefillResult {
  status: RefillStatus;
  added: string[];
  message?: string;
}

export interface WallpaperBackup {
  local: { meta: WallpaperMeta; dataUrl: string }[];
  favorites: WallpaperMeta[];
}

export class WallpaperError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'WallpaperError';
  }
}

const DEFAULT_QUERY: Record<RemoteSourceId, string> = {
  bing: 'zh-CN',
  unsplash: 'topic:wallpapers|popular',
  wallhaven: 'landscape|1M',
};

export const sourceKeyOf = (config: Pick<EngineConfig, 'source' | 'query'>): SourceKey => {
  if (!isRemoteSource(config.source)) return config.source;
  const query = config.query.trim().toLowerCase() || DEFAULT_QUERY[config.source].toLowerCase();
  return `${config.source}:${query}`;
};

export const createEmptyState = (): EngineState => ({
  currentId: null,
  back: [],
  forward: [],
  queues: {},
  lastRotatedAt: 0,
  failures: {},
});
