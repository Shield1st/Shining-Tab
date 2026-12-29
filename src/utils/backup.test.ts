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

const flushPendingMock = vi.hoisted(() => vi.fn<() => Promise<void>>(async () => undefined));

vi.mock('../wallpaper', () => ({ wallpaperEngine: engineMocks }));
vi.mock('./storage', () => ({
  default: storageMock.storage,
  flushPending: flushPendingMock,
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
  flushPendingMock.mockReset();
  flushPendingMock.mockResolvedValue(undefined);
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
  });
});
