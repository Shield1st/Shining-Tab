// QA：更换频率 hourly / daily / manual 的页面侧判定。
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const FIXTURES = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../fixtures');
const FILES = ['wallpaper-bing.jpg', 'bright-snow.jpg'].map((name) => path.join(FIXTURES, name));
const LAYOUT_KEY = 'shining-layout-storage';

const makeState = (rotation) => ({
  pages: [],
  currentPage: 0,
  general: { searchEngine: 'google', customSearchTemplate: 'https://www.google.com/search?q=%s', openInNewTab: true },
  wallpaper: {
    source: 'local', rotation, paused: false, bingMarket: 'zh-CN', unsplashKey: '', unsplashTopic: 'wallpapers',
    unsplashCustom: '', unsplashOrder: 'popular', wallhavenTopic: 'landscape', wallhavenCustom: '',
    wallhavenRange: '1M', colorId: 'mist', customColor: '', dim: 15, blur: 0,
  },
  appearance: { labelStyle: 'auto', showLabels: true, iconSize: 'md' },
  widgets: {
    clock: { hour24: true, showSeconds: false, showLunar: true },
    weather: { locationMode: 'city', city: null },
    search: { suggest: true },
  },
});

const readEngine = (page) =>
  page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open('shining-wallpaper');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const value = await new Promise((resolve, reject) => {
      const tx = db.transaction('state', 'readonly');
      const req = tx.objectStore('state').get('engine');
      req.onsuccess = () => resolve(req.result ?? null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return value;
  });

const setLastRotated = (page, value) =>
  page.evaluate(async (timestamp) => {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open('shining-wallpaper');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const state = await new Promise((resolve, reject) => {
      const tx = db.transaction('state', 'readonly');
      const req = tx.objectStore('state').get('engine');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    state.lastRotatedAt = timestamp;
    await new Promise((resolve, reject) => {
      const tx = db.transaction('state', 'readwrite');
      tx.objectStore('state').put(state, 'engine');
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  }, value);

const info = (page) => page.getByTestId('wallpaper-info').innerText();

export default async function qaRotation(t) {
  for (const rotation of ['hourly', 'daily', 'manual']) {
    await t.clearAll();
    await t.seedStorage({ [LAYOUT_KEY]: JSON.stringify({ state: makeState(rotation), version: 5 }) });
    await t.reload();
    await t.page.locator('[data-testid="settings-trigger"]').click();
    await t.page.getByTestId('settings-drawer').waitFor({ state: 'visible' });
    await t.page.getByTestId('local-file-input').setInputFiles(FILES);
    await t.page.waitForFunction(() => document.querySelectorAll('[data-testid="local-tile"]').length === 2, undefined, { timeout: 30_000 });
    await t.page.getByTestId('local-tile').first().locator('button').first().click();
    await t.page.keyboard.press('Escape');
    await t.page.getByTestId('settings-drawer').waitFor({ state: 'hidden' });
    await t.page.waitForTimeout(800);
    const first = await info(t.page);
    const engine = await readEngine(t.page);
    t.log(`${rotation} FIRST`, JSON.stringify({ first, currentId: engine.currentId, lastRotatedAt: engine.lastRotatedAt }));

    let recent = null;
    let old = null;
    if (rotation === 'hourly') {
      await setLastRotated(t.page, Date.now() - 3_599_000);
      recent = await info(await afterReload(t));
      await setLastRotated(t.page, Date.now() - 3_601_000);
      old = await info(await afterReload(t));
    } else if (rotation === 'daily') {
      await setLastRotated(t.page, Date.now() - 1_000);
      const sameDay = await info(await afterReload(t));
      await setLastRotated(t.page, Date.now() - 26 * 3600 * 1000);
      const yesterday = await info(await afterReload(t));
      t.log('DAILY RESULT', JSON.stringify({ sameDay, yesterday, first }));
      t.assert(sameDay === first, `daily 同日不应换图: ${first} -> ${sameDay}`);
      t.assert(yesterday !== first, `daily 跨日应换图: ${first} -> ${yesterday}`);
      await t.shot(`N-${rotation}`);
      continue;
    } else {
      await setLastRotated(t.page, Date.now() - 3 * 24 * 3600 * 1000);
      old = await info(await afterReload(t));
    }
    t.log(`${rotation} RESULT`, JSON.stringify({ first, recent, old }));
    if (rotation === 'hourly') {
      t.assert(recent === first, `hourly 3599s 不应换图: ${first} -> ${recent}`);
      t.assert(old !== first, `hourly 3601s 应换图: ${first} -> ${old}`);
    } else {
      t.assert(old === first, `manual 不应自动换图: ${first} -> ${old}`);
    }
    await t.shot(`N-${rotation}`);
  }
}

const afterReload = async (t) => {
  await t.reload();
  await t.page.getByTestId('wallpaper-controls').waitFor({ state: 'visible' });
  await t.page.waitForTimeout(800);
  return t.page;
};
