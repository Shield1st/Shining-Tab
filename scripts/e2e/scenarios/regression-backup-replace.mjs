// B3 回归：导入备份必须覆盖壁纸库（本地图、收藏、当前图/历史/队列），
// 且本地图片字节逐一一致（SHA-256）。
import fs from 'node:fs';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const FIXTURES = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../fixtures');
const LAYOUT_KEY = 'shining-layout-storage';
const X_FILE = path.join(FIXTURES, 'bright-snow.jpg');
const A_FILE = path.join(FIXTURES, 'black.jpg');
const B_FILE = path.join(FIXTURES, 'test-wallpaper.png');

const sha256 = (buffer) => crypto.createHash('sha256').update(buffer).digest('hex');

const dataUrl = (file, type) => `data:${type};base64,${fs.readFileSync(file).toString('base64')}`;

const state = (overrides = {}) => ({
  pages: [[]],
  currentPage: 0,
  general: {
    searchEngine: 'google',
    customSearchTemplate: 'https://www.google.com/search?q=%s',
    openInNewTab: true,
  },
  wallpaper: {
    source: 'local',
    rotation: 'manual',
    paused: false,
    bingMarket: 'zh-CN',
    unsplashKey: '',
    unsplashTopic: 'wallpapers',
    unsplashCustom: '',
    unsplashOrder: 'popular',
    wallhavenTopic: 'landscape',
    wallhavenCustom: '',
    wallhavenRange: '1M',
    colorId: 'mist',
    customColor: '',
    dim: 15,
    blur: 0,
    ...overrides,
  },
  appearance: { labelStyle: 'auto', showLabels: true, iconSize: 'md' },
  widgets: {
    clock: { hour24: true, showSeconds: false, showLunar: true },
    weather: { locationMode: 'city', city: null },
    search: { suggest: true },
  },
});

const localMeta = (id, title, file, type) => ({
  id,
  origin: 'local',
  sourceKey: 'local',
  title,
  width: 1920,
  height: 1080,
  bytes: fs.statSync(file).size,
  mimeType: type,
  addedAt: 1,
  lastShownAt: 0,
  favorite: false,
  banned: false,
  hasBlob: true,
  avgColor: '#223344',
  lumaCenter: 0.3,
});

const readLibrary = (t) =>
  t.evalExt(async () => {
    const open = await new Promise((resolve, reject) => {
      const request = indexedDB.open('shining-wallpaper');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const readAll = (store) =>
      new Promise((resolve, reject) => {
        const request = open.transaction(store, 'readonly').objectStore(store).getAll();
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
    const readKey = (store, key) =>
      new Promise((resolve, reject) => {
        const request = open.transaction(store, 'readonly').objectStore(store).get(key);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });

    const metas = await readAll('meta');
    const blobKeys = await readAll('blobs');
    const blobs = blobKeys.map((blob) => ({ size: blob.size, type: blob.type, data: blob }));
    const engine = await readKey('state', 'engine');

    const hashes = [];
    for (const blob of blobs) {
      const digest = await crypto.subtle.digest('SHA-256', await blob.data.arrayBuffer());
      hashes.push({
        size: blob.size,
        type: blob.type,
        sha256: [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join(''),
      });
    }
    open.close();
    return {
      metas: metas.map((meta) => ({
        id: meta.id,
        origin: meta.origin,
        title: meta.title,
        favorite: Boolean(meta.favorite),
        hasBlob: Boolean(meta.hasBlob),
      })),
      hashes,
      currentId: engine?.currentId ?? null,
    };
  });

const putMeta = (t, meta) =>
  t.evalExt(async (value) => {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open('shining-wallpaper');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    await new Promise((resolve, reject) => {
      const tx = db.transaction('meta', 'readwrite');
      tx.objectStore('meta').put(value);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  }, meta);

const openDataTab = async (t) => {
  await t.page.locator('[data-testid="settings-trigger"]').click();
  await t.page.getByTestId('settings-drawer').waitFor({ state: 'visible' });
  await t.page.getByTestId('settings-tab-data').click();
};

export default async function regressionBackupReplace(t) {
  const aBytes = fs.readFileSync(A_FILE);
  const bBytes = fs.readFileSync(B_FILE);
  const expected = [
    { sha256: sha256(aBytes), type: 'image/jpeg', title: '备份图 A' },
    { sha256: sha256(bBytes), type: 'image/png', title: '备份图 B' },
  ];

  await t.clearAll();
  await t.seedStorage({ [LAYOUT_KEY]: JSON.stringify({ state: state(), version: 5 }) });
  await t.reload();

  // --- pre-import library: local X + remote favorite F1 ---------------------
  await t.page.locator('[data-testid="settings-trigger"]').click();
  await t.page.getByTestId('settings-drawer').waitFor({ state: 'visible' });
  await t.page.getByTestId('local-file-input').setInputFiles(X_FILE);
  await t.page.waitForFunction(
    () => document.querySelectorAll('[data-testid="local-tile"]').length === 1,
    undefined,
    { timeout: 30_000 },
  );
  const before = await readLibrary(t);
  const xMeta = before.metas.find((meta) => meta.origin === 'local');
  t.assert(Boolean(xMeta), `导入前应有本地图 X，实际 ${JSON.stringify(before.metas)}`);

  const f1 = {
    id: 'bing:20260101',
    origin: 'bing',
    sourceKey: 'bing:zh-cn',
    title: '旧收藏 F1',
    favorite: true,
    banned: false,
    hasBlob: false,
    addedAt: 1,
    lastShownAt: 0,
  };
  await putMeta(t, f1);
  await t.page.keyboard.press('Escape');
  await t.page.getByTestId('settings-drawer').waitFor({ state: 'hidden' });

  // --- backup containing local A/B and remote favorite F2 -------------------
  const f2 = {
    id: 'bing:20260202',
    origin: 'bing',
    sourceKey: 'bing:zh-cn',
    title: '备份收藏 F2',
    favorite: true,
    banned: false,
    hasBlob: false,
    addedAt: 2,
    lastShownAt: 0,
  };
  const backup = {
    app: 'shining-tab',
    formatVersion: 2,
    exportedAt: new Date().toISOString(),
    extensionVersion: 'test',
    layoutStorage: { state: state(), version: 5 },
    localWallpaper: null,
    wallpaperLibrary: {
      local: [
        { meta: localMeta('local:A', '备份图 A', A_FILE, 'image/jpeg'), dataUrl: dataUrl(A_FILE, 'image/jpeg') },
        { meta: localMeta('local:B', '备份图 B', B_FILE, 'image/png'), dataUrl: dataUrl(B_FILE, 'image/png') },
      ],
      favorites: [f2],
    },
  };
  const backupPath = path.join(t.outDir, 'regression-backup-replace.json');
  fs.writeFileSync(backupPath, JSON.stringify(backup));

  await openDataTab(t);
  await t.page.locator('input[type=file][accept*="json"]').setInputFiles(backupPath);
  await t.page.getByTestId('backup-preview-card').waitFor({ state: 'visible' });
  const loadPromise = t.page.waitForEvent('load', { timeout: 40_000 });
  await t.page.getByTestId('backup-preview-confirm').click();
  await loadPromise;
  await t.page.waitForSelector('[data-testid="settings-trigger"]');
  await t.page.waitForTimeout(800);

  const after = await readLibrary(t);
  t.log('AFTER IMPORT', JSON.stringify(after));

  const localMetas = after.metas.filter((meta) => meta.origin === 'local').sort((a, b) => a.id.localeCompare(b.id));
  t.assert(
    JSON.stringify(localMetas.map((meta) => meta.id)) === JSON.stringify(['local:A', 'local:B']),
    `本地图库应恰为 {A,B}，实际 ${JSON.stringify(localMetas.map((meta) => meta.id))}`,
  );
  t.assert(
    !after.metas.some((meta) => meta.id === xMeta.id),
    `导入前的本地图 X（${xMeta.id}）不应存在`,
  );

  const hashes = after.hashes.map((entry) => entry.sha256).sort();
  const expectedHashes = expected.map((entry) => entry.sha256).sort();
  t.assert(
    JSON.stringify(hashes) === JSON.stringify(expectedHashes),
    `本地图片字节应与备份逐一一致：${JSON.stringify(after.hashes)}`,
  );
  t.assert(after.hashes.length === 2, `导入后应恰有 2 个图片 blob，实际 ${after.hashes.length}`);

  const f1After = after.metas.find((meta) => meta.id === f1.id);
  t.assert(Boolean(f1After) && f1After.favorite === false, `F1 不应再是收藏：${JSON.stringify(f1After)}`);
  const f2After = after.metas.find((meta) => meta.id === f2.id);
  t.assert(Boolean(f2After) && f2After.favorite === true, `F2 应为收藏：${JSON.stringify(f2After)}`);

  // --- UI shows the restored local library ---------------------------------
  await t.page.locator('[data-testid="settings-trigger"]').click();
  await t.page.getByTestId('settings-drawer').waitFor({ state: 'visible' });
  await t.page.getByTestId('settings-tab-wallpaper').click();
  await t.page.waitForFunction(
    () => document.querySelectorAll('[data-testid="local-tile"]').length === 2,
    undefined,
    { timeout: 30_000 },
  );
  const titles = await t.page
    .getByTestId('local-tile')
    .evaluateAll((elements) =>
      elements.map((element) => element.querySelector('button')?.getAttribute('title') ?? null),
    );
  t.log('RESTORED TITLES', JSON.stringify(titles));
  t.assert(
    titles.includes('备份图 A') && titles.includes('备份图 B'),
    `本地网格应显示备份的两张图，实际 ${JSON.stringify(titles)}`,
  );
  await t.shot('10-restored-local-grid');
}
