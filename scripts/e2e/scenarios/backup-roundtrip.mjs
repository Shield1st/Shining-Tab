import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const LAYOUT_STORAGE_KEY = 'shining-layout-storage';
const IDB_DB = 'keyval-store';
const IDB_STORE = 'keyval';
const WALLPAPER_KEY = 'local-wallpaper';
const WALLPAPER_FILE = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../fixtures/test-wallpaper.png',
);

const pages = [
  [
    {
      i: 'folder-tools',
      x: 0,
      y: 0,
      w: 1,
      h: 1,
      type: 'folder',
      pinned: false,
      data: {
        title: '工具',
        items: [
          {
            id: 'sc-example',
            title: 'Example',
            url: 'https://example.com',
            iconUrl: 'https://example.com/favicon.ico',
          },
        ],
      },
    },
  ],
  [
    {
      i: 'sc-github',
      x: 0,
      y: 0,
      w: 1,
      h: 1,
      type: 'shortcut',
      pinned: false,
      data: {
        title: 'GitHub',
        url: 'https://github.com',
        iconUrl: 'https://github.com/favicon.ico',
      },
    },
  ],
];

const general = {
  searchEngine: 'google',
  customSearchTemplate: 'https://www.google.com/search?q=%s',
  openInNewTab: true,
};

const wallpaper = { mode: 'local', localTimestamp: 1_700_000_000_000 };

export default async function backupRoundtrip(t) {
  t.assert(fs.existsSync(WALLPAPER_FILE), `缺少壁纸 fixture: ${WALLPAPER_FILE}，先运行 generate.mjs`);
  const wallpaperBytes = fs.statSync(WALLPAPER_FILE).size;

  await t.clearAll();
  await t.page.addInitScript(() => {
    try {
      delete window.showSaveFilePicker;
    } catch {
      /* ignore */
    }
    try {
      Object.defineProperty(window, 'showSaveFilePicker', {
        value: undefined,
        configurable: true,
        writable: true,
      });
    } catch {
      /* ignore */
    }
  });

  await t.seedStorage({
    [LAYOUT_STORAGE_KEY]: JSON.stringify({
      state: { pages, currentPage: 0, general, wallpaper },
      version: 3,
    }),
  });
  await t.seedIdbBlob(IDB_DB, IDB_STORE, WALLPAPER_KEY, WALLPAPER_FILE, 'image/png');
  await t.reload();

  await t.page.locator('[data-testid="settings-trigger"]').click();
  await t.page.getByTestId('settings-tab-data').click();
  await t.page.getByRole('button', { name: '导出备份' }).waitFor({ state: 'visible' });
  t.log('step: data tab ready');
  await t.shot('settings-data');

  const downloadPromise = t.page.waitForEvent('download', { timeout: 20_000 });
  await t.page.getByRole('button', { name: '导出备份' }).click();
  t.log('step: export clicked');
  const download = await downloadPromise;
  t.log('step: download received');
  const failure = await download.failure();
  t.assert(!failure, `导出下载失败: ${failure}`);

  const backupPath = path.join(t.outDir, 'backup.json');
  await download.saveAs(backupPath);
  const backup = JSON.parse(fs.readFileSync(backupPath, 'utf8'));
  t.assert(backup.app === 'shining-tab', `导出文件 app 错误: ${backup.app}`);
  t.assert(backup.formatVersion === 2, `导出文件 formatVersion 错误: ${backup.formatVersion}`);
  t.assert(Array.isArray(backup.layoutStorage?.state?.pages), '导出文件缺少 pages');
  t.assert(backup.localWallpaper === null, 'v2 备份不应再写 localWallpaper');
  t.assert(backup.wallpaperLibrary?.local?.length === 1, '备份缺少本地图片');
  t.assert(
    backup.wallpaperLibrary.local[0].dataUrl?.startsWith('data:image/png'),
    '备份本地图片 dataUrl 错误',
  );
  t.assert(backup.layoutStorage.state.wallpaper.source === 'local', '迁移后 wallpaper.source 应为 local');
  t.log('backup:', backupPath);

  await t.clearAll();
  t.log('step: cleared');
  await t.reload();
  t.log('step: reloaded for import');
  await t.page.locator('[data-testid="settings-trigger"]').click();
  await t.page.getByTestId('settings-tab-data').click();
  await t.page.getByRole('button', { name: '导出备份' }).waitFor({ state: 'visible' });

  let dialogSeen = false;
  t.page.once('dialog', async (dialog) => {
    dialogSeen = true;
    await dialog.dismiss();
  });

  await t.page.locator('input[type=file][accept*="json"]').setInputFiles(backupPath);
  t.log('step: import file set');
  await t.page.getByTestId('backup-preview-card').waitFor({ state: 'visible' });
  t.assert(!dialogSeen, '导入时不应再弹出原生 window.confirm 对话框');

  const loadPromise = t.page.waitForEvent('load', { timeout: 30_000 });
  await t.page.getByTestId('backup-preview-confirm').click();
  await loadPromise;
  t.log('step: import reload done');
  await t.page.waitForSelector('[data-testid="settings-trigger"]', { state: 'visible' });
  await t.page.waitForTimeout(800);

  const raw = await t.evalExt(
    async (key) => (await chrome.storage.local.get(key))[key],
    LAYOUT_STORAGE_KEY,
  );
  t.assert(typeof raw === 'string', '导入后 chrome.storage.local 中没有布局数据');
  const restored = JSON.parse(raw).state;
  const exported = backup.layoutStorage.state;

  for (const field of ['pages', 'general', 'wallpaper']) {
    t.assert(
      JSON.stringify(restored[field]) === JSON.stringify(exported[field]),
      `导入后 ${field} 与导出文件不一致\n实际: ${JSON.stringify(restored[field])}\n期望: ${JSON.stringify(exported[field])}`,
    );
  }
  // v5 迁移把 12 列时代写入的 x 整体右移 2 列。
  const expectedPages = pages.map((page) => page.map((item) => ({ ...item, x: item.x + 2 })));
  t.assert(
    JSON.stringify(exported.pages) === JSON.stringify(expectedPages),
    '导出的 pages 与迁移后的写入值不一致',
  );

  const newBlob = await t.evalExt(async () => {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open('shining-wallpaper');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    if (!db.objectStoreNames.contains('blobs')) {
      db.close();
      return null;
    }
    const values = await new Promise((resolve, reject) => {
      const transaction = db.transaction('blobs', 'readonly');
      const request = transaction.objectStore('blobs').getAll();
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    db.close();
    return values.map((value) => ({ size: value.size, type: value.type }));
  });
  t.assert(newBlob.length === 1, `导入后壁纸库应有 1 张，实际 ${newBlob.length}`);
  t.assert(newBlob[0].size === wallpaperBytes, `壁纸大小不一致: ${newBlob[0].size} / ${wallpaperBytes}`);

  const oldKey = await t.evalExt(async ({ dbName, storeName, key }) => {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open(dbName);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    if (!db.objectStoreNames.contains(storeName)) {
      db.close();
      return null;
    }
    const value = await new Promise((resolve, reject) => {
      const transaction = db.transaction(storeName, 'readonly');
      const request = transaction.objectStore(storeName).get(key);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    db.close();
    return value ?? null;
  }, { dbName: IDB_DB, storeName: IDB_STORE, key: WALLPAPER_KEY });
  t.assert(oldKey === null, '导入后旧 local-wallpaper 键仍存在');

  await t.shot('restored-home');
  t.log(`restored: ${pages.length} pages, wallpaper ${newBlob[0].size} bytes`);
}
