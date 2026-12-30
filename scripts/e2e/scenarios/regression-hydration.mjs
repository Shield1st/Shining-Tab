// B1 回归：持久化了非默认来源时，水合不能被当成"用户换图库"。
// 三次加载（首次 + 两次 reload）在 rotation=tab 下当前图必须两两不同，且页面控件信息
// 必须与引擎当前图的 meta 一致；rotation=session 时 reload 保持当前图。
const LAYOUT_KEY = 'shining-layout-storage';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const WALLHAVEN_FIXTURE = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../fixtures/wallhaven-4k.jpg',
);

const wallpaper = {
  rotation: 'tab',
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
};

const state = (overrides = {}) => ({
  pages: [[]],
  currentPage: 0,
  general: {
    searchEngine: 'google',
    customSearchTemplate: 'https://www.google.com/search?q=%s',
    openInNewTab: true,
  },
  wallpaper: { ...wallpaper, ...overrides },
  appearance: { labelStyle: 'auto', showLabels: true, iconSize: 'md' },
  widgets: {
    clock: { hour24: true, showSeconds: false, showLunar: true },
    weather: { locationMode: 'city', city: null },
    search: { suggest: true },
  },
});

const wallhavenItems = [
  { id: 'rh1', dimension_x: 3840, dimension_y: 2160 },
  { id: 'rh2', dimension_x: 3840, dimension_y: 2170 },
  { id: 'rh3', dimension_x: 3840, dimension_y: 2180 },
  { id: 'rh4', dimension_x: 3840, dimension_y: 2190 },
].map((item) => ({
  ...item,
  url: `https://wallhaven.cc/w/${item.id}`,
  path: `https://w.wallhaven.cc/full/${item.id}.jpg`,
  file_size: 2_500_000,
}));

const unsplashPhotos = ['Alice', 'Bob', 'Carol', 'Dave'].map((author, index) => ({
  id: `rhp${index + 1}`,
  width: 3840,
  height: 2160,
  alt_description: `hydration photo ${index + 1}`,
  description: '',
  user: { name: author },
  urls: { raw: `https://images.unsplash.com/photo-rh${index + 1}` },
  links: {
    html: `https://unsplash.com/photos/rhp${index + 1}`,
    download_location: `https://api.unsplash.com/photos/rhp${index + 1}/download`,
  },
}));

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const readEngine = (t) =>
  t.evalExt(async () => {
    const open = await new Promise((resolve, reject) => {
      const request = indexedDB.open('shining-wallpaper');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const read = (store, key) =>
      new Promise((resolve, reject) => {
        const tx = open.transaction(store, 'readonly');
        const request = tx.objectStore(store).get(key);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
    const engine = await read('state', 'engine');
    const meta = engine?.currentId ? await read('meta', engine.currentId) : null;
    open.close();
    return {
      currentId: engine?.currentId ?? null,
      queue: Object.values(engine?.queues ?? {}).flat(),
      meta: meta
        ? {
            id: meta.id,
            origin: meta.origin,
            width: meta.width,
            height: meta.height,
            author: meta.author,
          }
        : null,
    };
  });

const expectedInfo = (meta) =>
  meta.origin === 'wallhaven'
    ? `${meta.width}×${meta.height} · Wallhaven`
    : `${meta.author} · Unsplash`;

const controlText = async (t) => {
  const locator = t.page.locator('[data-testid="wallpaper-info"]');
  if ((await locator.count()) === 0) return null;
  return (await locator.first().textContent())?.trim() ?? null;
};

const waitForQueue = async (t, minimum, label) => {
  const started = Date.now();
  let last = null;
  while (Date.now() - started < 40_000) {
    last = await readEngine(t);
    if (last.currentId && last.meta && last.queue.length >= minimum) return last;
    await sleep(100);
  }
  throw new Error(`${label}: 队列未达到 ${minimum}（current=${last?.currentId}, queue=${last?.queue.length}）`);
};

/** Waits until the engine rotated away from prevId AND the page control describes that image. */
const waitForRotated = async (t, prevId, label) => {
  const started = Date.now();
  let last = null;
  let text = null;
  while (Date.now() - started < 40_000) {
    last = await readEngine(t);
    if (last.currentId && last.currentId !== prevId && last.meta) {
      const expected = expectedInfo(last.meta);
      text = await controlText(t);
      if (text === expected) return last;
    }
    await sleep(100);
  }
  throw new Error(
    `${label}: 未显示新的当前图（prev=${prevId}, current=${last?.currentId}, meta=${JSON.stringify(
      last?.meta,
    )}, control=${JSON.stringify(text)}）`,
  );
};

const seed = async (t, overrides) => {
  await t.clearAll();
  await t.seedStorage({ [LAYOUT_KEY]: JSON.stringify({ state: state(overrides), version: 5 }) });
};

export default async function regressionHydration(t) {
  await t.route('https://wallhaven.cc/api/v1/search*', () => ({
    contentType: 'application/json',
    body: JSON.stringify({ data: wallhavenItems, meta: { last_page: 1 } }),
  }));
  await t.route('https://w.wallhaven.cc/**', () => ({ path: WALLHAVEN_FIXTURE }));
  await t.route('https://api.unsplash.com/topics/**', () => ({
    contentType: 'application/json',
    body: JSON.stringify(unsplashPhotos),
  }));
  await t.route('https://images.unsplash.com/**', () => ({ path: WALLHAVEN_FIXTURE }));

  // ---------- Wallhaven: three tab-mode loads must show three different images ----------
  await seed(t, { source: 'wallhaven' });
  await t.reload();
  const first = await waitForQueue(t, 2, 'wallhaven 首次加载');
  t.assert(
    (await controlText(t)) === expectedInfo(first.meta),
    `wallhaven 首次加载控件信息与当前图不一致：control=${await controlText(t)} expected=${expectedInfo(first.meta)}`,
  );

  // The session marker check (chrome.storage.session) is genuinely async; make it slow so the
  // pre-hydration settings effect wins the race against init(). Without the B1 fix the page then
  // shows the old image while the engine already rotated (or never rotates on later loads).
  await t.page.addInitScript(() => {
    try {
      const session = chrome.storage.session;
      const originalGet = session.get.bind(session);
      Object.defineProperty(chrome.storage, 'session', {
        configurable: true,
        value: {
          get: (keys) =>
            new Promise((resolve) => {
              setTimeout(() => {
                void originalGet(keys).then(resolve);
              }, 400);
            }),
          set: (items) => session.set(items),
        },
      });
    } catch {
      /* ignore: the delay is only a repro aid */
    }
  });

  await t.reload();
  const sessionDelay = await t.page.evaluate(async () => {
    const started = performance.now();
    await chrome.storage.session.get('delay-probe');
    return Math.round(performance.now() - started);
  });
  t.log('SESSION DELAY', sessionDelay);
  const second = await waitForRotated(t, first.currentId, 'wallhaven 第 2 次加载');
  await t.reload();
  const third = await waitForRotated(t, second.currentId, 'wallhaven 第 3 次加载');

  const ids = [first.currentId, second.currentId, third.currentId];
  t.log('WALLHAVEN IDS', JSON.stringify(ids));
  t.assert(new Set(ids).size === 3, `三次加载的当前图应两两不同，实际 ${JSON.stringify(ids)}`);
  await t.shot('10-wallhaven-third-load');

  // ---------- session rotation keeps the current image across reloads ----------
  // `tab`-mode loads intentionally skip `isNewBrowserSession()` (runtime.ts), so mark the
  // current browser session as already started before reloading in `session` mode; otherwise
  // the test races with whether run.mjs's initial boot page wrote `shiningSessionStarted`
  // before `seed()` unloaded it.
  await t.evalExt(
    async (key) => {
      const current = await chrome.storage.local.get(key);
      const parsed = JSON.parse(current[key]);
      parsed.state.wallpaper.rotation = 'session';
      await chrome.storage.local.set({ [key]: JSON.stringify(parsed) });
      await chrome.storage.session.set({ shiningSessionStarted: Date.now() });
    },
    LAYOUT_KEY,
  );
  const waitForControl = async (label) => {
    const started = Date.now();
    while (Date.now() - started < 30_000) {
      const engine = await readEngine(t);
      if (engine.currentId && engine.meta) {
        const expected = expectedInfo(engine.meta);
        if ((await controlText(t)) === expected) return engine;
      }
      await sleep(100);
    }
    throw new Error(`${label}: 页面控件未显示引擎当前图`);
  };

  await t.reload();
  const sessionFirst = await waitForControl('session 模式首次加载');
  await t.reload();
  const sessionSecond = await waitForControl('session 模式第二次加载');
  t.assert(
    sessionSecond.currentId === sessionFirst.currentId,
    `session 模式 reload 不应换图：${sessionFirst.currentId} → ${sessionSecond.currentId}`,
  );
  t.assert(
    sessionFirst.currentId === third.currentId,
    `session 模式 reload 不应换图：${third.currentId} → ${sessionFirst.currentId}`,
  );

  // ---------- Unsplash: same three-load assertion ----------
  await t.route('https://api.unsplash.com/topics/**', () => ({
    contentType: 'application/json',
    body: JSON.stringify(unsplashPhotos),
  }));
  await seed(t, { source: 'unsplash', unsplashKey: 'test-key', rotation: 'tab' });
  await t.reload();
  const uFirst = await waitForQueue(t, 2, 'unsplash 首次加载');
  t.assert(
    (await controlText(t)) === expectedInfo(uFirst.meta),
    `unsplash 首次加载控件信息与当前图不一致：control=${await controlText(t)} expected=${expectedInfo(uFirst.meta)}`,
  );
  await t.reload();
  const uSecond = await waitForRotated(t, uFirst.currentId, 'unsplash 第 2 次加载');
  await t.reload();
  const uThird = await waitForRotated(t, uSecond.currentId, 'unsplash 第 3 次加载');

  const uIds = [uFirst.currentId, uSecond.currentId, uThird.currentId];
  t.log('UNSPLASH IDS', JSON.stringify(uIds));
  t.assert(new Set(uIds).size === 3, `Unsplash 三次加载的当前图应两两不同，实际 ${JSON.stringify(uIds)}`);
  await t.shot('20-unsplash-third-load');
}
