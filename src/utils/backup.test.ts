import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { WallpaperMeta } from '../wallpaper/types';

const engineMocks = vi.hoisted(() => ({
  exportForBackup: vi.fn(),
  importFromBackup: vi.fn(),
  migrateLegacyLocalWallpaper: vi.fn(),
}));

const storageMock = vi.hoisted(() => {
  const values = new Map<string, string>();
  return {
    values,
    storage: {
      getItem: async (name: string) => values.get(name) ?? null,
      setItem: async (name: string, value: string) => {
        values.set(name, value);
      },
      removeItem: async (name: string) => {
        values.delete(name);
      },
    },
  };
});

vi.mock('../wallpaper', () => ({ wallpaperEngine: engineMocks }));
vi.mock('./storage', () => ({
  default: storageMock.storage,
  flushPending: async () => undefined,
}));
vi.mock('./imageStorage', () => ({ deleteImage: vi.fn(), saveImage: vi.fn(), getImage: vi.fn() }));

import {
  createBackup,
  LAYOUT_STORAGE_KEY,
  parseBackup,
  restoreBackup,
  summarizeBackup,
} from './backup';
import { deleteImage } from './imageStorage';

const meta = (id: string, overrides: Partial<WallpaperMeta> = {}): WallpaperMeta => ({
  id,
  origin: 'local',
  sourceKey: 'local',
  addedAt: 1,
  lastShownAt: 0,
  favorite: false,
  banned: false,
  hasBlob: true,
  ...overrides,
});

const v1File = () => ({
  app: 'shining-tab',
  formatVersion: 1,
  exportedAt: '2026-01-02T03:04:05.000Z',
  extensionVersion: '0.2.0',
  layoutStorage: {
    state: {
      pages: [[{ i: 'clock', x: 0, y: 0, w: 2, h: 2, type: 'clock', pinned: true }]],
      currentPage: 0,
    },
    version: 3,
  },
  localWallpaper: { type: 'image/png', dataUrl: 'data:image/png;base64,QUJD' },
});

const v2File = () => ({
  app: 'shining-tab',
  formatVersion: 2,
  exportedAt: '2026-02-03T04:05:06.000Z',
  extensionVersion: '0.3.0',
  layoutStorage: {
    state: {
      pages: [[{ i: 'clock', x: 0, y: 0, w: 2, h: 2, type: 'clock', pinned: true }]],
      currentPage: 0,
    },
    version: 4,
  },
  localWallpaper: null,
  wallpaperLibrary: {
    local: [
      { meta: meta('local:1'), dataUrl: 'data:image/png;base64,QUJD' },
      { meta: meta('local:2'), dataUrl: 'data:image/png;base64,REVG' },
    ],
    favorites: [meta('bing:20260101', { origin: 'bing', sourceKey: 'bing', favorite: true })],
  },
});

beforeEach(() => {
  vi.clearAllMocks();
  storageMock.values.clear();
});

describe('parseBackup', () => {
  it('rejects text that is not JSON', () => {
    expect(() => parseBackup('{not json')).toThrow('文件不是有效的 JSON');
  });

  it('rejects JSON that is not a Shining Tab backup', () => {
    expect(() => parseBackup(JSON.stringify({ app: 'someone-else', formatVersion: 1 }))).toThrow(
      '这不是 Shining Tab 的备份文件',
    );
  });

  it('W-22 accepts a valid v1 backup and maps its single wallpaper to the legacy field', () => {
    const parsed = parseBackup(JSON.stringify(v1File()));

    expect(parsed.app).toBe('shining-tab');
    expect(parsed.formatVersion).toBe(1);
    expect(parsed.layoutStorage.state.pages).toHaveLength(1);
    expect(parsed.layoutStorage.version).toBe(3);
    expect(parsed.localWallpaper).toEqual({
      type: 'image/png',
      dataUrl: 'data:image/png;base64,QUJD',
    });
    expect(parsed.wallpaperLibrary).toEqual({ local: [], favorites: [] });
  });

  it('W-22 accepts a v2 backup with its wallpaper library', () => {
    const parsed = parseBackup(JSON.stringify(v2File()));

    expect(parsed.formatVersion).toBe(2);
    expect(parsed.localWallpaper).toBeNull();
    expect(parsed.wallpaperLibrary.local).toHaveLength(2);
    expect(parsed.wallpaperLibrary.favorites).toHaveLength(1);
  });

  it('W-22 rejects a v2 backup without wallpaper data', () => {
    const file = { ...v2File(), wallpaperLibrary: undefined };
    expect(() => parseBackup(JSON.stringify(file))).toThrow('备份文件缺少壁纸数据');
  });

  it('W-22 rejects unsupported versions', () => {
    expect(() => parseBackup(JSON.stringify({ ...v2File(), formatVersion: 3 }))).toThrow(
      '备份文件版本过新，请先升级扩展',
    );
    expect(() => parseBackup(JSON.stringify({ ...v2File(), formatVersion: 0 }))).toThrow(
      '备份文件版本不受支持',
    );
  });
});

describe('summarizeBackup', () => {
  it('W-22 reports v2 local image and favorite counts', () => {
    const summary = summarizeBackup(parseBackup(JSON.stringify(v2File())));
    expect(summary).toMatchObject({ pageCount: 1, shortcutCount: 0, localImageCount: 2, favoriteCount: 1 });
  });

  it('W-22 counts the v1 wallpaper as one local image and no favorites', () => {
    const summary = summarizeBackup(parseBackup(JSON.stringify(v1File())));
    expect(summary).toMatchObject({ localImageCount: 1, favoriteCount: 0 });
  });
});

describe('createBackup', () => {
  it('W-22 exports format v2 with the wallpaper library and no legacy wallpaper', async () => {
    const library = { local: [{ meta: meta('local:1'), dataUrl: 'data:image/png;base64,QUJD' }], favorites: [] };
    engineMocks.exportForBackup.mockResolvedValue(library);
    storageMock.values.set(
      LAYOUT_STORAGE_KEY,
      JSON.stringify({
        state: { pages: [[{ i: 'a', type: 'shortcut' }]], bingCache: [{ startdate: '20260101' }] },
        version: 3,
      }),
    );

    const backup = await createBackup(() => ({ state: {}, version: 0 }));

    expect(backup.formatVersion).toBe(2);
    expect(backup.localWallpaper).toBeNull();
    expect(backup.wallpaperLibrary).toBe(library);
    expect(backup.layoutStorage.state).not.toHaveProperty('bingCache');
    expect(backup.layoutStorage.version).toBe(3);
  });
});

describe('restoreBackup', () => {
  it('W-22 imports a v1 local wallpaper into the library and clears the legacy key', async () => {
    engineMocks.migrateLegacyLocalWallpaper.mockResolvedValue(meta('local:legacy'));
    const backup = parseBackup(JSON.stringify(v1File()));

    await restoreBackup(backup);

    expect(engineMocks.migrateLegacyLocalWallpaper).toHaveBeenCalledTimes(1);
    const blob = engineMocks.migrateLegacyLocalWallpaper.mock.calls[0][0] as Blob;
    expect(blob.type).toBe('image/png');
    expect(await blob.text()).toBe('ABC');
    expect(deleteImage).toHaveBeenCalledWith('local-wallpaper');
    expect(storageMock.values.get(LAYOUT_STORAGE_KEY)).toContain('"version":3');
  });

  it('W-22 imports a v2 wallpaper library', async () => {
    const backup = parseBackup(JSON.stringify(v2File()));

    await restoreBackup(backup);

    expect(engineMocks.importFromBackup).toHaveBeenCalledWith(backup.wallpaperLibrary, { replace: true });
    expect(engineMocks.migrateLegacyLocalWallpaper).not.toHaveBeenCalled();
    expect(deleteImage).toHaveBeenCalledWith('local-wallpaper');
    expect(storageMock.values.get(LAYOUT_STORAGE_KEY)).toContain('"version":4');
  });
});
