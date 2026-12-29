import storage, { flushPending } from './storage';
import { deleteImage } from './imageStorage';
import { wallpaperEngine } from '../wallpaper';
import type { WallpaperBackup, WallpaperMeta } from '../wallpaper/types';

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

const dataUrlToBlob = (dataUrl: string): Blob => {
  const match = /^data:([^;,]*)(;base64)?,(.*)$/s.exec(dataUrl);
  if (!match) throw new Error('图片数据格式无效');
  const [, type, isBase64, payload] = match;
  if (!isBase64) return new Blob([decodeURIComponent(payload)], { type });
  const binary = atob(payload);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type });
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isWallpaperMeta = (value: unknown): value is WallpaperMeta =>
  isRecord(value) && typeof value.id === 'string';

const normalizeLibrary = (raw: unknown): WallpaperBackup => {
  if (!isRecord(raw)) return { local: [], favorites: [] };
  const local: WallpaperBackup['local'] = [];
  if (Array.isArray(raw.local)) {
    for (const entry of raw.local) {
      if (!isRecord(entry)) continue;
      const meta = entry.meta;
      if (!isWallpaperMeta(meta)) continue;
      if (typeof entry.dataUrl !== 'string' || !entry.dataUrl.startsWith('data:')) continue;
      local.push({ meta, dataUrl: entry.dataUrl });
    }
  }
  const favorites = Array.isArray(raw.favorites) ? raw.favorites.filter(isWallpaperMeta) : [];
  return { local, favorites };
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
  fallbackEnvelope: () => PersistedEnvelope,
): Promise<BackupFile> => {
  const raw = await storage.getItem(LAYOUT_STORAGE_KEY);
  let envelope: PersistedEnvelope = fallbackEnvelope();
  if (raw) {
    const parsed: unknown = JSON.parse(raw);
    if (isRecord(parsed) && isRecord(parsed.state)) {
      envelope = {
        state: parsed.state,
        version: typeof parsed.version === 'number' ? parsed.version : undefined,
      };
    }
  }

  const state = { ...envelope.state };
  for (const field of CACHE_FIELDS) delete state[field];

  return {
    app: BACKUP_APP_ID,
    formatVersion: BACKUP_FORMAT_VERSION,
    exportedAt: new Date().toISOString(),
    extensionVersion: getExtensionVersion(),
    layoutStorage: { state, version: envelope.version },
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

  const wallpaper = parsed.localWallpaper;
  const localWallpaper =
    isRecord(wallpaper) &&
    typeof wallpaper.dataUrl === 'string' &&
    wallpaper.dataUrl.startsWith('data:')
      ? { type: typeof wallpaper.type === 'string' ? wallpaper.type : '', dataUrl: wallpaper.dataUrl }
      : null;

  if (formatVersion >= 2) {
    const library = parsed.wallpaperLibrary;
    if (!isRecord(library) || !Array.isArray(library.local) || !Array.isArray(library.favorites)) {
      throw new Error('备份文件缺少壁纸数据');
    }
  }

  return {
    app: BACKUP_APP_ID,
    formatVersion,
    exportedAt: typeof parsed.exportedAt === 'string' ? parsed.exportedAt : '',
    extensionVersion: typeof parsed.extensionVersion === 'string' ? parsed.extensionVersion : '',
    layoutStorage: {
      state: layoutStorage.state,
      version: typeof layoutStorage.version === 'number' ? layoutStorage.version : undefined,
    },
    localWallpaper,
    wallpaperLibrary:
      formatVersion >= 2 ? normalizeLibrary(parsed.wallpaperLibrary) : { local: [], favorites: [] },
  };
};

/**
 * Overwrites current data with the backup. Caller must reload the page afterwards
 * so the store rehydrates (and runs migrations) from the restored storage.
 */
export const restoreBackup = async (backup: BackupFile): Promise<void> => {
  // Wallpaper data first: if it fails, layout data is still untouched.
  if (backup.formatVersion >= 2) {
    await wallpaperEngine.importFromBackup(backup.wallpaperLibrary, { replace: true });
    await deleteImage(LOCAL_WALLPAPER_KEY);
  } else if (backup.localWallpaper) {
    const meta = await wallpaperEngine.migrateLegacyLocalWallpaper(
      dataUrlToBlob(backup.localWallpaper.dataUrl),
    );
    if (meta) await deleteImage(LOCAL_WALLPAPER_KEY);
  } else {
    await deleteImage(LOCAL_WALLPAPER_KEY);
  }

  await storage.setItem(
    LAYOUT_STORAGE_KEY,
    JSON.stringify({ state: backup.layoutStorage.state, version: backup.layoutStorage.version ?? 0 }),
  );
  // The caller reloads immediately; debounced writes must reach chrome.storage first.
  await flushPending();
};
