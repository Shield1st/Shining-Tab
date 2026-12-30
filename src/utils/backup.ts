import { del, get, set } from 'idb-keyval';
import storage, { flushPending } from './storage';
import { deleteImage } from './imageStorage';
import { wallpaperEngine } from '../wallpaper';
import { MAX_LOCAL_BYTES } from '../wallpaper/engine';
import { isRemoteSource, type WallpaperBackup, type WallpaperMeta } from '../wallpaper/types';
import { GRID_COLS, GRID_ROWS, placeNewItem } from '../layout/placement';
import { migrateLayoutState, normalizePageMeta, PERSIST_VERSION } from '../store/migrations';
import type { FolderShortcutItem, LayoutItem } from '../store/layoutStore';
import { isAllowedWallpaperMime, sanitizeHttpUrl } from './safeUrl';

/**
 * Backup / restore of all user data.
 *
 * Extension storage (chrome.storage.local + IndexedDB) is bound to the extension ID,
 * and an unpacked extension's ID changes when its folder moves. A backup file lets
 * the user carry layout, shortcuts, settings and wallpapers across reinstalls.
 *
 * Format v2 carries the wallpaper library (local images as data URLs + favorite metadata)
 * and drops the old single `localWallpaper` blob. v1 files are still importable.
 */

export const LAYOUT_STORAGE_KEY = 'shining-layout-storage';
export const LAST_BACKUP_AT_KEY = 'shining-last-backup-at';
export const ROLLBACK_SNAPSHOT_KEY = 'shining-backup-rollback-snapshot';
/** Maximum allowed backup file / JSON text size (100 MB). */
export const MAX_BACKUP_FILE_BYTES = 100 * 1024 * 1024;
const LOCAL_WALLPAPER_KEY = 'local-wallpaper';
const BACKUP_APP_ID = 'shining-tab';
const BACKUP_FORMAT_VERSION = 2;
const MAX_PAGES = 5;

const ALLOWED_PERSISTED_STATE_KEYS = [
  'pages',
  'pageMeta',
  'currentPage',
  'isZenMode',
  'wallpaper',
  'appearance',
  'widgets',
  'productivity',
  'general',
] as const;

// Re-downloadable image caches; dropped to keep backups small.
const CACHE_FIELDS = ['bingCache', 'unsplashCache'] as const;

interface PersistedEnvelope {
  state: Record<string, unknown>;
  version: number;
}

interface FallbackPersistedEnvelope {
  state: Record<string, unknown>;
  version?: number;
}

export interface BackupFile {
  app: typeof BACKUP_APP_ID;
  formatVersion: number;
  exportedAt: string;
  extensionVersion: string;
  layoutStorage: PersistedEnvelope;
  /** v1 only. Files created by this version always set it to null. */
  localWallpaper: { type: string; dataUrl: string } | null;
  wallpaperLibrary: WallpaperBackup;
}

export interface BackupSummary {
  pageCount: number;
  shortcutCount: number;
  /** Local images carried by the backup (v1 counts its single blob as 1). */
  localImageCount: number;
  favoriteCount: number;
  exportedAt: string;
}

export interface CreateBackupOptions {
  /** When false, omits base64 local wallpaper blobs for lightweight config JSON transfer. */
  includeLocalWallpapers?: boolean;
}

export type RestoreMode = 'overwrite' | 'merge';

export interface OverwriteScope {
  /** Pages, widgets, folders, and shortcuts. */
  layout: boolean;
  /** General, appearance, widget, and productivity settings. */
  settings: boolean;
  /** Wallpaper settings and wallpaper library (local images + favorites). */
  wallpapers: boolean;
}

export const DEFAULT_OVERWRITE_SCOPE: OverwriteScope = {
  layout: true,
  settings: true,
  wallpapers: true,
};

export interface RestoreBackupOptions {
  mode?: RestoreMode;
  scope?: Partial<OverwriteScope>;
  fallbackEnvelope?: () => FallbackPersistedEnvelope;
  /** Saves a pre-restore rollback snapshot in IndexedDB before mutating data. Default: true. */
  saveSnapshot?: boolean;
}

export interface MergeSummary {
  addedShortcuts: number;
  addedFolders: number;
  addedFolderItems: number;
  skippedDuplicates: number;
  skippedFull: number;
}

export interface RollbackSnapshot {
  createdAt: string;
  mode: RestoreMode;
  backup: BackupFile;
}

const getExtensionVersion = (): string => {
  try {
    return chrome.runtime.getManifest().version;
  } catch {
    return 'dev';
  }
};

const isValidLayoutVersion = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0;

const validateDataUrl = (dataUrl: unknown): { dataUrl: string; mimeType: string } => {
  if (typeof dataUrl !== 'string') throw new Error('备份文件中的图片数据无效');
  const match = /^data:([^;,]+);base64,(.+)$/s.exec(dataUrl);
  if (!match) throw new Error('备份文件中的图片数据无效');
  const [, rawMime, rawPayload] = match;
  const mimeType = rawMime.trim().toLowerCase();
  if (!isAllowedWallpaperMime(mimeType)) {
    throw new Error('备份文件中的图片数据无效');
  }
  const payload = rawPayload.replace(/\s+/g, '');
  if (!payload) throw new Error('备份文件中的图片数据无效');
  const padding = payload.endsWith('==') ? 2 : payload.endsWith('=') ? 1 : 0;
  const estimatedBytes = Math.floor((payload.length * 3) / 4) - padding;
  if (estimatedBytes <= 0) throw new Error('备份文件中的图片数据无效');
  if (estimatedBytes > MAX_LOCAL_BYTES) {
    throw new Error('备份文件中的图片不能超过 40MB');
  }
  try {
    const binary = atob(payload);
    if (binary.length === 0) throw new Error('备份文件中的图片数据无效');
    if (binary.length > MAX_LOCAL_BYTES) {
      throw new Error('备份文件中的图片不能超过 40MB');
    }
  } catch (error) {
    if (error instanceof Error && error.message === '备份文件中的图片不能超过 40MB') {
      throw error;
    }
    throw new Error('备份文件中的图片数据无效');
  }
  return { dataUrl, mimeType };
};

const pickPersistedStateSlices = (
  rawState: Record<string, unknown>,
  layoutVersion: number,
): Record<string, unknown> => {
  const sanitized: Record<string, unknown> = {};
  for (const key of ALLOWED_PERSISTED_STATE_KEYS) {
    if (Object.prototype.hasOwnProperty.call(rawState, key) && rawState[key] !== undefined) {
      sanitized[key] = rawState[key];
    }
  }
  if (
    layoutVersion < 2 &&
    Object.prototype.hasOwnProperty.call(rawState, 'layout') &&
    rawState.layout !== undefined
  ) {
    sanitized.layout = rawState.layout;
  }
  return sanitized;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isWallpaperOrigin = (value: unknown): value is WallpaperMeta['origin'] =>
  value === 'local' || (typeof value === 'string' && isRemoteSource(value));

const isFiniteNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);

const normalizeWallpaperMeta = (value: unknown): WallpaperMeta => {
  if (!isRecord(value)) throw new Error('备份文件中的壁纸元数据无效');
  if (typeof value.id !== 'string' || value.id.trim().length === 0) {
    throw new Error('备份文件中的壁纸元数据无效');
  }
  if (!isWallpaperOrigin(value.origin)) {
    throw new Error('备份文件中的壁纸元数据无效');
  }
  if (typeof value.sourceKey !== 'string' || value.sourceKey.trim().length === 0) {
    throw new Error('备份文件中的壁纸元数据无效');
  }
  if (!isFiniteNumber(value.addedAt) || !isFiniteNumber(value.lastShownAt)) {
    throw new Error('备份文件中的壁纸元数据无效');
  }
  if (
    typeof value.favorite !== 'boolean' ||
    typeof value.banned !== 'boolean' ||
    typeof value.hasBlob !== 'boolean'
  ) {
    throw new Error('备份文件中的壁纸元数据无效');
  }

  const normalized: WallpaperMeta = {
    id: value.id,
    origin: value.origin,
    sourceKey: value.sourceKey,
    addedAt: value.addedAt,
    lastShownAt: value.lastShownAt,
    favorite: value.favorite,
    banned: value.banned,
    hasBlob: value.hasBlob,
  };

  if (typeof value.title === 'string') normalized.title = value.title;
  if (typeof value.author === 'string') normalized.author = value.author;
  if (typeof value.copyright === 'string') normalized.copyright = value.copyright;
  if (typeof value.pageUrl === 'string') {
    const safePageUrl = sanitizeHttpUrl(value.pageUrl);
    if (safePageUrl) normalized.pageUrl = safePageUrl;
  }
  if (typeof value.downloadUrl === 'string') {
    const safeDownloadUrl = sanitizeHttpUrl(value.downloadUrl);
    if (safeDownloadUrl) normalized.downloadUrl = safeDownloadUrl;
  }
  if (typeof value.downloadLocation === 'string') {
    const safeDownloadLocation = sanitizeHttpUrl(value.downloadLocation);
    if (safeDownloadLocation) normalized.downloadLocation = safeDownloadLocation;
  }
  if (isFiniteNumber(value.width)) normalized.width = value.width;
  if (isFiniteNumber(value.height)) normalized.height = value.height;
  if (isFiniteNumber(value.bytes)) normalized.bytes = value.bytes;
  if (typeof value.mimeType === 'string' && isAllowedWallpaperMime(value.mimeType)) {
    normalized.mimeType = value.mimeType.split(';')[0].trim().toLowerCase();
  }
  if (typeof value.publishedAt === 'string') normalized.publishedAt = value.publishedAt;
  if (typeof value.avgColor === 'string') normalized.avgColor = value.avgColor;
  if (isFiniteNumber(value.lumaCenter)) normalized.lumaCenter = value.lumaCenter;

  return normalized;
};

const normalizeLibrary = (raw: unknown): WallpaperBackup => {
  if (!isRecord(raw) || !Array.isArray(raw.local) || !Array.isArray(raw.favorites)) {
    throw new Error('备份文件缺少壁纸数据');
  }
  const local: WallpaperBackup['local'] = [];
  for (const entry of raw.local) {
    if (!isRecord(entry)) throw new Error('备份文件中的壁纸元数据无效');
    const meta = normalizeWallpaperMeta(entry.meta);
    const { dataUrl } = validateDataUrl(entry.dataUrl);
    local.push({ meta, dataUrl });
  }
  const favorites = raw.favorites.map((entry) => normalizeWallpaperMeta(entry));
  return { local, favorites };
};

const buildV1WallpaperBackup = (localWallpaper: BackupFile['localWallpaper']): WallpaperBackup => {
  if (!localWallpaper) return { local: [], favorites: [] };
  const addedAt = Date.now();
  const id =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? `local:${crypto.randomUUID()}`
      : `local:${addedAt.toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  const meta: WallpaperMeta = {
    id,
    origin: 'local',
    sourceKey: 'local',
    title: '本地图片',
    ...(localWallpaper.type ? { mimeType: localWallpaper.type } : {}),
    addedAt,
    lastShownAt: 0,
    favorite: false,
    banned: false,
    hasBlob: true,
  };
  return {
    local: [{ meta, dataUrl: localWallpaper.dataUrl }],
    favorites: [],
  };
};

const countShortcuts = (pages: unknown): number => {
  if (!Array.isArray(pages)) return 0;
  let count = 0;
  for (const page of pages) {
    if (!Array.isArray(page)) continue;
    for (const item of page) {
      if (!isRecord(item)) continue;
      if (item.type === 'shortcut') count += 1;
      if (item.type === 'folder' && isRecord(item.data) && Array.isArray(item.data.items)) {
        count += item.data.items.length;
      }
    }
  }
  return count;
};

export const formatBackupFreshness = (
  iso: string | null | undefined,
  nowMs = Date.now(),
): string => {
  if (!iso) return '尚未备份';
  const timestamp = Date.parse(iso);
  if (!Number.isFinite(timestamp)) return '尚未备份';
  const minutes = Math.max(0, Math.floor((nowMs - timestamp) / 60_000));
  if (minutes < 1) return '刚刚';
  if (minutes < 60) return `${minutes} 分钟前`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} 小时前`;
  return `${Math.floor(hours / 24)} 天前`;
};

export const getLastBackupAt = async (): Promise<string | null> => {
  const value = await storage.getItem(LAST_BACKUP_AT_KEY);
  return value && Number.isFinite(Date.parse(value)) ? value : null;
};

export const recordLastBackupAt = async (iso = new Date().toISOString()): Promise<string> => {
  await storage.setItem(LAST_BACKUP_AT_KEY, iso);
  await flushPending();
  return iso;
};

export const summarizeBackup = (backup: BackupFile): BackupSummary => {
  const pages = backup.layoutStorage.state.pages;
  const library = backup.wallpaperLibrary;
  const isV2 = backup.formatVersion >= 2;
  return {
    pageCount: Array.isArray(pages) ? pages.length : 0,
    shortcutCount: countShortcuts(pages),
    localImageCount: isV2 ? (library?.local.length ?? 0) : backup.localWallpaper ? 1 : 0,
    favoriteCount: isV2 ? (library?.favorites.length ?? 0) : 0,
    exportedAt: backup.exportedAt,
  };
};

export const summarizeCurrentState = (
  state: Record<string, unknown>,
  localImageCount: number,
  favoriteCount: number,
): BackupSummary => ({
  pageCount: Array.isArray(state.pages) ? state.pages.length : 0,
  shortcutCount: countShortcuts(state.pages),
  localImageCount,
  favoriteCount,
  exportedAt: '',
});

const readPersistedLayoutEnvelope = async (
  fallbackEnvelope: () => FallbackPersistedEnvelope,
): Promise<PersistedEnvelope> => {
  const raw = await storage.getItem(LAYOUT_STORAGE_KEY);
  const fallback = fallbackEnvelope();
  let stateSource = fallback.state;
  let version = fallback.version;
  if (raw) {
    try {
      const parsed: unknown = JSON.parse(raw);
      if (isRecord(parsed) && isRecord(parsed.state)) {
        stateSource = parsed.state;
        if (isValidLayoutVersion(parsed.version)) {
          version = parsed.version;
        }
      }
    } catch (error) {
      console.warn('[backup] failed to parse persisted layout storage, using fallback', error);
    }
  }
  const state = { ...stateSource };
  for (const field of CACHE_FIELDS) delete state[field];
  return {
    state,
    version: isValidLayoutVersion(version) ? version : 0,
  };
};

const exportWallpaperLibrary = async (includeLocalWallpapers: boolean): Promise<WallpaperBackup> => {
  if (!includeLocalWallpapers) {
    if (typeof wallpaperEngine.list === 'function') {
      const favoriteMetas = await wallpaperEngine.list({ favorite: true });
      return {
        local: [],
        favorites: Array.isArray(favoriteMetas)
          ? favoriteMetas.filter((meta) => meta.favorite && meta.origin !== 'local')
          : [],
      };
    }
    const exported = await wallpaperEngine.exportForBackup();
    return {
      local: [],
      favorites: exported?.favorites ?? [],
    };
  }
  const exported = await wallpaperEngine.exportForBackup();
  return exported ?? { local: [], favorites: [] };
};

/** Reads the persisted store straight from extension storage (fallback: live state). */
export const createBackup = async (
  fallbackEnvelope: () => FallbackPersistedEnvelope,
  options: CreateBackupOptions = {},
): Promise<BackupFile> => {
  const includeLocalWallpapers = options.includeLocalWallpapers ?? true;
  const layoutStorage = await readPersistedLayoutEnvelope(fallbackEnvelope);

  return {
    app: BACKUP_APP_ID,
    formatVersion: BACKUP_FORMAT_VERSION,
    exportedAt: new Date().toISOString(),
    extensionVersion: getExtensionVersion(),
    layoutStorage,
    localWallpaper: null,
    wallpaperLibrary: await exportWallpaperLibrary(includeLocalWallpapers),
  };
};

const pad = (value: number) => String(value).padStart(2, '0');

export const backupFileName = (date = new Date()): string =>
  `shining-tab-backup-${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(
    date.getHours(),
  )}${pad(date.getMinutes())}${pad(date.getSeconds())}.json`;

type SaveFilePicker = (options: {
  suggestedName: string;
  types: { description: string; accept: Record<string, string[]> }[];
}) => Promise<{
  createWritable: () => Promise<{ write: (data: Blob) => Promise<void>; close: () => Promise<void> }>;
}>;

/**
 * Lets the user pick a save location (File System Access API) when available,
 * otherwise falls back to a regular download.
 * Returns false when the user cancelled the picker.
 */
export const saveBackupToDisk = async (backup: BackupFile): Promise<boolean> => {
  const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
  const suggestedName = backupFileName();
  // File System Access API is not part of lib.dom.
  const pickerHost = window as unknown as { showSaveFilePicker?: SaveFilePicker };
  const picker = pickerHost.showSaveFilePicker;

  if (picker) {
    try {
      const handle = await picker({
        suggestedName,
        types: [{ description: 'Shining Tab 备份', accept: { 'application/json': ['.json'] } }],
      });
      const writable = await handle.createWritable();
      await writable.write(blob);
      await writable.close();
      return true;
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return false;
      console.warn('showSaveFilePicker failed, falling back to download', error);
    }
  }

  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = suggestedName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return true;
};

export const parseBackup = (text: string): BackupFile => {
  if (typeof text !== 'string' || text.length > MAX_BACKUP_FILE_BYTES) {
    const maxMb = Math.round(MAX_BACKUP_FILE_BYTES / (1024 * 1024));
    throw new Error(`备份文件过大（最大支持 ${maxMb} MB）`);
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('文件不是有效的 JSON');
  }

  if (!isRecord(parsed) || parsed.app !== BACKUP_APP_ID) {
    throw new Error('这不是 Shining Tab 的备份文件');
  }
  const formatVersion = parsed.formatVersion;
  if (typeof formatVersion !== 'number' || !Number.isInteger(formatVersion)) {
    throw new Error('备份文件格式无效');
  }
  if (formatVersion > BACKUP_FORMAT_VERSION) {
    throw new Error('备份文件版本过新，请先升级扩展');
  }
  if (formatVersion < 1) throw new Error('备份文件版本不受支持');

  const layoutStorage = parsed.layoutStorage;
  if (!isRecord(layoutStorage) || !isRecord(layoutStorage.state)) {
    throw new Error('备份文件缺少布局数据');
  }
  if (!Array.isArray(layoutStorage.state.pages)) {
    throw new Error('备份文件中的页面数据无效');
  }
  const layoutVersion = layoutStorage.version;
  if (!isValidLayoutVersion(layoutVersion)) {
    throw new Error('备份文件缺少有效的布局版本');
  }

  const wallpaper = parsed.localWallpaper;
  let localWallpaper: BackupFile['localWallpaper'] = null;
  if (wallpaper !== null && wallpaper !== undefined) {
    if (typeof wallpaper === 'string') {
      const { dataUrl, mimeType } = validateDataUrl(wallpaper);
      localWallpaper = {
        type: mimeType,
        dataUrl,
      };
    } else if (isRecord(wallpaper)) {
      const { dataUrl, mimeType } = validateDataUrl(wallpaper.dataUrl);
      localWallpaper = {
        type: mimeType,
        dataUrl,
      };
    } else {
      throw new Error('备份文件中的图片数据无效');
    }
  }

  const wallpaperLibrary =
    formatVersion >= 2 ? normalizeLibrary(parsed.wallpaperLibrary) : { local: [], favorites: [] };

  return {
    app: BACKUP_APP_ID,
    formatVersion,
    exportedAt: typeof parsed.exportedAt === 'string' ? parsed.exportedAt : '',
    extensionVersion: typeof parsed.extensionVersion === 'string' ? parsed.extensionVersion : '',
    layoutStorage: {
      state: pickPersistedStateSlices(layoutStorage.state, layoutVersion),
      version: layoutVersion,
    },
    localWallpaper,
    wallpaperLibrary,
  };
};

export const normalizeShortcutUrl = (raw?: string): string | null => {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const withScheme = /^[a-zA-Z][a-zA-Z\d+\-.]*:/.test(trimmed) ? trimmed : `https://${trimmed}`;
    const parsed = new URL(withScheme);
    const protocol = parsed.protocol.toLowerCase();
    const host = parsed.hostname.toLowerCase();
    const port =
      (protocol === 'http:' && parsed.port === '80') ||
      (protocol === 'https:' && parsed.port === '443')
        ? ''
        : parsed.port
          ? `:${parsed.port}`
          : '';
    const pathname = parsed.pathname.replace(/\/+$/, '');
    return `${protocol}//${host}${port}${pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return trimmed.toLowerCase().replace(/\/+$/, '');
  }
};

const cloneLayoutItem = (item: LayoutItem): LayoutItem => ({
  ...item,
  ...(item.data
    ? {
        data: {
          ...item.data,
          ...(Array.isArray(item.data.items)
            ? { items: item.data.items.map((child) => ({ ...child })) }
            : {}),
          ...(Array.isArray(item.data.countdownEvents)
            ? { countdownEvents: item.data.countdownEvents.map((event) => ({ ...event })) }
            : {}),
        },
      }
    : {}),
});

const findMergePlacement = (
  pages: LayoutItem[][],
  preferredPageIndex: number,
  w: number,
  h: number,
): { pageIndex: number; x: number; y: number } | null => {
  const clampedPreferred = Math.max(0, Math.min(preferredPageIndex, Math.max(0, pages.length - 1)));
  const candidates: number[] = [clampedPreferred];
  for (let i = 0; i < pages.length; i += 1) {
    if (i !== clampedPreferred) candidates.push(i);
  }
  for (const pageIndex of candidates) {
    const pos = placeNewItem(pages, pageIndex, w, h, undefined, {
      cols: GRID_COLS,
      rows: GRID_ROWS,
    });
    if (pos) return { pageIndex, x: pos.x, y: pos.y };
  }
  if (pages.length < MAX_PAGES) {
    pages.push([]);
    const pageIndex = pages.length - 1;
    const pos = placeNewItem(pages, pageIndex, w, h, undefined, {
      cols: GRID_COLS,
      rows: GRID_ROWS,
    });
    if (pos) return { pageIndex, x: pos.x, y: pos.y };
    pages.pop();
  }
  return null;
};

/**
 * Non-destructively merges incoming shortcuts and folder items into `currentPages`.
 * Deduplicates by item ID and normalized URL, and places new items into free 16×8 grid
 * cells within the 5-page limit without touching existing widgets or pinned items.
 */
export const mergeShortcutPages = (
  currentPages: readonly (readonly LayoutItem[])[],
  incomingPages: readonly (readonly LayoutItem[])[],
): { pages: LayoutItem[][]; summary: MergeSummary } => {
  const mergedPages: LayoutItem[][] =
    currentPages.length > 0 ? currentPages.map((page) => page.map(cloneLayoutItem)) : [[]];

  const seenIds = new Set<string>();
  const seenUrls = new Set<string>();
  const existingFoldersById = new Map<string, LayoutItem>();

  for (const page of mergedPages) {
    for (const item of page) {
      seenIds.add(item.i);
      if (item.type === 'shortcut') {
        const norm = normalizeShortcutUrl(item.data?.url);
        if (norm) seenUrls.add(norm);
      } else if (item.type === 'folder') {
        existingFoldersById.set(item.i, item);
        if (Array.isArray(item.data?.items)) {
          for (const child of item.data.items) {
            if (child.id) seenIds.add(child.id);
            const norm = normalizeShortcutUrl(child.url);
            if (norm) seenUrls.add(norm);
          }
        }
      }
    }
  }

  const summary: MergeSummary = {
    addedShortcuts: 0,
    addedFolders: 0,
    addedFolderItems: 0,
    skippedDuplicates: 0,
    skippedFull: 0,
  };

  for (let incomingPageIndex = 0; incomingPageIndex < incomingPages.length; incomingPageIndex += 1) {
    const incomingPage = incomingPages[incomingPageIndex];
    if (!Array.isArray(incomingPage)) continue;

    for (const rawItem of incomingPage) {
      if (!isRecord(rawItem) || typeof rawItem.i !== 'string') continue;
      const item = rawItem as unknown as LayoutItem;

      if (item.type === 'shortcut') {
        const normUrl = normalizeShortcutUrl(item.data?.url);
        if (seenIds.has(item.i) || (normUrl !== null && seenUrls.has(normUrl))) {
          summary.skippedDuplicates += 1;
          continue;
        }
        const w = Math.min(Math.max(1, Math.round(item.w || 1)), GRID_COLS);
        const h = Math.min(Math.max(1, Math.round(item.h || 1)), GRID_ROWS);
        const placed = findMergePlacement(mergedPages, incomingPageIndex, w, h);
        if (!placed) {
          summary.skippedFull += 1;
          continue;
        }
        mergedPages[placed.pageIndex].push({
          ...cloneLayoutItem(item),
          x: placed.x,
          y: placed.y,
          w,
          h,
          pinned: false,
        });
        seenIds.add(item.i);
        if (normUrl) seenUrls.add(normUrl);
        summary.addedShortcuts += 1;
      } else if (item.type === 'folder') {
        const incomingChildren = Array.isArray(item.data?.items) ? item.data.items : [];
        const newChildren: FolderShortcutItem[] = [];
        const batchIds = new Set<string>();
        const batchUrls = new Set<string>();
        let folderDupes = 0;

        for (const child of incomingChildren) {
          if (!isRecord(child) || typeof child.id !== 'string') continue;
          const normUrl = normalizeShortcutUrl(child.url);
          if (
            seenIds.has(child.id) ||
            batchIds.has(child.id) ||
            (normUrl !== null && (seenUrls.has(normUrl) || batchUrls.has(normUrl)))
          ) {
            folderDupes += 1;
            continue;
          }
          newChildren.push({ ...child });
          batchIds.add(child.id);
          if (normUrl) batchUrls.add(normUrl);
        }

        summary.skippedDuplicates += folderDupes;
        if (newChildren.length === 0) continue;

        const existingFolder = existingFoldersById.get(item.i);
        if (existingFolder) {
          const currentItems = Array.isArray(existingFolder.data?.items)
            ? existingFolder.data.items
            : [];
          existingFolder.data = {
            ...existingFolder.data,
            items: [...currentItems, ...newChildren],
          };
          for (const id of batchIds) seenIds.add(id);
          for (const url of batchUrls) seenUrls.add(url);
          summary.addedFolderItems += newChildren.length;
          continue;
        }

        let folderId = item.i;
        let suffix = 1;
        while (seenIds.has(folderId)) {
          folderId = `${item.i}-merged-${suffix}`;
          suffix += 1;
        }
        const w = Math.min(Math.max(1, Math.round(item.w || 1)), GRID_COLS);
        const h = Math.min(Math.max(1, Math.round(item.h || 1)), GRID_ROWS);
        const placed = findMergePlacement(mergedPages, incomingPageIndex, w, h);
        if (!placed) {
          summary.skippedFull += 1;
          continue;
        }
        const newFolder: LayoutItem = {
          ...cloneLayoutItem(item),
          i: folderId,
          x: placed.x,
          y: placed.y,
          w,
          h,
          pinned: false,
          data: {
            ...item.data,
            items: newChildren,
          },
        };
        mergedPages[placed.pageIndex].push(newFolder);
        existingFoldersById.set(folderId, newFolder);
        seenIds.add(folderId);
        for (const id of batchIds) seenIds.add(id);
        for (const url of batchUrls) seenUrls.add(url);
        summary.addedFolders += 1;
        summary.addedFolderItems += newChildren.length;
      }
    }
  }

  return { pages: mergedPages, summary };
};

export const getRollbackSnapshot = async (): Promise<RollbackSnapshot | null> => {
  if (typeof indexedDB === 'undefined') return null;
  const raw: unknown = await get(ROLLBACK_SNAPSHOT_KEY);
  if (!isRecord(raw) || typeof raw.createdAt !== 'string' || !isRecord(raw.backup)) {
    return null;
  }
  const mode: RestoreMode = raw.mode === 'merge' ? 'merge' : 'overwrite';
  try {
    const backup = parseBackup(JSON.stringify(raw.backup));
    return { createdAt: raw.createdAt, mode, backup };
  } catch {
    return null;
  }
};

export const saveRollbackSnapshot = async (snapshot: RollbackSnapshot): Promise<void> => {
  if (typeof indexedDB === 'undefined') return;
  await set(ROLLBACK_SNAPSHOT_KEY, snapshot);
};

export const clearRollbackSnapshot = async (): Promise<void> => {
  if (typeof indexedDB === 'undefined') return;
  await del(ROLLBACK_SNAPSHOT_KEY);
};

const defaultFallbackEnvelope = (): FallbackPersistedEnvelope => ({
  state: { pages: [[]], currentPage: 0 },
  version: PERSIST_VERSION,
});

const normalizeMigratedState = (envelope: PersistedEnvelope): Record<string, unknown> =>
  migrateLayoutState(envelope.state, envelope.version) as Record<string, unknown>;

const LAYOUT_FIELDS = new Set(['pages', 'currentPage', 'pageMeta']);
const WALLPAPER_FIELDS = new Set(['wallpaper']);

const combineSelectiveState = (
  current: Record<string, unknown>,
  incoming: Record<string, unknown>,
  scope: OverwriteScope,
): Record<string, unknown> => {
  const next: Record<string, unknown> = { ...current };

  if (scope.layout) {
    next.pages = incoming.pages;
    next.currentPage = incoming.currentPage;
    next.pageMeta = incoming.pageMeta;
  }

  if (scope.settings) {
    for (const key of Object.keys(incoming)) {
      if (!LAYOUT_FIELDS.has(key) && !WALLPAPER_FIELDS.has(key)) {
        next[key] = incoming[key];
      }
    }
  }

  if (scope.wallpapers) {
    next.wallpaper = incoming.wallpaper;
  }

  return next;
};

/**
 * Restores a backup in overwrite (full or selective) or non-destructive shortcut merge mode.
 * Saves a bounded pre-restore rollback snapshot in IndexedDB before mutating data unless
 * `options.saveSnapshot` is false. Caller must reload the page afterwards so the store
 * rehydrates (and runs migrations) from the restored storage.
 */
export const restoreBackup = async (
  backup: BackupFile,
  options: RestoreBackupOptions = {},
): Promise<MergeSummary | null> => {
  const layoutVersion = backup.layoutStorage.version;
  if (!isValidLayoutVersion(layoutVersion)) {
    throw new Error('备份文件缺少有效的布局版本');
  }

  const mode: RestoreMode = options.mode ?? 'overwrite';
  const scope: OverwriteScope = {
    ...DEFAULT_OVERWRITE_SCOPE,
    ...options.scope,
  };
  const fallbackEnvelope = options.fallbackEnvelope ?? defaultFallbackEnvelope;
  const shouldSaveSnapshot = options.saveSnapshot ?? true;

  if (shouldSaveSnapshot && typeof indexedDB !== 'undefined') {
    const preRestoreBackup = await createBackup(fallbackEnvelope, { includeLocalWallpapers: true });
    await saveRollbackSnapshot({
      createdAt: new Date().toISOString(),
      mode,
      backup: preRestoreBackup,
    });
  }

  if (mode === 'merge') {
    const currentEnvelope = await readPersistedLayoutEnvelope(fallbackEnvelope);
    const currentMigrated = normalizeMigratedState(currentEnvelope);
    const incomingMigrated = normalizeMigratedState(backup.layoutStorage);

    const currentPages = Array.isArray(currentMigrated.pages)
      ? (currentMigrated.pages as LayoutItem[][])
      : [[]];
    const incomingPages = Array.isArray(incomingMigrated.pages)
      ? (incomingMigrated.pages as LayoutItem[][])
      : [];

    const { pages: mergedPages, summary } = mergeShortcutPages(currentPages, incomingPages);

    // Keep existing local wallpapers and favorites intact.
    await wallpaperEngine.importFromBackup({ local: [], favorites: [] }, { replace: false });

    const nextState: Record<string, unknown> = {
      ...currentMigrated,
      pages: mergedPages,
      pageMeta: normalizePageMeta(currentMigrated.pageMeta, mergedPages.length),
    };
    await storage.setItem(
      LAYOUT_STORAGE_KEY,
      JSON.stringify({ state: nextState, version: PERSIST_VERSION }),
    );
    await flushPending();
    return summary;
  }

  const isFullOverwrite = scope.layout && scope.settings && scope.wallpapers;

  // Wallpaper data first: if it fails, layout data is still untouched.
  if (scope.wallpapers) {
    const wallpaperLibrary =
      backup.formatVersion >= 2
        ? backup.wallpaperLibrary
        : buildV1WallpaperBackup(backup.localWallpaper);
    await wallpaperEngine.importFromBackup(wallpaperLibrary, { replace: true });
    try {
      await deleteImage(LOCAL_WALLPAPER_KEY);
    } catch (error) {
      console.warn('[backup] failed to clear legacy local wallpaper', error);
    }
  } else {
    await wallpaperEngine.importFromBackup({ local: [], favorites: [] }, { replace: false });
  }

  if (isFullOverwrite) {
    await storage.setItem(
      LAYOUT_STORAGE_KEY,
      JSON.stringify({ state: backup.layoutStorage.state, version: layoutVersion }),
    );
  } else {
    const currentEnvelope = await readPersistedLayoutEnvelope(fallbackEnvelope);
    const currentMigrated = normalizeMigratedState(currentEnvelope);
    const incomingMigrated = normalizeMigratedState(backup.layoutStorage);
    const combinedState = combineSelectiveState(currentMigrated, incomingMigrated, scope);
    await storage.setItem(
      LAYOUT_STORAGE_KEY,
      JSON.stringify({ state: combinedState, version: PERSIST_VERSION }),
    );
  }

  // The caller reloads immediately; debounced writes must reach chrome.storage first.
  await flushPending();
  return null;
};

/**
 * Restores the latest pre-restore rollback snapshot from IndexedDB and clears it.
 * Returns false if no rollback snapshot exists.
 */
export const rollbackLastRestore = async (): Promise<boolean> => {
  const snapshot = await getRollbackSnapshot();
  if (!snapshot) return false;
  await restoreBackup(snapshot.backup, {
    mode: 'overwrite',
    scope: DEFAULT_OVERWRITE_SCOPE,
    saveSnapshot: false,
  });
  await clearRollbackSnapshot();
  return true;
};
