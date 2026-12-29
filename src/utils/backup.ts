import storage, { flushPending } from './storage';
import { deleteImage } from './imageStorage';
import { wallpaperEngine } from '../wallpaper';
import { isRemoteSource, type WallpaperBackup, type WallpaperMeta } from '../wallpaper/types';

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
const LOCAL_WALLPAPER_KEY = 'local-wallpaper';
const BACKUP_APP_ID = 'shining-tab';
const BACKUP_FORMAT_VERSION = 2;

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

const getExtensionVersion = (): string => {
  try {
    return chrome.runtime.getManifest().version;
  } catch {
    return 'dev';
  }
};

const isValidLayoutVersion = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0;

const validateDataUrl = (dataUrl: unknown): string => {
  if (typeof dataUrl !== 'string') throw new Error('备份文件中的图片数据无效');
  const match = /^data:([^;,]*)(;base64)?,(.*)$/s.exec(dataUrl);
  if (!match) throw new Error('备份文件中的图片数据无效');
  const [, , isBase64, payload] = match;
  if (!payload) throw new Error('备份文件中的图片数据无效');
  try {
    if (isBase64) {
      const binary = atob(payload);
      if (binary.length === 0) throw new Error('备份文件中的图片数据无效');
    } else {
      const decoded = decodeURIComponent(payload);
      if (decoded.length === 0) throw new Error('备份文件中的图片数据无效');
    }
  } catch {
    throw new Error('备份文件中的图片数据无效');
  }
  return dataUrl;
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
  if (typeof value.pageUrl === 'string') normalized.pageUrl = value.pageUrl;
  if (typeof value.downloadUrl === 'string') normalized.downloadUrl = value.downloadUrl;
  if (typeof value.downloadLocation === 'string') normalized.downloadLocation = value.downloadLocation;
  if (isFiniteNumber(value.width)) normalized.width = value.width;
  if (isFiniteNumber(value.height)) normalized.height = value.height;
  if (isFiniteNumber(value.bytes)) normalized.bytes = value.bytes;
  if (typeof value.mimeType === 'string') normalized.mimeType = value.mimeType;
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
    const dataUrl = validateDataUrl(entry.dataUrl);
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

/** Reads the persisted store straight from extension storage (fallback: live state). */
export const createBackup = async (
  fallbackEnvelope: () => FallbackPersistedEnvelope,
): Promise<BackupFile> => {
  const raw = await storage.getItem(LAYOUT_STORAGE_KEY);
  const fallback = fallbackEnvelope();
  let stateSource = fallback.state;
  let version = fallback.version;
  if (raw) {
    const parsed: unknown = JSON.parse(raw);
    if (isRecord(parsed) && isRecord(parsed.state)) {
      stateSource = parsed.state;
      if (isValidLayoutVersion(parsed.version)) {
        version = parsed.version;
      }
    }
  }

  const state = { ...stateSource };
  for (const field of CACHE_FIELDS) delete state[field];

  return {
    app: BACKUP_APP_ID,
    formatVersion: BACKUP_FORMAT_VERSION,
    exportedAt: new Date().toISOString(),
    extensionVersion: getExtensionVersion(),
    layoutStorage: { state, version: isValidLayoutVersion(version) ? version : 0 },
    localWallpaper: null,
    wallpaperLibrary: await wallpaperEngine.exportForBackup(),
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
      const dataUrl = validateDataUrl(wallpaper);
      const mimeMatch = /^data:([^;,]+)/.exec(dataUrl);
      localWallpaper = {
        type: mimeMatch?.[1] ?? '',
        dataUrl,
      };
    } else if (isRecord(wallpaper)) {
      localWallpaper = {
        type: typeof wallpaper.type === 'string' ? wallpaper.type : '',
        dataUrl: validateDataUrl(wallpaper.dataUrl),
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
      state: layoutStorage.state,
      version: layoutVersion,
    },
    localWallpaper,
    wallpaperLibrary,
  };
};

/**
 * Overwrites current data with the backup. Caller must reload the page afterwards
 * so the store rehydrates (and runs migrations) from the restored storage.
 */
export const restoreBackup = async (backup: BackupFile): Promise<void> => {
  const layoutVersion = backup.layoutStorage.version;
  if (!isValidLayoutVersion(layoutVersion)) {
    throw new Error('备份文件缺少有效的布局版本');
  }

  // Wallpaper data first: if it fails, layout data is still untouched.
  const wallpaperLibrary =
    backup.formatVersion >= 2 ? backup.wallpaperLibrary : buildV1WallpaperBackup(backup.localWallpaper);
  await wallpaperEngine.importFromBackup(wallpaperLibrary, { replace: true });
  await deleteImage(LOCAL_WALLPAPER_KEY);

  await storage.setItem(
    LAYOUT_STORAGE_KEY,
    JSON.stringify({ state: backup.layoutStorage.state, version: layoutVersion }),
  );
  // The caller reloads immediately; debounced writes must reach chrome.storage first.
  await flushPending();
};
