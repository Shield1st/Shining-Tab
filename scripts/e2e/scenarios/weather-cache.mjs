// WE-05..WE-09 页内验收：先旧后新缓存、旧数据提示、请求超时与失败/重试状态（DESIGN §10.4.1）。
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const FIXTURES = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../fixtures');
const LAYOUT_KEY = 'shining-layout-storage';
const CACHE_PREFIX = 'weather_cache:';

const HANGZHOU = {
  name: '杭州',
  latitude: 30.29365,
  longitude: 120.16142,
  admin: '浙江省',
  country: '中国',
};

const state = (colorId) => ({
  pages: [[{ i: 'weather', x: 0, y: 0, w: 2, h: 2, type: 'weather', pinned: true, data: { variant: 'default' } }]],
  currentPage: 0,
  general: {
    searchEngine: 'google',
    customSearchTemplate: 'https://www.google.com/search?q=%s',
    openInNewTab: true,
  },
  wallpaper: {
    source: 'color', rotation: 'manual', bingMarket: 'zh-CN', unsplashKey: '', unsplashTopic: 'wallpapers',
    unsplashCustom: '', unsplashOrder: 'popular', wallhavenTopic: 'landscape', wallhavenCustom: '',
    wallhavenRange: '1M', colorId, customColor: '', dim: 15, blur: 0,
  },
  appearance: { labelStyle: 'auto', showLabels: true, iconSize: 'lg' },
  widgets: {
    clock: { hour24: true, showSeconds: false, showLunar: true },
    weather: { locationMode: 'city', city: HANGZHOU },
    search: { suggest: true },
  },
});

export default async function weatherCache(t) {
  let mode = 'fixture';

  await t.route('**/v1/forecast*', async (route) => {
    if (mode === 'hang') return new Promise(() => {});
    if (mode === 'abort') {
      await route.abort('internetdisconnected');
      return;
    }
    return { path: path.join(FIXTURES, 'weather-sunny.json'), contentType: 'application/json' };
  });

  t.page.setDefaultTimeout(20_000);
  await t.clearAll();

  const shotWidget = async (name) => {
    const file = path.join(t.outDir, `${name}.png`);
    await t.page.locator('[data-widget-id="weather"]').screenshot({ path: file, animations: 'disabled' });
    t.log(`截图 ${file}`);
    return file;
  };

  const seed = async (colorId) => {
    await t.seedStorage({ [LAYOUT_KEY]: JSON.stringify({ state: state(colorId), version: 5 }) });
    await t.reload();
    await t.page.locator('[data-widget-id="weather"]').waitFor({ state: 'visible' });
  };

  const clearWeatherCache = async () => {
    await t.evalExt(async (prefix) => {
      const all = await chrome.storage.local.get(null);
      const keys = Object.keys(all).filter((key) => key.startsWith(prefix));
      if (keys.length > 0) await chrome.storage.local.remove(keys);
      for (const key of Object.keys(localStorage)) {
        if (key.startsWith(prefix)) localStorage.removeItem(key);
      }
    }, CACHE_PREFIX);
  };

  const seedStaleCache = async (hoursAgo) => {
    const found = await t.evalExt(async ({ prefix, hours }) => {
      const all = await chrome.storage.local.get(null);
      const key = Object.keys(all).find((name) => name.startsWith(prefix));
      if (!key) return null;
      const snapshot = JSON.parse(all[key]);
      snapshot.fetchedAt = Date.now() - hours * 60 * 60 * 1000;
      await chrome.storage.local.set({ [key]: JSON.stringify(snapshot) });
      return key;
    }, { prefix: CACHE_PREFIX, hours: hoursAgo });
    t.assert(found, `未找到天气缓存（${CACHE_PREFIX}*），无法伪造旧数据`);
    return found;
  };

  const runStates = async (tone, colorId) => {
    // 1. 正常拉取一次 fixture，写入共享缓存。
    mode = 'fixture';
    await seed(colorId);
    await t.page.getByTestId('weather-current').waitFor({ state: 'visible' });
    t.assert(
      (await t.page.getByTestId('weather-current').innerText()).includes('18°'),
      `${tone}: fixture 温度未显示`,
    );

    // 2. 接口挂起后刷新：缓存立即可见，不出现获取中。
    mode = 'hang';
    await t.reload();
    await t.page.getByTestId('weather-current').waitFor({ state: 'visible', timeout: 5_000 });
    const readyText = await t.page.getByTestId('weather-current').innerText();
    t.assert(readyText.includes('18°'), `${tone}: 重载后未立即显示缓存温度: ${readyText}`);
    t.assert(
      (await t.page.getByTestId('weather-loading').count()) === 0,
      `${tone}: 有缓存时不应出现获取中状态`,
    );
    await shotWidget(`weather-cache-ready-${tone}`);

    // 3. 7 小时前的缓存：城市名后出现弱化提示。
    await seedStaleCache(7);
    await t.reload();
    await t.page.getByTestId('weather-current').waitFor({ state: 'visible', timeout: 5_000 });
    const staleText = await t.page.getByTestId('weather-current').innerText();
    t.assert(staleText.includes('· 7小时前'), `${tone}: 旧数据提示缺失: ${staleText}`);
    await shotWidget(`weather-cache-stale-${tone}`);

    // 4. 无缓存 + 挂起：先获取中，超时后失败并给出原因。
    await clearWeatherCache();
    await t.reload();
    await t.page.getByTestId('weather-loading').waitFor({ state: 'visible', timeout: 5_000 });
    const loadingText = await t.page.getByTestId('weather-loading').innerText();
    t.assert(loadingText.includes('正在获取天气…'), `${tone}: 获取中文案缺失: ${loadingText}`);
    t.assert(loadingText.includes('杭州'), `${tone}: 获取中应显示城市名: ${loadingText}`);
    await shotWidget(`weather-cache-loading-${tone}`);

    await t.page.getByTestId('weather-error').waitFor({ state: 'visible', timeout: 75_000 });
    const errorText = await t.page.getByTestId('weather-error').innerText();
    t.assert(errorText.includes('天气获取失败'), `${tone}: 失败标题缺失: ${errorText}`);
    t.assert(errorText.includes('网络超时'), `${tone}: 超时原因缺失: ${errorText}`);
    await shotWidget(`weather-cache-error-${tone}`);

    // 5. 重试回到获取中（第二次请求继续挂起，页面关闭时清理）。
    await t.page.getByRole('button', { name: '重试' }).click();
    await t.page.getByTestId('weather-loading').waitFor({ state: 'visible', timeout: 5_000 });
    t.log(`${tone}: 重试回到获取中`);
  };

  await runStates('midnight', 'midnight');
  await runStates('mist', 'mist');

  // 三种无缓存状态在 2×1 / 2×2 / 4×2 三种尺寸下都不溢出（DESIGN §10.4.1 最后一段）。
  const threeSizes = {
    pages: [[
      { i: 'weather-banner-box', x: 0, y: 0, w: 2, h: 1, type: 'weather', pinned: true, data: { variant: 'banner' } },
      { i: 'weather-current-box', x: 0, y: 1, w: 2, h: 2, type: 'weather', pinned: true, data: { variant: 'default' } },
      { i: 'weather-forecast-box', x: 2, y: 1, w: 4, h: 2, type: 'weather', pinned: true, data: { variant: 'forecast' } },
    ]],
  };
  const assertNoOverflow = async (testId, label) => {
    const roots = t.page.locator(`[data-testid="${testId}"]`);
    await roots.first().waitFor({ state: 'visible', timeout: 75_000 });
    const measurements = await roots.evaluateAll((nodes) =>
      nodes.map((root) => {
        const rect = root.getBoundingClientRect();
        const escapes = [...root.querySelectorAll('*')].some((element) => {
          const child = element.getBoundingClientRect();
          return (
            child.right > rect.right + 0.5 ||
            child.left < rect.left - 0.5 ||
            child.bottom > rect.bottom + 0.5 ||
            child.top < rect.top - 0.5
          );
        });
        return {
          size: `${Math.round(rect.width)}x${Math.round(rect.height)}`,
          overflow: root.scrollWidth > root.clientWidth || root.scrollHeight > root.clientHeight,
          escapes,
        };
      }),
    );
    t.assert(measurements.length === 3, `${label}: 应渲染 2×1 / 2×2 / 4×2 三个状态，实际 ${measurements.length}`);
    for (const item of measurements) {
      t.assert(!item.overflow && !item.escapes, `${label} ${item.size}: 状态内容溢出/越界`);
    }
  };

  const seedNoCity = async () => {
    const noCity = state('midnight');
    noCity.pages = threeSizes.pages;
    noCity.widgets.weather = { locationMode: 'city', city: null };
    await t.seedStorage({ [LAYOUT_KEY]: JSON.stringify({ state: noCity, version: 5 }) });
    await t.reload();
  };
  await seedNoCity();
  await assertNoOverflow('weather-unlocated', 'unlocated');

  const withCity = state('midnight');
  withCity.pages = threeSizes.pages;
  await t.seedStorage({ [LAYOUT_KEY]: JSON.stringify({ state: withCity, version: 5 }) });
  mode = 'hang';
  await clearWeatherCache();
  await t.reload();
  await assertNoOverflow('weather-loading', 'loading');
  // Web Lock 让三个组件的请求依次进行，因此最晚一个要等约 3 × 60 秒才超时。
  await t.page.waitForFunction(
    () => document.querySelectorAll('[data-testid="weather-error"]').length === 3,
    undefined,
    { timeout: 200_000 },
  );
  await assertNoOverflow('weather-error', 'error');
  t.log('三种状态在 2×1 / 2×2 / 4×2 下均无溢出');

  // 已打开页面的更新（DESIGN §10.4.1 ①）：后台写入更新的快照，页面不刷新即替换，且不再发请求。
  const alarms = await t.evalExt(async () => (await chrome.alarms.getAll()).map((alarm) => alarm.name));
  t.assert(
    alarms.includes('weather-refresh'),
    `缺少 weather-refresh alarm：${alarms.join(',') || '(无)'}`,
  );
  t.log(`alarms: ${alarms.join(', ')}`);

  mode = 'fixture';
  await seed('midnight');
  await t.page.getByTestId('weather-current').waitFor({ state: 'visible', timeout: 20_000 });
  await seedStaleCache(7);
  mode = 'abort';
  await t.reload();
  await t.page.getByTestId('weather-current').waitFor({ state: 'visible', timeout: 5_000 });
  t.assert(
    (await t.page.getByTestId('weather-current').innerText()).includes('· 7小时前'),
    '推送前应显示 7 小时旧数据',
  );

  const pushKey = await t.evalExt(async ({ prefix, temperature }) => {
    const all = await chrome.storage.local.get(null);
    const key = Object.keys(all).find((name) => name.startsWith(prefix));
    if (!key) return null;
    const snapshot = JSON.parse(all[key]);
    snapshot.fetchedAt = Date.now();
    snapshot.current.temperature = temperature;
    await chrome.storage.local.set({ [key]: JSON.stringify(snapshot) });
    return key;
  }, { prefix: CACHE_PREFIX, temperature: 25 });
  t.assert(pushKey, `未找到天气缓存（${CACHE_PREFIX}*），无法推送更新`);

  await t.page.waitForFunction(
    () => {
      const node = document.querySelector('[data-testid="weather-current"]');
      if (!node) return false;
      const text = node.textContent ?? '';
      return text.includes('25°') && !text.includes('小时前');
    },
    undefined,
    { timeout: 5_000 },
  );
  await shotWidget('weather-cache-push-midnight');
  t.log('外部写入更新缓存后，页面未刷新即显示 25°，旧数据提示消失');

  // 可选（Playwright page.clock 在扩展页可用）：退避的 15 秒快进后自动重试成功，不刷新页面。
  await t.page.clock.install();
  const agedKey = await t.evalExt(async ({ prefix }) => {
    const all = await chrome.storage.local.get(null);
    const key = Object.keys(all).find((name) => name.startsWith(prefix));
    if (!key) return null;
    const snapshot = JSON.parse(all[key]);
    snapshot.fetchedAt = Date.now() - 7 * 60 * 60 * 1000;
    snapshot.current.temperature = 5;
    await chrome.storage.local.set({ [key]: JSON.stringify(snapshot) });
    return key;
  }, { prefix: CACHE_PREFIX });
  t.assert(agedKey, 'page.clock: 未找到天气缓存');

  mode = 'abort';
  await t.reload();
  await t.page.getByTestId('weather-current').waitFor({ state: 'visible', timeout: 5_000 });
  const clockBefore = await t.page.getByTestId('weather-current').innerText();
  t.assert(
    clockBefore.includes('5°') && clockBefore.includes('7小时前'),
    `page.clock: 前置状态不符 ${JSON.stringify(clockBefore)}`,
  );

  mode = 'fixture';
  await t.page.clock.fastForward(15 * 1000 + 1000);
  await t.page.waitForTimeout(500);
  await t.page.waitForFunction(
    () => {
      const text = document.querySelector('[data-testid="weather-current"]')?.textContent ?? '';
      return text.includes('18°') && !text.includes('小时前');
    },
    undefined,
    { timeout: 10_000 },
  );
  await shotWidget('weather-cache-clock-midnight');
  t.log('page.clock 快进 15 秒后自动重试成功，无需刷新');

  t.log('weather-cache OK: cached-ready / stale-hint / loading / timeout-error × 2 tones / push / alarm / clock');
}
