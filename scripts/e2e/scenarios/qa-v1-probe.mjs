// QA 探针：v1 备份导入。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const FIXTURES = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../fixtures');
const LAYOUT_KEY = 'shining-layout-storage';
const png = fs.readFileSync(path.join(FIXTURES, 'test-wallpaper.png')).toString('base64');
const dataUrl = `data:image/png;base64,${png}`;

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
  localWallpaper: dataUrl,
};

export default async function qaV1Probe(t) {
  const dialogs = [];
  t.page.on('dialog', async (dialog) => {
    dialogs.push({ type: dialog.type(), message: dialog.message() });
    await dialog.accept();
  });
  const file = path.join(t.outDir, 'v1.json');
  fs.writeFileSync(file, JSON.stringify(v1));

  await t.clearAll();
  await t.reload();
  await t.page.locator('[data-testid="settings-trigger"]').click();
  await t.page.getByTestId('settings-tab-data').click();
  t.log('before import storage', JSON.stringify(await t.evalExt(async (key) => (await chrome.storage.local.get(key))[key], LAYOUT_KEY)));
  await t.page.locator('input[type=file][accept*="json"]').setInputFiles(file);
  await t.page.getByTestId('backup-preview-card').waitFor({ state: 'visible' });
  const loadPromise = t.page.waitForEvent('load', { timeout: 30_000 });
  await t.page.getByTestId('backup-preview-confirm').click();
  await loadPromise;
  await t.page.waitForSelector('[data-testid="settings-trigger"]');
  await t.page.waitForTimeout(800);
  t.log('dialogs', JSON.stringify(dialogs));
  t.log('storage', JSON.stringify(await t.evalExt(async (key) => (await chrome.storage.local.get(key))[key], LAYOUT_KEY)));
  const db = await t.evalExt(async () => {
    const result = {};
    for (const name of ['shining-wallpaper', 'keyval-store']) {
      const db = await new Promise((resolve, reject) => {
        const request = indexedDB.open(name);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      result[name] = [...db.objectStoreNames];
      for (const store of [...db.objectStoreNames]) {
        const values = await new Promise((resolve, reject) => {
          const tx = db.transaction(store, 'readonly');
          const req = tx.objectStore(store).getAll();
          req.onsuccess = () => resolve(req.result);
          req.onerror = () => reject(req.error);
        });
        result[name][store] = values.length;
      }
      db.close();
    }
    return result;
  });
  t.log('db', JSON.stringify(db));
  await t.shot('qa-v1-probe');
  await t.page.locator('[data-testid="settings-trigger"]').click();
  await t.page.getByTestId('settings-drawer').waitFor({ state: 'visible' });
  await t.page.getByTestId('settings-tab-wallpaper').click();
  await t.page.waitForTimeout(800);
  t.log('wallpaper panel', JSON.stringify(await t.page.getByTestId('settings-panel-wallpaper').innerText()));
  await t.page.getByTestId('wallpaper-source-local').click();
  await t.page.waitForTimeout(1000);
  t.log('local tiles', await t.page.getByTestId('local-tile').count());
  await t.shot('qa-v1-probe-local');
}
