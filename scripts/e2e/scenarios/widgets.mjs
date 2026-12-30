import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const FIXTURES = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../fixtures');
const fixture = (name) => path.join(FIXTURES, name);

const HANGZHOU = {
  name: '杭州',
  latitude: 30.29365,
  longitude: 120.16142,
  admin: '浙江省',
  country: '中国',
};

const defaultGeneral = (searchEngine = 'google') => ({
  searchEngine,
  customSearchTemplate: 'https://www.google.com/search?q=%s',
  openInNewTab: true,
});

const colorWallpaper = (colorId) => ({
  source: 'color',
  rotation: 'manual',
  wallhavenTopic: 'landscape',
  wallhavenCustom: '',
  colorId,
  customColor: '',
  dim: 15,
  blur: 0,
});

const makeWidgets = (overrides = {}) => ({
  clock: { hour24: true, showSeconds: false, showLunar: true, ...(overrides.clock ?? {}) },
  weather: { locationMode: 'city', city: null, ...(overrides.weather ?? {}) },
  search: { suggest: true, ...(overrides.search ?? {}) },
});

const makeState = ({
  pages,
  iconSize = 'md',
  colorId = 'mist',
  widgetOverrides,
  searchEngine,
}) => ({
  pages,
  currentPage: 0,
  general: defaultGeneral(searchEngine),
  wallpaper: colorWallpaper(colorId),
  appearance: { labelStyle: 'auto', showLabels: true, iconSize },
  widgets: makeWidgets(widgetOverrides),
});

const clockPages = [
  { i: 'clock-min', x: 0, y: 0, w: 2, h: 2, type: 'clock', pinned: true, data: { variant: 'default' } },
  { i: 'clock-analog', x: 2, y: 0, w: 2, h: 2, type: 'clock', pinned: true, data: { variant: 'analog' } },
  { i: 'clock-wide', x: 4, y: 0, w: 4, h: 2, type: 'clock', pinned: true, data: { variant: 'wide' } },
];

const weatherPages = [
  { i: 'weather-banner-box', x: 0, y: 0, w: 2, h: 1, type: 'weather', pinned: true, data: { variant: 'banner' } },
  { i: 'weather-current-box', x: 2, y: 0, w: 2, h: 2, type: 'weather', pinned: true, data: { variant: 'default' } },
  { i: 'weather-forecast-box', x: 4, y: 0, w: 4, h: 2, type: 'weather', pinned: true, data: { variant: 'forecast' } },
];

const searchPages = [
  { i: 'search', x: 0, y: 0, w: 6, h: 1, type: 'search', pinned: true },
  { i: 'clock', x: 0, y: 1, w: 2, h: 2, type: 'clock', pinned: true },
];

async function waitForGridWidth(page, width) {
  await page.waitForFunction(
    (expected) => {
      const element = document.querySelector('.layout');
      return Boolean(element) && Math.abs(element.getBoundingClientRect().width - expected) <= 1;
    },
    width,
    { timeout: 10_000 },
  );
  await page.waitForTimeout(250);
}

async function seed(t, state) {
  await t.seedStorage({
    'shining-layout-storage': JSON.stringify({ state, version: 5 }),
  });
  await t.reload();
  await t.page.waitForSelector('.layout', { state: 'visible' });
}

async function readLayout(page) {
  // Persist writes are debounced (B8); let the trailing write land before asserting.
  await page.waitForTimeout(350);
  return page.evaluate(async () => {
    const result = await chrome.storage.local.get('shining-layout-storage');
    return JSON.parse(result['shining-layout-storage']);
  });
}

async function measureClocks(page) {
  return page.evaluate(() => {
    return [...document.querySelectorAll('[data-widget-type="clock"]')].map((item) => {
      const root = item.querySelector('[data-testid^="clock-"]');
      const itemRect = item.getBoundingClientRect();
      const rootRect = root.getBoundingClientRect();
      const descendants = [...root.querySelectorAll('*')];
      const escapes = descendants.some((element) => {
        const rect = element.getBoundingClientRect();
        return (
          rect.right > rootRect.right + 0.5 ||
          rect.left < rootRect.left - 0.5 ||
          rect.bottom > rootRect.bottom + 0.5 ||
          rect.top < rootRect.top - 0.5
        );
      });

      return {
        variant: root.getAttribute('data-testid'),
        scrollWidth: root.scrollWidth,
        clientWidth: root.clientWidth,
        scrollHeight: root.scrollHeight,
        clientHeight: root.clientHeight,
        fillsWidth: Math.abs(itemRect.width - rootRect.width) <= 1,
        fillsHeight: Math.abs(itemRect.height - rootRect.height) <= 1,
        escapes,
        size: `${Math.round(rootRect.width)}x${Math.round(rootRect.height)}`,
      };
    });
  });
}

function assertNoOverflow(t, label, clocks) {
  t.assert(clocks.length === 3, `${label}: 应渲染三种时钟，实际 ${clocks.length}`);
  for (const clock of clocks) {
    t.assert(
      clock.scrollWidth <= clock.clientWidth && clock.scrollHeight <= clock.clientHeight,
      `${label} ${clock.variant}: 内容溢出 ${clock.scrollWidth}x${clock.scrollHeight} > ${clock.clientWidth}x${clock.clientHeight}`,
    );
    t.assert(clock.fillsWidth && clock.fillsHeight, `${label} ${clock.variant}: 未铺满网格单元`);
    t.assert(!clock.escapes, `${label} ${clock.variant}: 子元素越界 (${clock.size})`);
  }
}

async function shotWidget(t, widgetId, name) {
  const file = path.join(t.outDir, `${name}.png`);
  await t.page.locator(`[data-widget-id="${widgetId}"]`).screenshot({ path: file, animations: 'disabled' });
  t.log(`截图 ${file}`);
}

/** Full-page proof shots live in a subdirectory so they stay out of the montage. */
async function shotFullPage(t, name) {
  const dir = path.join(t.outDir, 'fullpage');
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `${name}.png`);
  await t.page.screenshot({ path: file, animations: 'disabled' });
  t.log(`截图 ${file}`);
}

async function shotSearchArea(t, name) {
  const clip = await t.page.evaluate(() => {
    const widget = document.querySelector('[data-testid="search-widget"]').getBoundingClientRect();
    const popup = document.querySelector(
      '[data-testid="search-engine-menu"], [data-testid="search-suggestions"]',
    );
    const extra = popup ? Math.max(0, popup.getBoundingClientRect().bottom - widget.bottom) : 0;
    return {
      x: Math.max(0, widget.left - 16),
      y: Math.max(0, widget.top - 16),
      width: widget.width + 32,
      height: widget.height + extra + 32,
    };
  });
  const file = path.join(t.outDir, `${name}.png`);
  await t.page.screenshot({ path: file, clip, animations: 'disabled' });
  t.log(`截图 ${file}`);
}

export default async function widgets(t) {
  let weatherMode = 'sunny';

  await t.ctx.addInitScript(() => {
    window.__openedUrls = [];
    window.open = (url) => {
      window.__openedUrls.push(String(url));
      return null;
    };
  });

  await t.route('**/v1/forecast*', () => ({
    path: fixture(`weather-${weatherMode}.json`),
    contentType: 'application/json',
  }));
  await t.route('**/geocoding-api.open-meteo.com/v1/search*', () => ({
    path: fixture('geocode-hangzhou.json'),
    contentType: 'application/json',
  }));
  await t.route('**/suggestion.baidu.com/su*', () => ({
    path: fixture('suggest-baidu.json'),
    contentType: 'application/json',
  }));

  // C-04: S=48 (1280×720, 图标大小 中)
  await t.clearAll();
  await t.page.setViewportSize({ width: 1280, height: 720 });
  await seed(t, makeState({ pages: [clockPages], iconSize: 'md', colorId: 'mist' }));
  await waitForGridWidth(t.page, 1121);
  assertNoOverflow(t, 'C-04 S=56', await measureClocks(t.page));
  await shotFullPage(t, 'clocks-1280x720');

  // C-04: S=96 (2560×1440, 图标大小 大)
  await t.page.setViewportSize({ width: 2560, height: 1440 });
  await seed(t, makeState({ pages: [clockPages], iconSize: 'lg', colorId: 'midnight' }));
  await waitForGridWidth(t.page, 2448);
  assertNoOverflow(t, 'C-04 S=123', await measureClocks(t.page));
  await shotFullPage(t, 'clocks-2560x1440');

  const toneMidnight = await t.page.evaluate(() => document.documentElement.dataset.tone);
  t.assert(toneMidnight === 'light', `午夜应为白字 tone=light，实际 ${toneMidnight}`);
  await shotWidget(t, 'clock-min', 'clock-minimal-midnight');
  await shotWidget(t, 'clock-analog', 'clock-analog-midnight');
  await shotWidget(t, 'clock-wide', 'clock-wide-midnight');

  await seed(t, makeState({ pages: [clockPages], iconSize: 'lg', colorId: 'mist' }));
  await waitForGridWidth(t.page, 2448);
  const toneMist = await t.page.evaluate(() => document.documentElement.dataset.tone);
  t.assert(toneMist === 'dark', `晨雾应为深字 tone=dark，实际 ${toneMist}`);
  await shotWidget(t, 'clock-min', 'clock-minimal-mist');
  await shotWidget(t, 'clock-analog', 'clock-analog-mist');
  await shotWidget(t, 'clock-wide', 'clock-wide-mist');

  // 天气三视图：晴昼 fixture（banner/default）+ 雨 fixture（forecast）
  await t.seedStorage({
    'shining-layout-storage': JSON.stringify({
      state: makeState({
        pages: [weatherPages],
        iconSize: 'lg',
        colorId: 'midnight',
        widgetOverrides: { weather: { locationMode: 'city', city: HANGZHOU } },
      }),
      version: 5,
    }),
  });
  await t.reload();
  await t.page.getByTestId('weather-banner').waitFor({ state: 'visible' });
  await t.page.getByTestId('weather-current').waitFor({ state: 'visible' });
  await shotWidget(t, 'weather-banner-box', 'weather-banner-sunny');
  await shotWidget(t, 'weather-current-box', 'weather-current-sunny');

  await t.page.evaluate(async () => {
    const prefixes = ['weather_cache:', 'shining_weather_v2', 'shining_weather'];
    const all = await chrome.storage.local.get(null);
    const keys = Object.keys(all).filter((key) => prefixes.some((prefix) => key.startsWith(prefix)));
    if (keys.length > 0) await chrome.storage.local.remove(keys);
    for (const key of Object.keys(localStorage)) {
      if (prefixes.some((prefix) => key.startsWith(prefix))) localStorage.removeItem(key);
    }
  });
  weatherMode = 'rain';
  await t.reload();
  await t.page.getByTestId('weather-forecast').waitFor({ state: 'visible' });
  await t.page.waitForFunction(() =>
    document.querySelector('[data-testid="weather-forecast"]')?.textContent?.includes('小雨'),
  );
  await shotWidget(t, 'weather-forecast-box', 'weather-forecast-rain');

  // WE-03: 自动定位失败 → 设置城市
  await seed(
    t,
    makeState({
      pages: [[{ i: 'weather', x: 0, y: 0, w: 2, h: 2, type: 'weather', pinned: true }]],
      iconSize: 'lg',
      colorId: 'midnight',
    }),
  );
  const cityButton = t.page.getByRole('button', { name: '设置城市' });
  await cityButton.waitFor({ state: 'visible' });
  t.assert(await cityButton.isVisible(), 'WE-03 定位失败时应显示 设置城市');
  await shotWidget(t, 'weather', 'weather-unlocated');
  await cityButton.click();
  await t.page.getByTestId('settings-panel-widgets').waitFor({ state: 'visible' });
  await shotFullPage(t, 'settings-widgets');
  await t.page.keyboard.press('Escape');

  // WE-04: 城市搜索
  await t.page.locator('[data-testid="settings-trigger"]').click();
  await t.page.getByTestId('settings-drawer').waitFor({ state: 'visible' });
  await t.page.getByTestId('settings-tab-widgets').click();
  await t.page.getByTestId('weather-city-input').fill('杭州');
  await t.page.getByTestId('weather-city-result-0').waitFor({ state: 'visible' });
  await t.page.getByTestId('weather-city-result-0').click();

  const stored = await readLayout(t.page);
  const weatherSettings = stored.state.widgets.weather;
  t.assert(
    weatherSettings.locationMode === 'city' && weatherSettings.city?.name === '杭州',
    `WE-04 城市未保存: ${JSON.stringify(weatherSettings)}`,
  );
  await t.page.keyboard.press('Escape');

  // SE-01: 框内切引擎 + 网址/搜索打开
  await t.page.setViewportSize({ width: 2560, height: 1440 });
  await seed(t, makeState({ pages: [searchPages], iconSize: 'lg', colorId: 'midnight' }));
  await t.page.getByTestId('search-engine-button').click();
  await t.page.getByTestId('search-engine-menu').waitFor({ state: 'visible' });
  // Regression guard: transparent widgets must never create a CSS filter layer on hover
  // (which causes GPU backdrop-filter compositing seams across the search pill).
  const searchAncestorFilter = await t.page.evaluate(() => {
    const sw = document.querySelector('[data-testid="search-widget"]');
    const container = sw?.parentElement?.parentElement;
    return container ? getComputedStyle(container).filter : null;
  });
  t.assert(
    searchAncestorFilter === 'none',
    `SE-01 透明搜索组件 hover 不应触发 CSS filter（会导致毛玻璃分色线），实际 ${searchAncestorFilter}`,
  );
  await t.page.mouse.move(4, 4);
  await shotSearchArea(t, 'search-engine-menu');
  await t.page.getByTestId('search-engine-option-baidu').click();

  const input = t.page.locator('[data-search-input]');
  await input.fill('abc');
  await input.press('Enter');

  const afterSwitch = await readLayout(t.page);
  t.assert(
    afterSwitch.state.general.searchEngine === 'baidu',
    `SE-01 引擎未切换: ${afterSwitch.state.general.searchEngine}`,
  );
  const openedAfterSwitch = await t.page.evaluate(() => window.__openedUrls ?? []);
  t.assert(
    openedAfterSwitch.includes('https://www.baidu.com/s?wd=abc'),
    `SE-01 打开地址异常: ${openedAfterSwitch.join(', ')}`,
  );

  // SE-03: 联想键盘（百度 fixture）
  await t.page.mouse.move(4, 4);
  await input.fill('re');
  await t.page.getByTestId('search-suggestions').waitFor({ state: 'visible' });
  await shotSearchArea(t, 'search-suggestions');
  await input.press('ArrowDown');
  await input.press('ArrowDown');
  await input.press('Enter');

  const openedAfterSuggest = await t.page.evaluate(() => window.__openedUrls ?? []);
  t.assert(
    openedAfterSuggest.at(-1) === 'https://www.baidu.com/s?wd=redis',
    `SE-03 未搜索第 2 条联想: ${openedAfterSuggest.join(', ')}`,
  );

  // SE-05: `/` 聚焦
  await t.reload();
  await t.page.locator('[data-search-input]').waitFor({ state: 'visible' });
  await t.page.waitForTimeout(200);
  await t.page.keyboard.press('/');
  const focusState = await t.page.evaluate(() => {
    const active = document.activeElement;
    return {
      isSearch: active instanceof HTMLInputElement && active.hasAttribute('data-search-input'),
      value: active instanceof HTMLInputElement ? active.value : null,
    };
  });
  t.assert(focusState.isSearch, 'SE-05 搜索框未获得焦点');
  t.assert(focusState.value !== null && !focusState.value.includes('/'), `SE-05 输入框混入 /: ${focusState.value}`);
  await shotSearchArea(t, 'search-focus');
  await shotFullPage(t, 'search-focus-page');

  t.log(`widgets OK; tone=${toneMidnight}/${toneMist}; C-04 S=56/S=123 no overflow`);
}
