// QA 备份：v2 导出/导入（本地图片字节、收藏元数据）与 v1 备份导入。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const FIXTURES = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../fixtures');
const LAYOUT_KEY = 'shining-layout-storage';
const FILES = ['test-wallpaper.png', 'bright-snow.jpg'].map((name) => path.join(FIXTURES, name));

const state = {
  pages: [],
  currentPage: 0,
  general: { searchEngine: 'google', customSearchTemplate: 'https://www.google.com/search?q=%s', openInNewTab: true },
  wallpaper: {
    source: 'local', rotation: 'manual', paused: false, bingMarket: 'zh-CN', unsplashKey: '', unsplashTopic: 'wallpapers',
    unsplashCustom: '', unsplashOrder: 'popular', wallhavenTopic: 'landscape', wallhavenCustom: '',
    wallhavenRange: '1M', colorId: 'mist', customColor: '', dim: 15, blur: 0,
  },
  appearance: { labelStyle: 'auto', showLabels: true, iconSize: 'md' },
  widgets: {
    clock: { hour24: true, showSeconds: false, showLunar: true },
    weather: { locationMode: 'city', city: null },
    search: { suggest: true },
  },
};

const openData = async (t) => {
  await t.page.locator('[data-testid="settings-trigger"]').click();
  await t.page.getByTestId('settings-drawer').waitFor({ state: 'visible' });
  await t.page.getByTestId('settings-tab-data').click();
};

const localTiles = (t) => t.page.getByTestId('local-tile').count();

export default async function qaBackup(t) {
  await t.page.addInitScript(() => {
    try {
      Object.defineProperty(window, 'showSaveFilePicker', { value: undefined, configurable: true, writable: true });
    } catch {
      /* ignore */
    }
  });
  await t.clearAll();
  await t.seedStorage({ [LAYOUT_KEY]: JSON.stringify({ state, version: 5 }) });
  await t.reload();
  await t.page.locator('[data-testid="settings-trigger"]').click();
  await t.page.getByTestId('settings-drawer').waitFor({ state: 'visible' });
  await t.page.getByTestId('local-file-input').setInputFiles(FILES);
  await t.page.waitForFunction(() => document.querySelectorAll('[data-testid="local-tile"]').length === 2, undefined, { timeout: 40_000 });
  await t.page.getByTestId('local-tile').first().locator('button').first().click();
  const favoriteName = (await t.page.getByTestId('wallpaper-info').innerText()).split(' · ')[0];
  await t.page.keyboard.press('Escape');
  await t.page.getByTestId('settings-drawer').waitFor({ state: 'hidden' });
  await t.page.getByTitle('收藏').click();
  await t.page.getByTestId('toaster').getByText(/已收藏/).first().waitFor({ timeout: 10_000 });
  t.log('FAVORITED', favoriteName);
  const controlsAfterFav = await t.page.getByTestId('wallpaper-controls').innerText();
  t.log('CONTROLS AFTER FAV', JSON.stringify(controlsAfterFav));
  const favDb = await t.evalExt(async () => {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open('shining-wallpaper');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const out = {};
    for (const store of ['metas', 'meta']) {
      if (!db.objectStoreNames.contains(store)) continue;
      const values = await new Promise((resolve, reject) => {
        const tx = db.transaction(store, 'readonly');
        const req = tx.objectStore(store).getAll();
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
      out[store] = values.map((value) => ({ id: value.id, title: value.title, favorite: value.favorite, local: value.local, origin: value.origin }));
    }
    db.close();
    return out;
  });
  t.log('FAV DB', JSON.stringify(favDb));

  // 导出
  await openData(t);
  const downloadPromise = t.page.waitForEvent('download', { timeout: 20_000 });
  await t.page.getByRole('button', { name: '导出备份' }).click();
  const download = await downloadPromise;
  const backupPath = path.join(t.outDir, 'qa-backup-v2.json');
  await download.saveAs(backupPath);
  const backup = JSON.parse(fs.readFileSync(backupPath, 'utf8'));
  t.log('BACKUP KEYS', JSON.stringify({
    app: backup.app,
    formatVersion: backup.formatVersion,
    local: backup.wallpaperLibrary?.local?.length,
    favorites: backup.wallpaperLibrary?.favorites?.length,
    localWallpaper: backup.localWallpaper,
    source: backup.layoutStorage?.state?.wallpaper?.source,
  }));
  t.assert(backup.app === 'shining-tab', '导出 app 字段异常');
  t.assert(backup.formatVersion === 2, `formatVersion 应为 2，实际 ${backup.formatVersion}`);
  t.assert(backup.wallpaperLibrary.local.length === 2, `备份本地图片应为 2，实际 ${backup.wallpaperLibrary.local.length}`);
  const favoriteLocal = backup.wallpaperLibrary.local.filter((item) => item.meta?.favorite === true);
  t.log('FAVORITE SHAPE', JSON.stringify({ favoritesArray: backup.wallpaperLibrary.favorites.length, favoriteLocal: favoriteLocal.map((item) => item.meta?.title) }));
  t.assert(
    backup.wallpaperLibrary.favorites.length + favoriteLocal.length >= 1,
    '备份中应至少保留一条收藏（favorites 数组或本地图片 meta）',
  );
  for (const item of backup.wallpaperLibrary.local) {
    t.assert(item.dataUrl?.startsWith('data:image/'), '本地图片 dataUrl 前缀异常');
    t.assert(typeof item.meta?.width === 'number' && typeof item.meta?.height === 'number', '本地图片 meta 宽高缺失');
    t.assert(item.dataUrl.length > 1000, '本地图片 dataUrl 过短');
  }

  // 清空后导入
  await t.clearAll();
  await t.reload();
  await openData(t);
  await t.page.locator('input[type=file][accept*="json"]').setInputFiles(backupPath);
  await t.page.getByTestId('backup-preview-card').waitFor({ state: 'visible' });
  const loadPromise = t.page.waitForEvent('load', { timeout: 40_000 });
  await t.page.getByTestId('backup-preview-confirm').click();
  await loadPromise;
  await t.page.waitForSelector('[data-testid="settings-trigger"]');
  await t.page.waitForTimeout(800);

  const restoredState = await t.evalExt(async (key) => JSON.parse((await chrome.storage.local.get(key))[key]).state, LAYOUT_KEY);
  t.log('RESTORED SOURCE', restoredState.wallpaper.source);
  t.assert(restoredState.wallpaper.source === 'local', '导入后来源应为 local');

  await t.page.locator('[data-testid="settings-trigger"]').click();
  await t.page.getByTestId('settings-drawer').waitFor({ state: 'visible' });
  await t.page.getByTestId('settings-tab-wallpaper').click();
  await t.page.getByTestId('wallpaper-source-local').click();
  await t.page.waitForFunction(() => document.querySelectorAll('[data-testid="local-tile"]').length === 2, undefined, { timeout: 30_000 });
  t.assert((await localTiles(t)) === 2, '导入后本地图片应恢复 2 张');
  const restoredTiles = await t.page.getByTestId('local-tile').evaluateAll((els) => els.map((el) => el.getAttribute('title')));
  t.log('RESTORED TILES', JSON.stringify(restoredTiles));

  // 字节一致性：从新库读取 blob 大小与 dataUrl 解码长度比较
  const sizes = await t.evalExt(async () => {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open('shining-wallpaper');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const result = {};
    for (const store of ['blobs']) {
      if (!db.objectStoreNames.contains(store)) continue;
      const values = await new Promise((resolve, reject) => {
        const tx = db.transaction(store, 'readonly');
        const req = tx.objectStore(store).getAll();
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
      result[store] = values.map((value) => ({ size: value.size, type: value.type }));
    }
    db.close();
    return result;
  });
  t.log('RESTORED BLOBS', JSON.stringify(sizes));
  const expected = backup.wallpaperLibrary.local.map((item) => Math.floor((item.dataUrl.split(',')[1].length * 3) / 4));
  t.log('EXPECTED SIZES', JSON.stringify(expected));
  t.assert(sizes.blobs.length === 2, `导入后壁纸库 blob 应 2 张，实际 ${sizes.blobs.length}`);
  for (const item of backup.wallpaperLibrary.local) {
    const decoded = Buffer.from(item.dataUrl.split(',')[1], 'base64');
    const found = sizes.blobs.some((blob) => Math.abs(blob.size - decoded.length) <= 2);
    t.assert(found, `导入后缺少与备份字节一致的图片 ${decoded.length}`);
  }

  // 收藏恢复
  await t.page.getByTestId('wallpaper-source-favorites').click();
  await t.page.getByTestId('favorites-grid').waitFor({ state: 'visible' });
  const favoriteTiles = await t.page.getByTestId('favorite-tile').count();
  t.log('RESTORED FAVORITES', favoriteTiles);
  t.assert(favoriteTiles === 1, `导入后收藏应恢复 1 张，实际 ${favoriteTiles}`);
  const badge = await t.page.getByTestId('wallpaper-section-current').innerText();
  t.log('RESTORED CURRENT CARD', JSON.stringify(badge));
  await t.shot('60-restored-backup');

  // v1 备份导入
  const v1 = {
    app: 'shining-tab',
    formatVersion: 1,
    exportedAt: new Date().toISOString(),
    layoutStorage: {
      version: 3,
      state: {
        pages: [],
        currentPage: 0,
        general: { searchEngine: 'google', customSearchTemplate: 'https://www.google.com/search?q=%s', openInNewTab: true },
        wallpaper: { mode: 'local', localTimestamp: 1_700_000_000_000 },
      },
    },
    localWallpaper: { dataUrl: backup.wallpaperLibrary.local[0].dataUrl },
  };
  const v1Path = path.join(t.outDir, 'qa-backup-v1.json');
  fs.writeFileSync(v1Path, JSON.stringify(v1));
  await t.page.keyboard.press('Escape');
  await t.page.getByTestId('settings-drawer').waitFor({ state: 'hidden' });
  await t.clearAll();
  await t.reload();
  await openData(t);
  await t.page.locator('input[type=file][accept*="json"]').setInputFiles(v1Path);
  await t.page.getByTestId('backup-preview-card').waitFor({ state: 'visible' });
  const v1Load = t.page.waitForEvent('load', { timeout: 40_000 });
  await t.page.getByTestId('backup-preview-confirm').click();
  await v1Load;
  await t.page.waitForSelector('[data-testid="settings-trigger"]');
  await t.page.waitForTimeout(800);
  await t.page.locator('[data-testid="settings-trigger"]').click();
  await t.page.getByTestId('settings-drawer').waitFor({ state: 'visible' });
  await t.page.getByTestId('settings-tab-wallpaper').click();
  await t.page.getByTestId('wallpaper-source-local').click();
  await t.page.waitForFunction(() => document.querySelectorAll('[data-testid="local-tile"]').length === 1, undefined, { timeout: 30_000 });
  const v1Tiles = await t.page.getByTestId('local-tile').count();
  t.log('V1 IMPORT TILES', v1Tiles);
  t.assert(v1Tiles === 1, `v1 备份导入后本地图库应有 1 张，实际 ${v1Tiles}`);
  const oldKey = await t.evalExt(async () => {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open('keyval-store');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    if (!db.objectStoreNames.contains('keyval')) {
      db.close();
      return null;
    }
    const value = await new Promise((resolve, reject) => {
      const tx = db.transaction('keyval', 'readonly');
      const req = tx.objectStore('keyval').get('local-wallpaper');
      req.onsuccess = () => resolve(req.result ?? null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return value;
  });
  t.log('V1 OLD KEY', oldKey === null ? 'deleted' : 'present');
  t.assert(oldKey === null, 'v1 导入后旧 local-wallpaper 键应删除');
  await t.shot('61-v1-import');
}
