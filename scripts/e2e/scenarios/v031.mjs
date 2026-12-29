// v0.3.1 用户反馈回归：16 列网格、图标三档、搜索宽度/按钮、天气去自动定位，以及验收截图。
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const FIXTURES = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../fixtures');
const LAYOUT_KEY = 'shining-layout-storage';

const HANGZHOU = {
  name: '杭州',
  latitude: 30.29365,
  longitude: 120.16142,
  admin: '浙江省',
  country: '中国',
};

const DAYS = [
  {
    startdate: '20261116',
    urlbase: '/th?id=OHR.V031',
    title: 'v0.3.1 壁纸',
    copyright: '测试版权',
    copyrightlink: 'https://example.com/v031',
  },
];

const general = {
  searchEngine: 'google',
  customSearchTemplate: 'https://www.google.com/search?q=%s',
  openInNewTab: true,
};

const wallpaper = (source = 'bing', colorId = 'midnight') => ({
  source,
  rotation: 'manual',
  paused: true,
  bingMarket: 'zh-CN',
  unsplashKey: '',
  unsplashTopic: 'wallpapers',
  unsplashCustom: '',
  unsplashOrder: 'popular',
  wallhavenTopic: 'landscape',
  wallhavenCustom: '',
  wallhavenRange: '1M',
  colorId,
  customColor: '',
  dim: 15,
  blur: 0,
});

const weatherSettings = (style = 'minimal') => ({
  locationMode: 'city',
  city: HANGZHOU,
  style,
});

const makeState = ({ pages, iconSize = 'md', wallpaperSettings = wallpaper(), weather = weatherSettings() }) => ({
  pages,
  currentPage: 0,
  general,
  wallpaper: wallpaperSettings,
  appearance: { labelStyle: 'auto', showLabels: true, iconSize },
  widgets: {
    clock: { hour24: true, showSeconds: false, showLunar: true },
    weather,
    search: { suggest: true },
  },
});

const seed = async (t, state, version = 5) => {
  await t.seedStorage({ [LAYOUT_KEY]: JSON.stringify({ state, version }) });
  await t.reload();
  await t.page.waitForSelector('.layout', { state: 'visible' });
  await t.page.waitForTimeout(500);
};

const readStored = (t) => t.evalExt(async (key) => JSON.parse((await chrome.storage.local.get(key))[key]), LAYOUT_KEY);

const waitStored = async (t, predicate, label) => {
  const started = Date.now();
  while (Date.now() - started < 10_000) {
    const stored = await readStored(t);
    if (predicate(stored)) return stored;
    await t.page.waitForTimeout(100);
  }
  throw new Error(`等待持久化超时: ${label} (${JSON.stringify(await readStored(t))})`);
};

const enterEditMode = async (t) => {
  await t.page.locator('button[title="Edit Layout"]').click();
  await t.page.waitForTimeout(400);
};

const openSearchAppearance = async (t) => {
  await t.page.locator('[data-widget-id="search"] [data-testid="widget-appearance"]').click();
  await t.page.locator('[data-widget-id="search"] [data-testid="widget-appearance-menu"]').waitFor({ state: 'visible' });
};

const openSettings = async (t, tab = 'widgets') => {
  await t.page.locator('button[title="Settings"]').click();
  await t.page.getByTestId('settings-drawer').waitFor({ state: 'visible' });
  await t.page.getByTestId(`settings-tab-${tab}`).click();
};

const closeSettings = async (t) => {
  await t.page.keyboard.press('Escape');
  await t.page.getByTestId('settings-drawer').waitFor({ state: 'hidden' });
};

const shotWidget = async (t, widgetId, name) => {
  const file = path.join(t.outDir, `${name}.png`);
  await t.page.locator(`[data-widget-id="${widgetId}"]`).screenshot({ path: file, animations: 'disabled' });
  t.log(`截图 ${file}`);
  return file;
};

const shotSearch = async (t, name) => {
  const clip = await t.page.evaluate(() => {
    const rect = document.querySelector('[data-testid="search-widget"]').getBoundingClientRect();
    return { x: Math.max(0, rect.left - 12), y: Math.max(0, rect.top - 12), width: rect.width + 24, height: rect.height + 24 };
  });
  const file = path.join(t.outDir, `${name}.png`);
  await t.page.screenshot({ path: file, clip, animations: 'disabled' });
  t.log(`截图 ${file}`);
  return file;
};

const iconWidth = (t) =>
  t.page.locator('[data-widget-type="shortcut"] [data-shortcut-icon-root]').first().evaluate((el) => el.getBoundingClientRect().width);

const layoutWidth = (t) => t.page.locator('.layout').evaluate((el) => el.getBoundingClientRect().width);

export default async function v031(t) {
  await t.page.setViewportSize({ width: 1920, height: 1080 });

  await t.page.addInitScript(() => {
    window.__openedUrls = [];
    window.open = (url) => {
      window.__openedUrls.push(String(url));
      return null;
    };
  });

  await t.route('**/HPImageArchive.aspx*', (_route, request) => {
    const idx = new URL(request.url()).searchParams.get('idx');
    return {
      contentType: 'application/json',
      body: JSON.stringify({ images: idx === '0' ? DAYS : [] }),
    };
  });
  await t.route('**/*_UHD.jpg', () => ({ path: path.join(FIXTURES, 'wallpaper-bing.jpg') }));
  await t.route('**/v1/forecast*', () => ({
    path: path.join(FIXTURES, 'weather-sunny.json'),
    contentType: 'application/json',
  }));
  await t.route('**/suggestion.baidu.com/su*', () => ({
    path: path.join(FIXTURES, 'suggest-baidu.json'),
    contentType: 'application/json',
  }));

  // 新用户默认页：16 列几何，搜索 8×1 variant=default，全部 pinned。
  await t.clearAll();
  await t.reload();
  await t.page.waitForSelector('.layout', { state: 'visible' });
  await t.page.waitForFunction(
    async (key) => Boolean((await chrome.storage.local.get(key))[key]),
    LAYOUT_KEY,
  );
  const fresh = await readStored(t);
  const freshPage = fresh.state.pages[0];
  const freshById = Object.fromEntries(freshPage.map((item) => [item.i, item]));
  t.assert(freshById.clock?.x === 2 && freshById.clock?.w === 2 && freshById.clock?.pinned === true, `默认时钟应为 (2,0) 2×2 pinned，实际 ${JSON.stringify(freshById.clock)}`);
  t.assert(
    freshById.search?.x === 5 && freshById.search?.w === 8 && freshById.search?.h === 1 &&
      freshById.search?.data?.variant === 'default' && freshById.search?.pinned === true,
    `默认搜索应为 (5,0) 8×1 default pinned，实际 ${JSON.stringify(freshById.search)}`,
  );
  t.assert(freshById.weather?.x === 14 && freshById.weather?.w === 2 && freshById.weather?.pinned === true, `默认天气应为 (14,0) 2×2 pinned，实际 ${JSON.stringify(freshById.weather)}`);

  // ⑤ 旧 v4 布局：所有 x +2，search 按宽度推断 short。
  await seed(
    t,
    makeState({
      pages: [
        [
          { i: 'clock', x: 0, y: 0, w: 2, h: 2, type: 'clock', pinned: true },
          { i: 'search', x: 3, y: 0, w: 6, h: 1, type: 'search', pinned: true },
          { i: 'weather', x: 10, y: 0, w: 2, h: 2, type: 'weather', pinned: true },
        ],
      ],
      weather: { locationMode: 'city', city: null },
    }),
    4,
  );
  const migrated = await waitStored(t, (stored) => stored.version === 5, 'v5 迁移');
  const migratedSearch = migrated.state.pages[0].find((item) => item.i === 'search');
  t.assert(migratedSearch?.x === 5 && migratedSearch?.w === 6, `v4 搜索应平移到 x=5 w=6，实际 ${JSON.stringify(migratedSearch)}`);
  t.assert(migratedSearch?.data?.variant === 'short', `v4 搜索宽度 6 应推断为 short，实际 ${JSON.stringify(migratedSearch?.data)}`);
  t.assert(
    migrated.state.pages[0].find((item) => item.i === 'clock')?.x === 2,
    `v4 时钟应平移到 x=2，实际 ${JSON.stringify(migrated.state.pages[0])}`,
  );
  t.assert(
    migrated.state.widgets.weather.locationMode === 'city' && !('style' in migrated.state.widgets.weather),
    `天气设置应迁移为 city（无 style），实际 ${JSON.stringify(migrated.state.widgets.weather)}`,
  );

  // ① 1920×1080：网格宽 1816，小/中/大图标 46/56/67。
  const shortcutPage = [
    { i: 'sc', x: 2, y: 0, w: 1, h: 1, type: 'shortcut', pinned: false, data: { title: 'GitHub', url: 'https://github.com' } },
  ];
  for (const [size, expected] of [
    ['sm', 46],
    ['md', 56],
    ['lg', 67],
  ]) {
    await seed(t, makeState({ pages: [shortcutPage], iconSize: size }));
    const width = await layoutWidth(t);
    t.assert(Math.abs(width - 1816) <= 1, `1920×1080 网格宽应为 1816，实际 ${width}`);
    const icon = await iconWidth(t);
    t.assert(Math.abs(icon - expected) <= 1, `${size} 图标宽应为 ${expected}±1，实际 ${icon}`);
    t.log(`ICON ${size}`, icon);
  }

  // ② 搜索宽度：默认 8 列 → 长 10 列。
  const searchPage = [
    { i: 'search', x: 2, y: 0, w: 8, h: 1, type: 'search', pinned: true, data: { variant: 'default' } },
  ];
  await seed(t, makeState({ pages: [searchPage] }));
  await enterEditMode(t);
  await openSearchAppearance(t);
  await t.page.locator('[data-widget-id="search"] [data-testid="widget-appearance-menu"]').getByText('长 (10×1)', { exact: true }).click();
  await waitStored(t, (stored) => stored.state.pages[0][0]?.data?.variant === 'long', '搜索 variant=long');
  await t.page.waitForTimeout(400);
  const longWidth = await t.page.locator('[data-widget-id="search"]').evaluate((el) => el.getBoundingClientRect().width);
  t.assert(Math.abs(longWidth - 1126) <= 1, `1920 下 10 列搜索宽应为 1126，实际 ${longWidth}`);
  t.assert((await readStored(t)).state.pages[0][0].w === 10, '长搜索应持久化 w=10');
  await t.shot('10-search-long');

  // ② 满页时切换到 长 → toast 且布局不变。
  const fullPage = [
    { i: 'search', x: 0, y: 0, w: 8, h: 1, type: 'search', pinned: true, data: { variant: 'default' } },
  ];
  for (let y = 0; y < 8; y += 1) {
    for (let x = 0; x < 16; x += 1) {
      if (y === 0 && x < 8) continue;
      fullPage.push({
        i: `full-${x}-${y}`,
        x,
        y,
        w: 1,
        h: 1,
        type: 'shortcut',
        pinned: false,
        data: { title: `S${x}-${y}`, url: `https://s${x}-${y}.example` },
      });
    }
  }
  await seed(t, makeState({ pages: [fullPage] }));
  await enterEditMode(t);
  await openSearchAppearance(t);
  await t.page.locator('[data-widget-id="search"] [data-testid="widget-appearance-menu"]').getByText('长 (10×1)', { exact: true }).click();
  await t.page.getByText('当前页空间不足，无法切换为该样式', { exact: true }).waitFor({ timeout: 10_000 });
  await t.page.waitForTimeout(400);
  const afterFull = await readStored(t);
  t.assert(
    afterFull.state.pages[0].find((item) => item.i === 'search')?.w === 8 &&
      afterFull.state.pages[0].find((item) => item.i === 'search')?.data?.variant === 'default',
    `满页切换应保持 8 列 default，实际 ${JSON.stringify(afterFull.state.pages[0].find((item) => item.i === 'search'))}`,
  );
  await t.shot('11-search-long-toast');

  // ③ 搜索按钮：空输入无效；有内容时等同回车。
  await seed(t, makeState({ pages: [searchPage] }));
  const submit = t.page.getByTestId('search-submit');
  await submit.waitFor({ state: 'visible' });
  t.assert(await submit.isDisabled(), '空输入时搜索按钮应禁用（半透明无效）');
  await submit.evaluate((el) => el.click());
  t.assert((await t.page.evaluate(() => window.__openedUrls)).length === 0, '空输入点击搜索按钮不应打开任何地址');
  await shotSearch(t, '40-search-empty');

  const input = t.page.locator('[data-search-input]');
  await input.fill('abc');
  await t.assert(!(await submit.isDisabled()), '有内容时搜索按钮应可点击');
  await shotSearch(t, '41-search-content');
  await submit.click();
  const opened = await t.page.evaluate(() => window.__openedUrls);
  t.assert(
    opened.at(-1) === 'https://www.google.com/search?q=abc',
    `搜索按钮应打开引擎地址，实际 ${opened.join(', ')}`,
  );

  // ④ 天气设置：无自动定位、无样式选项（2026-11-17 删除卡片样式）。
  const weatherPage = [
    { i: 'weather', x: 2, y: 0, w: 2, h: 2, type: 'weather', pinned: true, data: { variant: 'default' } },
  ];
  await seed(t, makeState({ pages: [weatherPage], weather: weatherSettings() }));
  await t.page.getByTestId('weather-current').waitFor({ state: 'visible' });
  await openSettings(t, 'widgets');
  const panel = t.page.getByTestId('settings-panel-widgets');
  t.assert((await panel.getByText('自动定位', { exact: true }).count()) === 0, '天气设置不应再有自动定位选项');
  t.assert((await panel.getByTestId('weather-location-auto').count()) === 0, '天气设置不应再有自动定位按钮');
  t.assert((await panel.getByText('样式', { exact: true }).count()) === 0, '天气设置不应再有样式选项');
  t.assert((await panel.getByTestId('weather-style-minimal').count()) === 0, '天气样式控件应已删除');
  t.assert((await readStored(t)).state.widgets.weather.style === undefined, '天气设置不应持久化 style');
  await closeSettings(t);
  await t.page.getByTestId('weather-current').waitFor({ state: 'visible' });
  await shotWidget(t, 'weather', '30-weather-minimal');

  // 截图：1920×1080 默认壁纸 + 简约天气 + 时钟 + 搜索 + 12 个快捷方式。
  const fullShortcuts = Array.from({ length: 12 }, (_, index) => ({
    i: `home-${index + 1}`,
    x: 2 + index,
    y: 3,
    w: 1,
    h: 1,
    type: 'shortcut',
    pinned: false,
    data: {
      title: ['GitHub', 'Bilibili', '知乎', 'Gmail', 'Figma', 'YouTube', 'Notion', 'Linear', 'Dribbble', 'Twitter', 'Reddit', 'Stack'][index],
      url: `https://example.com/${index + 1}`,
    },
  }));
  await seed(
    t,
    makeState({
      pages: [
        [
          { i: 'clock', x: 2, y: 0, w: 2, h: 2, type: 'clock', pinned: true },
          { i: 'search', x: 5, y: 0, w: 8, h: 1, type: 'search', pinned: true, data: { variant: 'default' } },
          { i: 'weather', x: 14, y: 0, w: 2, h: 2, type: 'weather', pinned: true, data: { variant: 'default' } },
          ...fullShortcuts,
        ],
      ],
      weather: weatherSettings(),
    }),
  );
  await t.page.getByTestId('weather-current').waitFor({ state: 'visible' });
  await t.page.waitForTimeout(600);
  await t.shot('00-full-1920');

  // 截图：简约天气三视图 × 深/浅 tone（午夜 = 白字，晨雾 = 深字）。
  const weatherViews = [
    { id: 'weather-banner', x: 2, y: 0, w: 2, h: 1, variant: 'banner' },
    { id: 'weather-current', x: 2, y: 2, w: 2, h: 2, variant: 'default' },
    { id: 'weather-forecast', x: 5, y: 1, w: 4, h: 2, variant: 'forecast' },
  ];
  for (const [tone, colorId] of [
    ['light', 'midnight'],
    ['dark', 'mist'],
  ]) {
    await seed(
      t,
      makeState({
        pages: [
          weatherViews.map((view) => ({
            i: view.id,
            x: view.x,
            y: view.y,
            w: view.w,
            h: view.h,
            type: 'weather',
            pinned: true,
            data: { variant: view.variant },
          })),
        ],
        wallpaperSettings: wallpaper('color', colorId),
        weather: weatherSettings(),
      }),
    );
    await t.page.getByTestId('weather-current').waitFor({ state: 'visible' });
    await t.page.waitForTimeout(400);
    const domTone = await t.page.evaluate(() => document.documentElement.dataset.tone);
    t.assert(domTone === tone, `${colorId} 的 tone 应为 ${tone}，实际 ${domTone}`);
    for (const view of weatherViews) {
      await shotWidget(t, view.id, `2${tone === 'light' ? '0' : '1'}-weather-minimal-${view.id.replace('weather-', '')}-${colorId}`);
    }
  }

  t.log('v031 OK');
}
