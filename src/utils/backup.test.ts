import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { WallpaperMeta } from '../wallpaper/types';
import { fitsInGrid, GRID_COLS, GRID_ROWS, overlaps } from '../layout/placement';
import type { LayoutItem } from '../store/layoutStore';
import { migrateLayoutState } from '../store/migrations';

const engineMocks = vi.hoisted(() => ({
  exportForBackup: vi.fn(),
  importFromBackup: vi.fn(),
  migrateLegacyLocalWallpaper: vi.fn(),
  list: vi.fn(),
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

const flushPendingMock = vi.hoisted(() => vi.fn<() => Promise<void>>(async () => undefined));

vi.mock('../wallpaper', () => ({ wallpaperEngine: engineMocks }));
vi.mock('./storage', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./storage')>();
  return {
    ...actual,
    default: storageMock.storage,
    flushPending: flushPendingMock,
  };
});
vi.mock('./imageStorage', () => ({ deleteImage: vi.fn() }));

import {
  clearRollbackSnapshot,
  createBackup,
  formatBackupFreshness,
  getLastBackupAt,
  getRollbackSnapshot,
  LAST_BACKUP_AT_KEY,
  MAX_BACKUP_FILE_BYTES,
  mergeShortcutPages,
  normalizeShortcutUrl,
  parseBackup,
  recordLastBackupAt,
  restoreBackup,
  rollbackLastRestore,
  summarizeBackup,
} from './backup';
import { deleteImage } from './imageStorage';
import { LAYOUT_STORAGE_KEY } from './storage';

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

beforeEach(async () => {
  vi.clearAllMocks();
  flushPendingMock.mockReset();
  flushPendingMock.mockResolvedValue(undefined);
  storageMock.values.clear();
  engineMocks.list.mockResolvedValue([]);
  await clearRollbackSnapshot();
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

  it('rejects non-integer or non-numeric formatVersion', () => {
    expect(() => parseBackup(JSON.stringify({ ...v2File(), formatVersion: 1.5 }))).toThrow(
      '备份文件格式无效',
    );
    expect(() => parseBackup(JSON.stringify({ ...v2File(), formatVersion: '2' }))).toThrow(
      '备份文件格式无效',
    );
    expect(() => parseBackup(JSON.stringify({ ...v2File(), formatVersion: null }))).toThrow(
      '备份文件格式无效',
    );
  });

  it('rejects missing layoutStorage or non-array pages', () => {
    const missingLayout = { ...v2File(), layoutStorage: undefined };
    expect(() => parseBackup(JSON.stringify(missingLayout))).toThrow('备份文件缺少布局数据');

    const missingState = { ...v2File(), layoutStorage: { version: 4 } };
    expect(() => parseBackup(JSON.stringify(missingState))).toThrow('备份文件缺少布局数据');

    const nonArrayPages = {
      ...v2File(),
      layoutStorage: { state: { pages: 'not-an-array', currentPage: 0 }, version: 4 },
    };
    expect(() => parseBackup(JSON.stringify(nonArrayPages))).toThrow('备份文件中的页面数据无效');
  });

  it('rejects malformed wallpaperLibrary shapes and non-base64 corrupt dataUrls', () => {
    const nonArrayLocal = { ...v2File(), wallpaperLibrary: { local: 'bad', favorites: [] } };
    expect(() => parseBackup(JSON.stringify(nonArrayLocal))).toThrow('备份文件缺少壁纸数据');

    const nonArrayFavorites = { ...v2File(), wallpaperLibrary: { local: [], favorites: {} } };
    expect(() => parseBackup(JSON.stringify(nonArrayFavorites))).toThrow('备份文件缺少壁纸数据');

    const nonRecordEntry = { ...v2File(), wallpaperLibrary: { local: ['not-an-object'], favorites: [] } };
    expect(() => parseBackup(JSON.stringify(nonRecordEntry))).toThrow('备份文件中的壁纸元数据无效');

    const badPercentEncoding = v2File();
    badPercentEncoding.wallpaperLibrary.local[0].dataUrl = 'data:image/svg+xml,%E0%A4%A';
    expect(() => parseBackup(JSON.stringify(badPercentEncoding))).toThrow('备份文件中的图片数据无效');

    const badLocalWallpaperType = { ...v1File(), localWallpaper: 12345 };
    expect(() => parseBackup(JSON.stringify(badLocalWallpaperType))).toThrow('备份文件中的图片数据无效');

    const stringLocalWallpaper = { ...v1File(), localWallpaper: 'data:image/png;base64,QUJD' };
    expect(parseBackup(JSON.stringify(stringLocalWallpaper)).localWallpaper).toEqual({
      type: 'image/png',
      dataUrl: 'data:image/png;base64,QUJD',
    });
  });

  it('rejects missing or non-integer layoutStorage.version', () => {
    const missing = v2File();
    delete (missing.layoutStorage as { version?: number }).version;
    expect(() => parseBackup(JSON.stringify(missing))).toThrow('备份文件缺少有效的布局版本');

    const floatVersion = { ...v2File(), layoutStorage: { ...v2File().layoutStorage, version: 4.5 } };
    expect(() => parseBackup(JSON.stringify(floatVersion))).toThrow('备份文件缺少有效的布局版本');

    const negativeVersion = { ...v2File(), layoutStorage: { ...v2File().layoutStorage, version: -1 } };
    expect(() => parseBackup(JSON.stringify(negativeVersion))).toThrow('备份文件缺少有效的布局版本');
  });

  it('rejects invalid dataUrl strings in v2 local entries and v1 localWallpaper', () => {
    const badBase64 = v2File();
    badBase64.wallpaperLibrary.local[0].dataUrl = 'data:image/png;base64,!!!invalid!!!';
    expect(() => parseBackup(JSON.stringify(badBase64))).toThrow('备份文件中的图片数据无效');

    const emptyPayload = v2File();
    emptyPayload.wallpaperLibrary.local[0].dataUrl = 'data:image/png;base64,';
    expect(() => parseBackup(JSON.stringify(emptyPayload))).toThrow('备份文件中的图片数据无效');

    const nonDataUrl = v2File();
    nonDataUrl.wallpaperLibrary.local[0].dataUrl = 'https://example.com/image.png';
    expect(() => parseBackup(JSON.stringify(nonDataUrl))).toThrow('备份文件中的图片数据无效');

    const badV1 = v1File();
    badV1.localWallpaper.dataUrl = 'data:image/png;base64,%%%';
    expect(() => parseBackup(JSON.stringify(badV1))).toThrow('备份文件中的图片数据无效');
  });

  it('rejects malformed WallpaperMeta entries and normalizes valid entries safely', () => {
    const missingLastShownAt = v2File();
    delete (missingLastShownAt.wallpaperLibrary.local[0].meta as Partial<WallpaperMeta>).lastShownAt;
    expect(() => parseBackup(JSON.stringify(missingLastShownAt))).toThrow('备份文件中的壁纸元数据无效');

    const badOrigin = v2File();
    (badOrigin.wallpaperLibrary.favorites[0] as unknown as { origin: string }).origin = 'unknown';
    expect(() => parseBackup(JSON.stringify(badOrigin))).toThrow('备份文件中的壁纸元数据无效');

    const badBoolean = v2File();
    (badBoolean.wallpaperLibrary.favorites[0] as unknown as { favorite: string }).favorite = 'yes';
    expect(() => parseBackup(JSON.stringify(badBoolean))).toThrow('备份文件中的壁纸元数据无效');

    const withExtraFields = v2File();
    Object.assign(withExtraFields.wallpaperLibrary.local[0].meta, {
      title: 'Valid Title',
      width: 1920,
      height: 'not-a-number',
      unexpectedField: 'should-be-stripped',
    });
    const parsed = parseBackup(JSON.stringify(withExtraFields));
    expect(parsed.wallpaperLibrary.local[0].meta).toEqual({
      id: 'local:1',
      origin: 'local',
      sourceKey: 'local',
      title: 'Valid Title',
      width: 1920,
      addedAt: 1,
      lastShownAt: 0,
      favorite: false,
      banned: false,
      hasBlob: true,
    });
  });

  it('restricts wallpaper data URLs to safe raster MIME types in both v1 and v2 backups', () => {
    for (const mime of ['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/avif']) {
      const validV2 = v2File();
      validV2.wallpaperLibrary.local[0].dataUrl = `data:${mime};base64,QUJD`;
      expect(parseBackup(JSON.stringify(validV2)).wallpaperLibrary.local[0].dataUrl).toBe(
        `data:${mime};base64,QUJD`,
      );

      const validV1 = v1File();
      validV1.localWallpaper = { type: 'text/html', dataUrl: `data:${mime};base64,QUJD` };
      const parsedV1 = parseBackup(JSON.stringify(validV1));
      expect(parsedV1.localWallpaper).toEqual({
        type: mime,
        dataUrl: `data:${mime};base64,QUJD`,
      });
    }

    for (const unsafeUrl of [
      'data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==',
      'data:image/svg+xml;base64,PHN2ZyBvbmxvYWQ9YWxlcnQoMSk+PC9zdmc+',
      'data:text/html,<script>alert(1)</script>',
      'data:application/javascript;base64,YWxlcnQoMSk=',
    ]) {
      const badV2 = v2File();
      badV2.wallpaperLibrary.local[0].dataUrl = unsafeUrl;
      expect(() => parseBackup(JSON.stringify(badV2))).toThrow('备份文件中的图片数据无效');

      const badV1 = v1File();
      badV1.localWallpaper.dataUrl = unsafeUrl;
      expect(() => parseBackup(JSON.stringify(badV1))).toThrow('备份文件中的图片数据无效');

      const badV1Str = { ...v1File(), localWallpaper: unsafeUrl };
      expect(() => parseBackup(JSON.stringify(badV1Str))).toThrow('备份文件中的图片数据无效');
    }
  });

  it('strips store action keys and unknown keys from layoutStorage.state and sanitizes WallpaperMeta URLs', () => {
    const crafted = v2File();
    Object.assign(crafted.layoutStorage.state, {
      getVisibleLayout: 'pwned',
      addItem: 'pwned',
      setHydrated: false,
      unknownKey: { evil: true },
    });
    Object.assign(crafted.wallpaperLibrary.favorites[0], {
      pageUrl: 'javascript:alert(1)',
      downloadUrl: 'https://bing.com/wallpaper.jpg',
      downloadLocation: 'data:text/html,evil',
      mimeType: 'image/svg+xml',
    });

    const parsed = parseBackup(JSON.stringify(crafted));
    expect(parsed.layoutStorage.state).not.toHaveProperty('getVisibleLayout');
    expect(parsed.layoutStorage.state).not.toHaveProperty('addItem');
    expect(parsed.layoutStorage.state).not.toHaveProperty('setHydrated');
    expect(parsed.layoutStorage.state).not.toHaveProperty('unknownKey');

    const fav = parsed.wallpaperLibrary.favorites[0];
    expect(fav.pageUrl).toBeUndefined();
    expect(fav.downloadUrl).toBe('https://bing.com/wallpaper.jpg');
    expect(fav.downloadLocation).toBeUndefined();
    expect(fav.mimeType).toBeUndefined();
  });

  it('rejects backup JSON payloads exceeding MAX_BACKUP_FILE_BYTES', () => {
    const oversized = 'a'.repeat(MAX_BACKUP_FILE_BYTES + 1);
    expect(() => parseBackup(oversized)).toThrow('备份文件过大（最大支持 100 MB）');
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

  it('counts both top-level shortcuts and nested folder shortcuts across pages', () => {
    const base = v2File();
    const file = {
      ...base,
      layoutStorage: {
        ...base.layoutStorage,
        state: {
          ...base.layoutStorage.state,
          pages: [
            [
              { i: 'clock', x: 0, y: 0, w: 2, h: 2, type: 'clock', pinned: true },
              { i: 'sc-1', x: 2, y: 0, w: 1, h: 1, type: 'shortcut', pinned: false },
              {
                i: 'folder-1',
                x: 3,
                y: 0,
                w: 1,
                h: 1,
                type: 'folder',
                pinned: false,
                data: {
                  title: '开发',
                  items: [
                    { id: 'f-1', title: 'GitHub', url: 'https://github.com' },
                    { id: 'f-2', title: 'MDN', url: 'https://developer.mozilla.org' },
                  ],
                },
              },
            ],
            [
              { i: 'sc-2', x: 0, y: 0, w: 1, h: 1, type: 'shortcut', pinned: false },
              {
                i: 'folder-2',
                x: 1,
                y: 0,
                w: 1,
                h: 1,
                type: 'folder',
                pinned: false,
                data: {
                  title: '工具',
                  items: [{ id: 'f-3', title: 'Vite', url: 'https://vite.dev' }],
                },
              },
            ],
          ],
        },
      },
    };

    const summary = summarizeBackup(parseBackup(JSON.stringify(file)));
    expect(summary).toMatchObject({
      pageCount: 2,
      shortcutCount: 5,
      localImageCount: 2,
      favoriteCount: 1,
    });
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

  it('uses fallbackEnvelope and strips cache fields when persisted storage is empty', async () => {
    engineMocks.exportForBackup.mockResolvedValueOnce({ local: [], favorites: [] });

    const backup = await createBackup(() => ({
      state: {
        pages: [[{ i: 'sc-live', x: 2, y: 0, w: 1, h: 1, type: 'shortcut' }]],
        currentPage: 0,
        bingCache: [{ startdate: '20260101' }],
        unsplashCache: [{ id: 'u1' }],
      },
      version: 6,
    }));

    expect(backup.layoutStorage).toEqual({
      state: {
        pages: [[{ i: 'sc-live', x: 2, y: 0, w: 1, h: 1, type: 'shortcut' }]],
        currentPage: 0,
      },
      version: 6,
    });
  });
});

describe('restoreBackup', () => {
  it('W-22 imports a v1 backup with localWallpaper via importFromBackup(replace) and clears the legacy key', async () => {
    const backup = parseBackup(JSON.stringify(v1File()));

    await restoreBackup(backup);

    expect(engineMocks.migrateLegacyLocalWallpaper).not.toHaveBeenCalled();
    expect(engineMocks.importFromBackup).toHaveBeenCalledTimes(1);
    const [library, opts] = engineMocks.importFromBackup.mock.calls[0];
    expect(opts).toEqual({ replace: true });
    expect(library.favorites).toEqual([]);
    expect(library.local).toHaveLength(1);
    expect(library.local[0].dataUrl).toBe('data:image/png;base64,QUJD');
    expect(library.local[0].meta).toMatchObject({
      origin: 'local',
      sourceKey: 'local',
      mimeType: 'image/png',
      lastShownAt: 0,
      favorite: false,
      banned: false,
      hasBlob: true,
    });
    expect(library.local[0].meta.id).toMatch(/^local:/);
    expect(deleteImage).toHaveBeenCalledWith('local-wallpaper');
    expect(storageMock.values.get(LAYOUT_STORAGE_KEY)).toContain('"version":3');
  });

  it('replaces existing wallpapers and favorites when restoring a v1 backup without localWallpaper', async () => {
    const backup = parseBackup(JSON.stringify({ ...v1File(), localWallpaper: null }));

    await restoreBackup(backup);

    expect(engineMocks.importFromBackup).toHaveBeenCalledWith(
      { local: [], favorites: [] },
      { replace: true },
    );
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

  it('propagates storage flush errors during restore', async () => {
    flushPendingMock.mockRejectedValueOnce(new Error('storage quota exceeded'));
    const backup = parseBackup(JSON.stringify(v2File()));

    await expect(restoreBackup(backup)).rejects.toThrow('storage quota exceeded');
  });

  it('leaves LAYOUT_STORAGE_KEY unchanged when wallpaper decoding/import fails during restore', async () => {
    const existingRaw = JSON.stringify({
      state: {
        pages: [[{ i: 'sc-keep', x: 2, y: 2, w: 1, h: 1, type: 'shortcut', data: { title: 'Keep', url: 'https://keep.example' } }]],
        currentPage: 0,
      },
      version: 5,
    });
    storageMock.values.set(LAYOUT_STORAGE_KEY, existingRaw);

    engineMocks.importFromBackup.mockRejectedValueOnce(new Error('图片数据格式无效'));
    const corruptV2 = parseBackup(JSON.stringify(v2File()));
    corruptV2.wallpaperLibrary.local[0].dataUrl = 'data:image/png;base64,!!!invalid!!!';

    await expect(restoreBackup(corruptV2, { saveSnapshot: false })).rejects.toThrow('图片数据格式无效');
    expect(storageMock.values.get(LAYOUT_STORAGE_KEY)).toBe(existingRaw);

    engineMocks.importFromBackup.mockRejectedValueOnce(new Error('图片数据格式无效'));
    const corruptV1 = parseBackup(JSON.stringify(v1File()));
    corruptV1.localWallpaper = { type: 'image/png', dataUrl: 'not-a-data-url' };

    await expect(restoreBackup(corruptV1, { saveSnapshot: false })).rejects.toThrow('图片数据格式无效');
    expect(storageMock.values.get(LAYOUT_STORAGE_KEY)).toBe(existingRaw);
  });

  it('rejects invalid layoutStorage.version in restoreBackup without mutating LAYOUT_STORAGE_KEY', async () => {
    const existingRaw = JSON.stringify({ state: { pages: [[]], currentPage: 0 }, version: 5 });
    storageMock.values.set(LAYOUT_STORAGE_KEY, existingRaw);

    const invalidVersionBackup = parseBackup(JSON.stringify(v2File()));
    invalidVersionBackup.layoutStorage.version = -1;

    await expect(restoreBackup(invalidVersionBackup, { saveSnapshot: false })).rejects.toThrow(
      '备份文件缺少有效的布局版本',
    );
    expect(engineMocks.importFromBackup).not.toHaveBeenCalled();
    expect(storageMock.values.get(LAYOUT_STORAGE_KEY)).toBe(existingRaw);
  });

  it('round-trips productivity state (dailyFocus, todos, notes, pomodoro) through JSON v2 backup and restore', async () => {
    engineMocks.exportForBackup.mockResolvedValueOnce({ local: [], favorites: [] });
    const productivityState = {
      dailyFocus: '上线效率面板',
      dailyFocusCompleted: false,
      todos: [{ id: 'todo-1', text: '补充测试', completed: true, createdAt: 1700000000000 }],
      notes: '- [ ] 核对设置页间距\n- [x] 完成番茄钟逻辑',
      pomodoro: {
        phase: 'focus',
        status: 'paused',
        remainingMs: 900_000,
        endAt: null,
        focusLabel: '代码走查',
        completedToday: 2,
        completedDate: '2026-12-29',
        cycleCount: 2,
        history: {
          '2026-12-28': { count: 1, minutes: 25 },
          '2026-12-29': { count: 2, minutes: 50 },
        },
      },
    };
    const storedEnvelope = {
      state: {
        pages: [[{ i: 'clock', x: 2, y: 0, w: 2, h: 2, type: 'clock', pinned: true }]],
        currentPage: 0,
        productivity: productivityState,
      },
      version: 5,
    };
    storageMock.values.set(LAYOUT_STORAGE_KEY, JSON.stringify(storedEnvelope));

    const exported = await createBackup(() => ({ state: {}, version: 5 }));
    const serialized = JSON.stringify(exported);

    storageMock.values.clear();
    const parsed = parseBackup(serialized);
    await restoreBackup(parsed);

    const restoredRaw = storageMock.values.get(LAYOUT_STORAGE_KEY);
    expect(restoredRaw).toBeTruthy();
    const restored = JSON.parse(restoredRaw!);
    expect(restored.state.productivity).toEqual(productivityState);

    // Legacy v5 backup missing pomodoro.history imports cleanly with history defaulted to {}
    const legacyBackup = parseBackup(
      JSON.stringify({
        ...exported,
        layoutStorage: {
          version: 5,
          state: {
            pages: [[{ i: 'clock', x: 2, y: 0, w: 2, h: 2, type: 'clock', pinned: true }]],
            currentPage: 0,
            productivity: {
              ...productivityState,
              pomodoro: {
                phase: 'focus',
                status: 'idle',
                remainingMs: 1_500_000,
                endAt: null,
                focusLabel: '',
                completedToday: 1,
                completedDate: '2026-12-29',
                cycleCount: 1,
              },
            },
          },
        },
      }),
    );
    await restoreBackup(legacyBackup);
    const legacyRestored = JSON.parse(storageMock.values.get(LAYOUT_STORAGE_KEY)!);
    const rehydrated = migrateLayoutState(legacyRestored.state, legacyRestored.version);
    expect(
      (rehydrated.productivity as { pomodoro: { history: Record<string, unknown> } }).pomodoro
        .history,
    ).toEqual({});
  });
});

describe('backup freshness', () => {
  it('formats relative time labels matching DESIGN §5.6', () => {
    const now = Date.parse('2026-12-29T12:00:00.000Z');
    expect(formatBackupFreshness(null, now)).toBe('尚未备份');
    expect(formatBackupFreshness('', now)).toBe('尚未备份');
    expect(formatBackupFreshness('not-a-date', now)).toBe('尚未备份');
    expect(formatBackupFreshness('2026-12-29T11:59:40.000Z', now)).toBe('刚刚');
    expect(formatBackupFreshness('2026-12-29T11:45:00.000Z', now)).toBe('15 分钟前');
    expect(formatBackupFreshness('2026-12-29T09:00:00.000Z', now)).toBe('3 小时前');
    expect(formatBackupFreshness('2026-12-26T12:00:00.000Z', now)).toBe('3 天前');
  });

  it('persists and reads lastBackupAt in storage', async () => {
    expect(await getLastBackupAt()).toBeNull();
    const iso = '2026-12-29T10:30:00.000Z';
    await recordLastBackupAt(iso);
    expect(storageMock.values.get(LAST_BACKUP_AT_KEY)).toBe(iso);
    expect(flushPendingMock).toHaveBeenCalled();
    expect(await getLastBackupAt()).toBe(iso);
  });
});

describe('config-only JSON export', () => {
  it('omits local wallpaper blobs while keeping favorites and round-tripping through parseBackup', async () => {
    const favMeta = meta('bing:20261229', { origin: 'bing', sourceKey: 'bing', favorite: true });
    engineMocks.list.mockResolvedValueOnce([meta('local:1', { favorite: true }), favMeta]);
    storageMock.values.set(
      LAYOUT_STORAGE_KEY,
      JSON.stringify({
        state: {
          pages: [
            [
              {
                i: 'sc-1',
                x: 2,
                y: 2,
                w: 1,
                h: 1,
                type: 'shortcut',
                data: { title: 'GitHub', url: 'https://github.com' },
              },
            ],
          ],
          currentPage: 0,
        },
        version: 5,
      }),
    );

    const backup = await createBackup(() => ({ state: {}, version: 5 }), {
      includeLocalWallpapers: false,
    });

    expect(backup.wallpaperLibrary.local).toEqual([]);
    expect(backup.wallpaperLibrary.favorites).toEqual([favMeta]);
    expect(engineMocks.exportForBackup).not.toHaveBeenCalled();

    const parsed = parseBackup(JSON.stringify(backup));
    expect(summarizeBackup(parsed)).toMatchObject({
      pageCount: 1,
      shortcutCount: 1,
      localImageCount: 0,
      favoriteCount: 1,
    });
  });
});

describe('mergeShortcutPages and merge restore', () => {
  it('normalizes URLs consistently for deduplication', () => {
    expect(normalizeShortcutUrl('https://GitHub.com/')).toBe('https://github.com');
    expect(normalizeShortcutUrl('github.com')).toBe('https://github.com');
    expect(normalizeShortcutUrl('https://example.com:443/docs///')).toBe('https://example.com/docs');
    expect(normalizeShortcutUrl('   ')).toBeNull();
  });

  it('deduplicates top-level shortcuts and folder items by ID and normalized URL and places new items without overlap', () => {
    const currentPages: LayoutItem[][] = [
      [
        { i: 'clock', x: 0, y: 0, w: 2, h: 2, type: 'clock', pinned: true },
        {
          i: 'sc-gh',
          x: 2,
          y: 0,
          w: 1,
          h: 1,
          type: 'shortcut',
          data: { title: 'GitHub', url: 'https://github.com/' },
        },
        {
          i: 'folder-dev',
          x: 3,
          y: 0,
          w: 1,
          h: 1,
          type: 'folder',
          data: {
            title: '开发',
            items: [{ id: 'f-mdn', title: 'MDN', url: 'https://developer.mozilla.org' }],
          },
        },
      ],
    ];

    const incomingPages: LayoutItem[][] = [
      [
        { i: 'weather', x: 2, y: 0, w: 2, h: 2, type: 'weather' }, // widget ignored in merge
        {
          i: 'sc-gh-dup-url',
          x: 2,
          y: 0,
          w: 1,
          h: 1,
          type: 'shortcut',
          data: { title: 'GitHub 2', url: 'https://GITHUB.com' },
        },
        {
          i: 'sc-gh',
          x: 4,
          y: 0,
          w: 1,
          h: 1,
          type: 'shortcut',
          data: { title: 'Same ID', url: 'https://different.example' },
        },
        {
          i: 'sc-vite',
          x: 0,
          y: 0, // collides with pinned clock -> must move to a free cell
          w: 1,
          h: 1,
          type: 'shortcut',
          data: { title: 'Vite', url: 'https://vite.dev' },
        },
        {
          i: 'folder-dev',
          x: 3,
          y: 0,
          w: 1,
          h: 1,
          type: 'folder',
          data: {
            title: '开发',
            items: [
              { id: 'f-mdn-dup', title: 'MDN', url: 'https://developer.mozilla.org/' },
              { id: 'f-ts', title: 'TypeScript', url: 'https://www.typescriptlang.org' },
            ],
          },
        },
        {
          i: 'folder-news',
          x: 0,
          y: 0,
          w: 1,
          h: 1,
          type: 'folder',
          data: {
            title: '资讯',
            items: [{ id: 'f-hn', title: 'HN', url: 'https://news.ycombinator.com' }],
          },
        },
      ],
    ];

    const { pages, summary } = mergeShortcutPages(currentPages, incomingPages);
    expect(summary).toEqual({
      addedShortcuts: 1,
      addedFolders: 1,
      addedFolderItems: 2,
      skippedDuplicates: 3,
      skippedFull: 0,
    });

    // Existing widget is preserved; incoming widget was not added
    expect(pages[0].some((item) => item.i === 'clock')).toBe(true);
    expect(pages[0].some((item) => item.i === 'weather')).toBe(false);

    // Existing folder gained only the non-duplicate child
    const devFolder = pages[0].find((item) => item.i === 'folder-dev');
    expect(devFolder?.data?.items?.map((child) => child.id)).toEqual(['f-mdn', 'f-ts']);

    // Every item fits inside 16x8 and no two items overlap
    for (const page of pages) {
      for (let i = 0; i < page.length; i += 1) {
        expect(fitsInGrid(page[i], { cols: GRID_COLS, rows: GRID_ROWS })).toBe(true);
        for (let j = i + 1; j < page.length; j += 1) {
          expect(overlaps(page[i], page[j])).toBe(false);
        }
      }
    }
  });

  it('respects the 5-page limit when merging into full pages', () => {
    const fullPage = (prefix: string): LayoutItem[] => {
      const items: LayoutItem[] = [];
      for (let y = 0; y < GRID_ROWS; y += 1) {
        for (let x = 0; x < GRID_COLS; x += 1) {
          items.push({
            i: `${prefix}-${x}-${y}`,
            x,
            y,
            w: 1,
            h: 1,
            type: 'shortcut',
            data: { title: `${prefix}${x}${y}`, url: `https://${prefix}-${x}-${y}.example` },
          });
        }
      }
      return items;
    };

    const currentPages = [fullPage('p0'), fullPage('p1'), fullPage('p2'), fullPage('p3'), fullPage('p4')];
    const incomingPages: LayoutItem[][] = [
      [
        {
          i: 'sc-overflow',
          x: 0,
          y: 0,
          w: 1,
          h: 1,
          type: 'shortcut',
          data: { title: 'Overflow', url: 'https://overflow.example' },
        },
      ],
    ];

    const { pages, summary } = mergeShortcutPages(currentPages, incomingPages);
    expect(pages).toHaveLength(5);
    expect(summary.addedShortcuts).toBe(0);
    expect(summary.skippedFull).toBe(1);
  });

  it('preserves existing settings and local wallpapers when restoring in merge mode', async () => {
    storageMock.values.set(
      LAYOUT_STORAGE_KEY,
      JSON.stringify({
        state: {
          pages: [
            [
              {
                i: 'sc-existing',
                x: 2,
                y: 2,
                w: 1,
                h: 1,
                type: 'shortcut',
                data: { title: 'Existing', url: 'https://existing.example' },
              },
            ],
          ],
          currentPage: 0,
          general: { searchEngine: 'bing', customSearchTemplate: '', openInNewTab: false },
          wallpaper: { source: 'local', colorId: 'midnight' },
        },
        version: 5,
      }),
    );

    const incoming = parseBackup(
      JSON.stringify({
        ...v2File(),
        layoutStorage: {
          state: {
            pages: [
              [
                {
                  i: 'sc-added',
                  x: 2,
                  y: 2,
                  w: 1,
                  h: 1,
                  type: 'shortcut',
                  data: { title: 'Added', url: 'https://added.example' },
                },
              ],
            ],
            currentPage: 0,
            general: { searchEngine: 'google', customSearchTemplate: '', openInNewTab: true },
            wallpaper: { source: 'bing' },
          },
          version: 5,
        },
      }),
    );

    const summary = await restoreBackup(incoming, { mode: 'merge' });
    expect(summary?.addedShortcuts).toBe(1);
    expect(engineMocks.importFromBackup).toHaveBeenCalledWith(
      { local: [], favorites: [] },
      { replace: false },
    );

    const stored = JSON.parse(storageMock.values.get(LAYOUT_STORAGE_KEY)!);
    expect(stored.state.general.searchEngine).toBe('bing');
    expect(stored.state.wallpaper.source).toBe('local');
    expect(stored.state.pages[0].map((item: LayoutItem) => item.i).sort()).toEqual([
      'sc-added',
      'sc-existing',
    ]);
  });
});

describe('selective overwrite and rollback snapshot', () => {
  it('restores only selected slices and calls importFromBackup with replace:false when wallpapers are unchecked', async () => {
    storageMock.values.set(
      LAYOUT_STORAGE_KEY,
      JSON.stringify({
        state: {
          pages: [[{ i: 'sc-keep', x: 2, y: 2, w: 1, h: 1, type: 'shortcut', data: { title: 'Keep', url: 'https://keep.example' } }]],
          currentPage: 0,
          general: { searchEngine: 'bing', customSearchTemplate: '', openInNewTab: false },
          wallpaper: { source: 'local' },
        },
        version: 5,
      }),
    );

    const incoming = parseBackup(
      JSON.stringify({
        ...v2File(),
        layoutStorage: {
          state: {
            pages: [[{ i: 'sc-replaced', x: 2, y: 2, w: 1, h: 1, type: 'shortcut', data: { title: 'Replaced', url: 'https://replaced.example' } }]],
            currentPage: 0,
            general: { searchEngine: 'duckduckgo', customSearchTemplate: '', openInNewTab: true },
            wallpaper: { source: 'color', colorId: 'mist' },
          },
          version: 5,
        },
      }),
    );

    await restoreBackup(incoming, {
      mode: 'overwrite',
      scope: { layout: false, settings: true, wallpapers: false },
    });

    expect(engineMocks.importFromBackup).toHaveBeenCalledWith(
      { local: [], favorites: [] },
      { replace: false },
    );
    const stored = JSON.parse(storageMock.values.get(LAYOUT_STORAGE_KEY)!);
    expect(stored.state.pages[0][0].i).toBe('sc-keep');
    expect(stored.state.general.searchEngine).toBe('duckduckgo');
    expect(stored.state.wallpaper.source).toBe('local');
  });

  it('saves a bounded pre-restore snapshot in IndexedDB and restores it via rollbackLastRestore', async () => {
    const originalLibrary = {
      local: [{ meta: meta('local:orig'), dataUrl: 'data:image/png;base64,QUJD' }],
      favorites: [],
    };
    engineMocks.exportForBackup.mockResolvedValue(originalLibrary);

    storageMock.values.set(
      LAYOUT_STORAGE_KEY,
      JSON.stringify({
        state: {
          pages: [[{ i: 'sc-original', x: 2, y: 2, w: 1, h: 1, type: 'shortcut', data: { title: 'Orig', url: 'https://orig.example' } }]],
          currentPage: 0,
          general: { searchEngine: 'bing', customSearchTemplate: '', openInNewTab: false },
        },
        version: 5,
      }),
    );

    const incoming = parseBackup(JSON.stringify(v2File()));
    await restoreBackup(incoming, { mode: 'overwrite' });

    const snapshot = await getRollbackSnapshot();
    expect(snapshot).not.toBeNull();
    expect(snapshot?.mode).toBe('overwrite');
    expect(snapshot?.backup.wallpaperLibrary).toEqual(originalLibrary);

    engineMocks.importFromBackup.mockClear();
    const rolledBack = await rollbackLastRestore();
    expect(rolledBack).toBe(true);
    expect(engineMocks.importFromBackup).toHaveBeenCalledWith(originalLibrary, { replace: true });

    const restored = JSON.parse(storageMock.values.get(LAYOUT_STORAGE_KEY)!);
    expect(restored.state.pages[0][0].i).toBe('sc-original');
    expect(restored.state.general.searchEngine).toBe('bing');

    // Snapshot is cleared after rollback
    expect(await getRollbackSnapshot()).toBeNull();
    expect(await rollbackLastRestore()).toBe(false);
  });

  it('preserves customSearchEngines across backup export and restore', async () => {
    engineMocks.exportForBackup.mockResolvedValue({ local: [], favorites: [] });

    const customEngines = [
      { id: 'gh', name: 'GitHub', keyword: 'gh', template: 'https://github.com/search?q=%s' },
      { id: 'bili', name: 'Bilibili', keyword: 'bili', template: 'https://search.bilibili.com/all?keyword=%s' },
    ];
    storageMock.values.set(
      LAYOUT_STORAGE_KEY,
      JSON.stringify({
        state: {
          pages: [[{ i: 'search', x: 4, y: 2, w: 8, h: 1, type: 'search', pinned: true }]],
          currentPage: 0,
          general: {
            searchEngine: 'google',
            customSearchTemplate: 'https://www.google.com/search?q=%s',
            customSearchEngines: customEngines,
            openInNewTab: true,
          },
        },
        version: 5,
      }),
    );

    const exported = await createBackup(() => ({ state: { pages: [[]] }, version: 5 }));
    const parsed = parseBackup(JSON.stringify(exported));

    storageMock.values.clear();
    await restoreBackup(parsed, { mode: 'overwrite', saveSnapshot: false });

    const restored = JSON.parse(storageMock.values.get(LAYOUT_STORAGE_KEY)!);
    expect(restored.state.general.customSearchEngines).toEqual(customEngines);
  });

  it('preserves pageMeta across full and selective layout restores and pads overflow pages in merge mode', async () => {
    engineMocks.exportForBackup.mockResolvedValue({ local: [], favorites: [] });

    const pageMeta = [
      { name: '主页', icon: { type: 'lucide' as const, name: 'home' as const } },
      { name: '工作', icon: { type: 'lucide' as const, name: 'briefcase' as const } },
    ];
    storageMock.values.set(
      LAYOUT_STORAGE_KEY,
      JSON.stringify({
        state: {
          pages: [
            [{ i: 'sc-1', x: 2, y: 2, w: 1, h: 1, type: 'shortcut', data: { title: 'Home', url: 'https://home.test' } }],
            [{ i: 'sc-2', x: 2, y: 2, w: 1, h: 1, type: 'shortcut', data: { title: 'Work', url: 'https://work.test' } }],
          ],
          pageMeta,
          appearance: { labelStyle: 'auto', showLabels: true, iconSize: 'md', pageSwitcherPosition: 'top' },
        },
        version: 5,
      }),
    );

    const exported = await createBackup(() => ({ state: { pages: [[]] }, version: 5 }));
    const parsed = parseBackup(JSON.stringify(exported));

    // 1. Selective layout-only restore copies pageMeta without overwriting settings
    storageMock.values.set(
      LAYOUT_STORAGE_KEY,
      JSON.stringify({
        state: {
          pages: [[]],
          pageMeta: [{ name: '旧主页' }],
          appearance: { labelStyle: 'dark', showLabels: false, iconSize: 'sm', pageSwitcherPosition: 'bottom' },
        },
        version: 5,
      }),
    );
    await restoreBackup(parsed, {
      mode: 'overwrite',
      scope: { layout: true, settings: false, wallpapers: false },
      saveSnapshot: false,
    });
    const afterLayoutOnly = JSON.parse(storageMock.values.get(LAYOUT_STORAGE_KEY)!);
    expect(afterLayoutOnly.state.pageMeta).toEqual(pageMeta);
    expect(afterLayoutOnly.state.appearance.labelStyle).toBe('dark');

    // 2. Merge mode keeps existing pageMeta and pads overflow pages when current page is full
    const fullPage: LayoutItem[] = [];
    for (let y = 0; y < GRID_ROWS; y += 1) {
      for (let x = 0; x < GRID_COLS; x += 1) {
        fullPage.push({
          i: `fill-${x}-${y}`,
          x,
          y,
          w: 1,
          h: 1,
          type: 'shortcut',
          data: { title: `F${x}${y}`, url: `https://fill-${x}-${y}.test` },
        });
      }
    }
    storageMock.values.set(
      LAYOUT_STORAGE_KEY,
      JSON.stringify({
        state: {
          pages: [fullPage],
          pageMeta: [{ name: '本地主屏', icon: { type: 'emoji', value: '🏠' } }],
        },
        version: 5,
      }),
    );
    await restoreBackup(parsed, { mode: 'merge', saveSnapshot: false });
    const afterMerge = JSON.parse(storageMock.values.get(LAYOUT_STORAGE_KEY)!);
    expect(afterMerge.state.pages).toHaveLength(2);
    expect(afterMerge.state.pageMeta).toEqual([
      { name: '本地主屏', icon: { type: 'emoji', value: '🏠' } },
      { name: '' },
    ]);
  });

  it('preserves custom iconMode, iconText, iconBgColor, and iconEmoji across overwrite, selective, and merge restores', async () => {
    engineMocks.exportForBackup.mockResolvedValue({ local: [], favorites: [] });

    const richPages: LayoutItem[][] = [
      [
        {
          i: 'sc-badge',
          x: 2,
          y: 2,
          w: 1,
          h: 1,
          type: 'shortcut',
          data: {
            title: 'Build CI',
            url: 'https://ci.example.com',
            iconMode: 'text',
            iconText: 'CI',
            iconBgColor: 'emerald',
          },
        },
        {
          i: 'folder-rich',
          x: 3,
          y: 2,
          w: 1,
          h: 1,
          type: 'folder',
          data: {
            title: '工具',
            items: [
              {
                id: 'f-emoji',
                title: 'Reading',
                url: 'https://read.example.com',
                iconMode: 'emoji',
                iconEmoji: '📚',
                iconBgColor: 'amber',
              },
              {
                id: 'f-badge',
                title: 'Deploy',
                url: 'https://deploy.example.com',
                iconMode: 'text',
                iconText: 'OPS',
                iconBgColor: 'rose',
              },
            ],
          },
        },
      ],
    ];

    storageMock.values.set(
      LAYOUT_STORAGE_KEY,
      JSON.stringify({
        state: { pages: richPages, currentPage: 0 },
        version: 5,
      }),
    );

    const exported = await createBackup(() => ({ state: { pages: [[]] }, version: 5 }));
    const parsed = parseBackup(JSON.stringify(exported));

    // 1) Full overwrite restore
    storageMock.values.clear();
    await restoreBackup(parsed, { mode: 'overwrite', saveSnapshot: false });
    const overwriteStored = JSON.parse(storageMock.values.get(LAYOUT_STORAGE_KEY)!);
    expect(overwriteStored.state.pages[0][0].data).toMatchObject({
      iconMode: 'text',
      iconText: 'CI',
      iconBgColor: 'emerald',
    });
    expect(overwriteStored.state.pages[0][1].data.items[0]).toMatchObject({
      iconMode: 'emoji',
      iconEmoji: '📚',
      iconBgColor: 'amber',
    });

    // 2) Selective overwrite restore (layout only)
    storageMock.values.set(
      LAYOUT_STORAGE_KEY,
      JSON.stringify({
        state: {
          pages: [[]],
          currentPage: 0,
          general: { searchEngine: 'bing', customSearchTemplate: '', openInNewTab: false },
        },
        version: 5,
      }),
    );
    await restoreBackup(parsed, {
      mode: 'overwrite',
      scope: { layout: true, settings: false, wallpapers: false },
      saveSnapshot: false,
    });
    const selectiveStored = JSON.parse(storageMock.values.get(LAYOUT_STORAGE_KEY)!);
    expect(selectiveStored.state.pages[0][0].data).toMatchObject({
      iconMode: 'text',
      iconText: 'CI',
      iconBgColor: 'emerald',
    });
    expect(selectiveStored.state.pages[0][1].data.items[1]).toMatchObject({
      iconMode: 'text',
      iconText: 'OPS',
      iconBgColor: 'rose',
    });

    // 3) Merge restore into existing page
    const { pages: mergedPages } = mergeShortcutPages(
      [
        [
          {
            i: 'sc-existing',
            x: 0,
            y: 0,
            w: 1,
            h: 1,
            type: 'shortcut',
            data: { title: 'Home', url: 'https://home.example.com', iconMode: 'letter' },
          },
        ],
      ],
      richPages,
    );
    const mergedBadge = mergedPages[0].find((item) => item.i === 'sc-badge');
    const mergedFolder = mergedPages[0].find((item) => item.i === 'folder-rich');
    expect(mergedBadge?.data).toMatchObject({
      iconMode: 'text',
      iconText: 'CI',
      iconBgColor: 'emerald',
    });
    expect(mergedFolder?.data?.items).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: 'f-emoji',
          iconMode: 'emoji',
          iconEmoji: '📚',
          iconBgColor: 'amber',
        }),
        expect.objectContaining({
          id: 'f-badge',
          iconMode: 'text',
          iconText: 'OPS',
          iconBgColor: 'rose',
        }),
      ]),
    );
  });

  it('round-trips countdown widgets, variants, and events across export, overwrite restore, and merge clone', async () => {
    const countdownEvents = [
      {
        id: 'cd-1',
        title: '期末考试',
        targetDate: '2026-06-20',
        mode: 'countdown' as const,
        repeatYearly: false,
        emoji: '🎓',
        accentColor: 'indigo' as const,
        createdAt: '2026-06-01',
      },
      {
        id: 'cd-2',
        title: '结婚纪念日',
        targetDate: '2024-05-20',
        mode: 'anniversary' as const,
        repeatYearly: true,
        emoji: '💍',
        accentColor: 'rose' as const,
        createdAt: '2024-05-20',
      },
    ];

    const pages: LayoutItem[][] = [
      [
        {
          i: 'countdown-main',
          x: 2,
          y: 2,
          w: 4,
          h: 2,
          type: 'countdown',
          data: {
            variant: 'list',
            countdownEvents,
          },
        },
      ],
    ];

    storageMock.values.set(
      LAYOUT_STORAGE_KEY,
      JSON.stringify({
        state: { pages, currentPage: 0 },
        version: 5,
      }),
    );

    const exported = await createBackup(() => ({ state: { pages: [[]], currentPage: 0 }, version: 5 }));
    const parsed = parseBackup(JSON.stringify(exported));

    // Clear storage and overwrite-restore from parsed backup
    storageMock.values.clear();
    await restoreBackup(parsed, { mode: 'overwrite', saveSnapshot: false });

    const restoredRaw = storageMock.values.get(LAYOUT_STORAGE_KEY);
    expect(restoredRaw).toBeTruthy();
    const restored = JSON.parse(restoredRaw!);
    const restoredCountdown = restored.state.pages[0].find(
      (item: LayoutItem) => item.i === 'countdown-main',
    );
    expect(restoredCountdown).toMatchObject({
      i: 'countdown-main',
      w: 4,
      h: 2,
      type: 'countdown',
      data: {
        variant: 'list',
        countdownEvents,
      },
    });

    // Verify mergeShortcutPages deep-clones countdownEvents (mutating output does not mutate input)
    const { pages: mergedPages } = mergeShortcutPages(pages, [[]]);
    const clonedEvent = mergedPages[0][0].data?.countdownEvents?.[0];
    expect(clonedEvent).toEqual(countdownEvents[0]);
    if (clonedEvent) {
      clonedEvent.title = '被修改的标题';
    }
    expect(countdownEvents[0].title).toBe('期末考试');
  });

  it('falls back to fallbackEnvelope when persisted layout storage contains corrupt JSON during createBackup', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    storageMock.values.set(LAYOUT_STORAGE_KEY, '{corrupt json');
    engineMocks.exportForBackup.mockResolvedValueOnce({ local: [], favorites: [] });

    const fallbackState = {
      pages: [[{ i: 'clock', x: 2, y: 0, w: 2, h: 2, type: 'clock', pinned: true }]],
      currentPage: 0,
    };
    const backup = await createBackup(() => ({ state: fallbackState, version: 5 }));

    expect(backup.layoutStorage).toEqual({
      state: fallbackState,
      version: 5,
    });
    expect(warnSpy).toHaveBeenCalledWith(
      '[backup] failed to parse persisted layout storage, using fallback',
      expect.any(SyntaxError),
    );
    warnSpy.mockRestore();
  });

  it('still persists layoutStorage when legacy deleteImage fails during restoreBackup', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const deleteError = new Error('idb-keyval unavailable');
    vi.mocked(deleteImage).mockRejectedValueOnce(deleteError);
    const backup = parseBackup(JSON.stringify(v2File()));

    await expect(restoreBackup(backup, { saveSnapshot: false })).resolves.toBeNull();

    expect(deleteImage).toHaveBeenCalledWith('local-wallpaper');
    expect(warnSpy).toHaveBeenCalledWith(
      '[backup] failed to clear legacy local wallpaper',
      deleteError,
    );
    expect(storageMock.values.get(LAYOUT_STORAGE_KEY)).toContain('"version":4');
    expect(flushPendingMock).toHaveBeenCalled();
    warnSpy.mockRestore();
  });

  it('preserves shortcutLaunchHistory across backup round-trips and restores pre-change backups cleanly', async () => {
    const pages = [
      [
        {
          i: 'sc-github',
          x: 0,
          y: 0,
          w: 1,
          h: 1,
          type: 'shortcut',
          data: { title: 'GitHub', url: 'https://github.com' },
        },
      ],
    ];
    storageMock.values.set(
      LAYOUT_STORAGE_KEY,
      JSON.stringify({
        state: {
          pages,
          currentPage: 0,
          shortcutLaunchHistory: {
            'sc-github': { count: 4, lastUsedAt: 1700000000000 },
          },
        },
        version: 6,
      }),
    );

    const exported = await createBackup(() => ({ state: { pages: [[]] }, version: 6 }));
    const parsed = parseBackup(JSON.stringify(exported));
    expect(parsed.layoutStorage.state.shortcutLaunchHistory).toEqual({
      'sc-github': { count: 4, lastUsedAt: 1700000000000 },
    });

    storageMock.values.clear();
    await restoreBackup(parsed, { mode: 'overwrite', saveSnapshot: false });
    const restored = JSON.parse(storageMock.values.get(LAYOUT_STORAGE_KEY)!);
    expect(restored.state.shortcutLaunchHistory).toEqual({
      'sc-github': { count: 4, lastUsedAt: 1700000000000 },
    });

    // Pre-change backup without shortcutLaunchHistory restores cleanly via selective restore
    const legacyBackup = parseBackup(JSON.stringify(v2File()));
    await expect(
      restoreBackup(legacyBackup, {
        mode: 'overwrite',
        scope: { layout: true, settings: false, wallpapers: false },
        saveSnapshot: false,
      }),
    ).resolves.toBeNull();
    const afterLegacy = JSON.parse(storageMock.values.get(LAYOUT_STORAGE_KEY)!);
    expect(afterLegacy.state.shortcutLaunchHistory).toEqual({});
  });
});
