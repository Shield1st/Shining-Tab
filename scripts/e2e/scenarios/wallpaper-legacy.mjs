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
    { i: 'clock', x: 0, y: 0, w: 2, h: 2, type: 'clock', pinned: true },
    { i: 'search', x: 3, y: 0, w: 6, h: 1, type: 'search', pinned: true },
  ],
];

export default async function wallpaperLegacy(t) {
  t.assert(fs.existsSync(WALLPAPER_FILE), `缺少壁纸 fixture: ${WALLPAPER_FILE}`);
  await t.clearAll();
  await t.seedStorage({
    [LAYOUT_STORAGE_KEY]: JSON.stringify({
      state: {
        pages,
        currentPage: 0,
        general: { searchEngine: 'google', customSearchTemplate: 'https://www.google.com/search?q=%s', openInNewTab: true },
        wallpaper: { mode: 'local', localTimestamp: 1_700_000_000_000 },
      },
      version: 3,
    }),
  });
  await t.seedIdbBlob(IDB_DB, IDB_STORE, WALLPAPER_KEY, WALLPAPER_FILE, 'image/png');
  await t.reload();

  await t.page.locator('[data-testid="settings-trigger"]').click();
  await t.page.getByTestId('settings-drawer').waitFor({ state: 'visible' });
  await t.page.getByTestId('wallpaper-source-local').waitFor({ state: 'visible' });
  await t.page.waitForFunction(
    () => document.querySelectorAll('[data-testid="local-tile"]').length === 1,
    undefined,
    { timeout: 20_000 },
  );
  const tiles = await t.page.getByTestId('local-tile').count();
  t.assert(tiles === 1, `本地图库应有 1 张，实际 ${tiles}`);
  await t.page.getByText('本地图片').first().waitFor({ state: 'visible' });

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
  t.assert(oldKey === null, '迁移后旧 local-wallpaper 键应被删除');

  await t.shot('legacy');
  t.log('legacy local wallpaper migrated to library (1 image)');
}
