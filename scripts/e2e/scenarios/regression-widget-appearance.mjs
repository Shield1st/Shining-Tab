// B10 回归：编辑模式下时钟/天气有「外观」入口，走 changeVariant 的同一套样式列表与空间规则。
const LAYOUT_KEY = 'shining-layout-storage';
const FIXTURES = 'scripts/e2e/fixtures';

const clockItem = {
  i: 'clock',
  x: 0,
  y: 0,
  w: 2,
  h: 2,
  type: 'clock',
  pinned: true,
  data: { variant: 'default' },
};
const weatherItem = {
  i: 'weather',
  x: 8,
  y: 0,
  w: 2,
  h: 2,
  type: 'weather',
  pinned: true,
  data: { variant: 'default' },
};

const state = (pages) => ({
  pages,
  currentPage: 0,
  general: {
    searchEngine: 'google',
    customSearchTemplate: 'https://www.google.com/search?q=%s',
    openInNewTab: true,
  },
  wallpaper: {
    source: 'color',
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
  },
  appearance: { labelStyle: 'auto', showLabels: true, iconSize: 'md' },
  widgets: {
    clock: { hour24: true, showSeconds: false, showLunar: true },
    weather: {
      locationMode: 'city',
      city: { name: '杭州', latitude: 30.29365, longitude: 120.16142, admin: '浙江省', country: '中国' },
    },
    search: { suggest: true },
  },
});

const readVariant = (t, id) =>
  t.evalExt(
    async ({ key, widgetId }) => {
      const raw = (await chrome.storage.local.get(key))[key];
      return JSON.parse(raw).state.pages.flat().find((item) => item.i === widgetId)?.data?.variant ?? null;
    },
    { key: LAYOUT_KEY, widgetId: id },
  );

/** Persistence is debounced (B8); wait for the write instead of reading immediately. */
const waitVariant = async (t, id, expected) => {
  const started = Date.now();
  while (Date.now() - started < 10_000) {
    if ((await readVariant(t, id)) === expected) return;
    await t.page.waitForTimeout(100);
  }
  throw new Error(`${id} 的 variant 应为 ${expected}，实际 ${await readVariant(t, id)}`);
};

const enterEditMode = async (t) => {
  await t.page.locator('button[title="Edit Layout"]').click();
  await t.page.waitForTimeout(400);
};

const openAppearance = async (t, widgetId) => {
  const button = t.page.locator(`[data-widget-id="${widgetId}"] [data-testid="widget-appearance"]`);
  await button.waitFor({ state: 'visible', timeout: 10_000 });
  await button.click();
  const menu = t.page.locator(`[data-widget-id="${widgetId}"] [data-testid="widget-appearance-menu"]`);
  await menu.waitFor({ state: 'visible', timeout: 10_000 });
  return menu;
};

export default async function regressionWidgetAppearance(t) {
  await t.route('**/v1/forecast*', () => ({
    path: `${FIXTURES}/weather-sunny.json`,
    contentType: 'application/json',
  }));

  await t.clearAll();
  await t.seedStorage({
    [LAYOUT_KEY]: JSON.stringify({ state: state([[clockItem, weatherItem]]), version: 5 }),
  });
  await t.reload();
  await enterEditMode(t);

  // --- clock: 外观 → 表盘 ------------------------------------------------
  const clockMenu = await openAppearance(t, 'clock');
  const clockOptions = await clockMenu.innerText();
  t.assert(
    clockOptions.includes('极简') && clockOptions.includes('表盘') && clockOptions.includes('大字横幅'),
    `时钟外观列表应有三种样式，实际 ${JSON.stringify(clockOptions)}`,
  );
  await clockMenu.getByText('表盘 (2×2)', { exact: true }).click();
  await t.page.getByTestId('clock-analog').waitFor({ state: 'visible', timeout: 10_000 });
  await waitVariant(t, 'clock', 'analog');
  await t.shot('10-clock-analog');

  // --- weather: 外观 → 预报 ----------------------------------------------
  const weatherMenu = await openAppearance(t, 'weather');
  await weatherMenu.getByText('预报 (4×2)', { exact: true }).click();
  await t.page.getByTestId('weather-forecast').waitFor({ state: 'visible', timeout: 15_000 });
  await waitVariant(t, 'weather', 'forecast');
  await t.shot('20-weather-forecast');

  // --- full page: switching to 大字横幅 toasts and keeps the layout ------
  const fullPage = [];
  for (let y = 0; y < 8; y += 2) {
    for (let x = 0; x < 16; x += 2) {
      const index = (y / 2) * 8 + x / 2;
      fullPage.push(
        index === 0
          ? { ...clockItem }
          : {
              i: `full-${index}`,
              x,
              y,
              w: 2,
              h: 2,
              type: 'shortcut',
              pinned: true,
              data: { title: `S${index}`, url: `https://example.com/${index}` },
            },
      );
    }
  }
  await t.clearAll();
  await t.seedStorage({ [LAYOUT_KEY]: JSON.stringify({ state: state([fullPage]), version: 5 }) });
  await t.reload();
  await enterEditMode(t);
  const fullMenu = await openAppearance(t, 'clock');
  await fullMenu.getByText('大字横幅 (4×2)', { exact: true }).click();
  await t.page
    .getByTestId('toaster')
    .getByText('当前页空间不足，无法切换为该样式', { exact: true })
    .waitFor({ timeout: 10_000 });
  await t.page.waitForTimeout(500);
  t.assert((await readVariant(t, 'clock')) !== 'wide', '空间不足时不应写入 wide');
  await t.shot('30-full-page-toast');
}
