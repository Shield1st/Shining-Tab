// E2E：设置抽屉间距、字号与控件规范（DESIGN §7.0）。
// 1) 逐分栏与条件态量取节间距、标题→首控件、行距/行高、块标签间距、说明文字距离、字号/字重、轨道/胶囊/状态行；
// 2) 全部分栏（外观 / 组件 / 壁纸 / 搜索 / 数据）及代表性条件态在浅色与深色 UI 下校验主题计算样式；设置 E2E_SCREENSHOTS=1 时输出抽屉裁切图与拼图。
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  SETTINGS_DRAWER_SELECTORS,
  assertControls,
  assertLayout,
  formatMetricsSummary,
  formatThemeSummary,
  measureDrawer,
  shotDrawer,
  waitForDrawerSettled,
} from '../lib/spacing-audit.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FIXTURES = path.resolve(HERE, '../fixtures');
const BOOKMARKS_FIXTURE = path.join(FIXTURES, 'bookmarks-sample.html');
const LAYOUT_KEY = 'shining-layout-storage';
const THEME_DIR = 'themes';
const CAPTURE_SCREENSHOTS = process.env.E2E_SCREENSHOTS === '1';

const wallpaper = (overrides = {}) => ({
  source: 'bing',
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
  colorId: 'mist',
  customColor: '',
  dim: 15,
  blur: 0,
  ...overrides,
});

const state = (wallpaperSettings, generalOverrides = {}, appearanceOverrides = {}) => ({
  pages: [
    [
      { i: 'clock', x: 2, y: 0, w: 2, h: 2, type: 'clock', pinned: true, data: { variant: 'default' } },
      { i: 'weather', x: 14, y: 0, w: 2, h: 2, type: 'weather', pinned: true, data: { variant: 'default' } },
    ],
  ],
  currentPage: 0,
  general: {
    searchEngine: 'google',
    customSearchTemplate: 'https://www.google.com/search?q=%s',
    openInNewTab: true,
    ...generalOverrides,
  },
  wallpaper: wallpaperSettings,
  appearance: {
    labelStyle: 'auto',
    showLabels: true,
    iconSize: 'md',
    ...appearanceOverrides,
  },
  widgets: {
    clock: { hour24: true, showSeconds: false, showLunar: true },
    weather: { locationMode: 'city', city: null },
    search: { suggest: true },
  },
});

const SAMPLE_CUSTOM_ENGINES = [
  {
    id: 'engine-github',
    name: 'GitHub',
    keyword: 'gh',
    template: 'https://github.com/search?q=%s',
  },
  {
    id: 'engine-mdn',
    name: 'MDN Web Docs',
    keyword: 'mdn',
    template: 'https://developer.mozilla.org/zh-CN/search?q=%s',
  },
];

const makeOfflineBackupPayload = (wallpaperSettings = wallpaper()) => ({
  app: 'shining-tab',
  formatVersion: 2,
  exportedAt: '2026-04-01T10:00:00.000Z',
  extensionVersion: '0.4.1',
  layoutStorage: {
    version: 5,
    state: {
      ...state(wallpaperSettings),
      pages: [
        [
          { i: 'clock', x: 2, y: 0, w: 2, h: 2, type: 'clock', pinned: true, data: { variant: 'default' } },
          {
            i: 'sc-github',
            x: 2,
            y: 2,
            w: 1,
            h: 1,
            type: 'shortcut',
            pinned: false,
            data: { title: 'GitHub', url: 'https://github.com/' },
          },
        ],
      ],
    },
  },
  wallpaperLibrary: { local: [], favorites: [] },
});

const uploadValidBackup = async (t, wallpaperSettings) => {
  await t.page
    .locator('[data-testid="settings-panel-data"] input[type="file"][accept*="json"]')
    .setInputFiles({
      name: 'offline-backup.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(makeOfflineBackupPayload(wallpaperSettings))),
    });
  await t.page.getByTestId('backup-preview-card').waitFor({ state: 'visible', timeout: 10_000 });
};

const GEOCODE_RESULTS = [
  { name: '杭州', latitude: 30.2741, longitude: 120.1551, admin1: '浙江省', country: '中国' },
  { name: '杭州市', latitude: 30.25, longitude: 120.1667, admin1: '浙江省', country: '中国' },
];

/** 七个壁纸来源 + 条件态 + 其余四个分栏及全部条件态（离线，用于间距、字号与状态行）。 */
const CASES = [
  { id: 'wallpaper-bing', tab: 'wallpaper', title: '壁纸 · Bing 每日', wallpaper: wallpaper({ source: 'bing' }) },
  {
    id: 'wallpaper-unsplash-nokey',
    tab: 'wallpaper',
    title: '壁纸 · Unsplash（未填 Key）',
    wallpaper: wallpaper({ source: 'unsplash', unsplashKey: '' }),
  },
  {
    id: 'wallpaper-unsplash-key',
    tab: 'wallpaper',
    title: '壁纸 · Unsplash（已填 Key）',
    wallpaper: wallpaper({ source: 'unsplash', unsplashKey: 'demo-key-1234' }),
  },
  {
    id: 'wallpaper-unsplash-custom-edit',
    tab: 'wallpaper',
    title: '壁纸 · Unsplash（自定义关键词+修改 Key）',
    wallpaper: wallpaper({
      source: 'unsplash',
      unsplashKey: 'demo-key-1234',
      unsplashTopic: 'custom',
      unsplashCustom: 'mountain lake',
    }),
    prepare: async (t) => {
      await t.page.getByTestId('unsplash-keyword').waitFor({ state: 'visible' });
      await t.page.getByTestId('unsplash-key-status').getByRole('button', { name: '修改' }).click();
      await t.page.getByTestId('unsplash-key-input').waitFor({ state: 'visible' });
    },
  },
  {
    id: 'wallpaper-wallhaven',
    tab: 'wallpaper',
    title: '壁纸 · 精选 4K',
    // 自定义主题让关键词输入框也一起被量取。
    wallpaper: wallpaper({ source: 'wallhaven', wallhavenTopic: 'custom', wallhavenCustom: 'mountain lake' }),
  },
  { id: 'wallpaper-favorites', tab: 'wallpaper', title: '壁纸 · 我的收藏', wallpaper: wallpaper({ source: 'favorites' }) },
  { id: 'wallpaper-local', tab: 'wallpaper', title: '壁纸 · 本地图片', wallpaper: wallpaper({ source: 'local' }) },
  {
    id: 'wallpaper-color',
    tab: 'wallpaper',
    title: '壁纸 · 纯色渐变',
    wallpaper: wallpaper({ source: 'color', colorId: 'midnight' }),
  },
  { id: 'appearance', tab: 'appearance', title: '外观' },
  {
    id: 'appearance-custom-preset',
    tab: 'appearance',
    title: '外观 · 自定义预设提示',
    appearance: { themePreset: 'custom', glassBlur: 18 },
    prepare: async (t) => {
      await t.page
        .getByTestId('appearance-section-presets')
        .getByText('当前为自定义参数（基于「极光磨砂」），点击预设可恢复默认风格')
        .waitFor({ state: 'visible', timeout: 10_000 });
    },
  },
  { id: 'widgets', tab: 'widgets', title: '组件' },
  {
    id: 'widgets-clock-greeting-quote',
    tab: 'widgets',
    title: '组件 · 时钟问候与一言展开',
    prepare: async (t) => {
      await t.page.getByTestId('clock-show-greeting-switch').click();
      await t.page.getByTestId('clock-greeting-name-input').waitFor({ state: 'visible', timeout: 10_000 });
      await t.page.getByTestId('clock-show-quote-switch').click();
      await t.page.getByTestId('clock-custom-motto-input').waitFor({ state: 'visible', timeout: 10_000 });
    },
  },
  {
    id: 'widgets-city-results',
    tab: 'widgets',
    title: '组件 · 城市搜索结果',
    geocodeMode: 'results',
    prepare: async (t) => {
      await t.page.getByTestId('weather-city-input').fill('杭州');
      await t.page.getByTestId('weather-city-result-0').waitFor({ state: 'visible', timeout: 10_000 });
    },
  },
  {
    id: 'widgets-city-error',
    tab: 'widgets',
    title: '组件 · 城市搜索失败',
    geocodeMode: 'error',
    prepare: async (t) => {
      await t.page.getByTestId('weather-city-input').fill('杭州');
      await t.page
        .getByTestId('settings-panel-widgets')
        .getByText('搜索失败，请重试')
        .waitFor({ state: 'visible', timeout: 10_000 });
    },
  },
  { id: 'search', tab: 'search', title: '搜索' },
  {
    id: 'search-custom',
    tab: 'search',
    title: '搜索 · 自定义引擎',
    general: {
      searchEngine: 'custom',
      activeCustomEngineId: 'gh',
      customSearchEngines: [
        { id: 'gh', name: 'GitHub', keyword: 'gh', template: 'https://github.com/search?q=%s' },
      ],
    },
  },
  {
    id: 'search-custom-engines',
    tab: 'search',
    title: '搜索 · 自定义引擎列表',
    general: { customSearchEngines: SAMPLE_CUSTOM_ENGINES },
    prepare: async (t) => {
      await t.page.getByTestId('custom-engine-list').waitFor({ state: 'visible', timeout: 10_000 });
    },
  },
  {
    id: 'search-custom-engine-form',
    tab: 'search',
    title: '搜索 · 新增引擎表单与校验错误',
    prepare: async (t) => {
      await t.page.getByTestId('custom-engine-add-button').click();
      await t.page.getByTestId('custom-engine-form').waitFor({ state: 'visible', timeout: 10_000 });
      await t.page.getByTestId('custom-engine-save').click();
      await t.page.getByTestId('custom-engine-error').waitFor({ state: 'visible', timeout: 10_000 });
    },
  },
  { id: 'data', tab: 'data', title: '数据' },
  {
    id: 'data-status',
    tab: 'data',
    title: '数据 · 导入状态提示',
    prepare: async (t) => {
      await t.page
        .locator('[data-testid="settings-panel-data"] input[type="file"][accept*="json"]')
        .setInputFiles({
          name: 'invalid-backup.json',
          mimeType: 'application/json',
          buffer: Buffer.from('{invalid'),
        });
      await t.page
        .getByTestId('settings-panel-data')
        .getByText(/导入失败/)
        .waitFor({ state: 'visible', timeout: 10_000 });
    },
  },
  {
    id: 'data-backup-paste',
    tab: 'data',
    title: '数据 · 粘贴配置 JSON',
    prepare: async (t) => {
      await t.page.getByTestId('backup-paste-json-toggle').click();
      await t.page.getByTestId('backup-paste-card').waitFor({ state: 'visible', timeout: 10_000 });
    },
  },
  {
    id: 'data-backup-preview-overwrite',
    tab: 'data',
    title: '数据 · 备份预览（覆盖模式）',
    prepare: async (t, ctx) => {
      await uploadValidBackup(t, ctx.wallpaper);
      await t.page.getByTestId('restore-scope-layout').waitFor({ state: 'visible', timeout: 10_000 });
    },
  },
  {
    id: 'data-backup-preview-merge',
    tab: 'data',
    title: '数据 · 备份预览（合并模式）',
    prepare: async (t, ctx) => {
      await uploadValidBackup(t, ctx.wallpaper);
      await t.page.getByTestId('restore-mode-merge').click();
      await t.page
        .getByTestId('backup-preview-card')
        .getByText(/仅合并新快捷方式与文件夹内容/)
        .waitFor({ state: 'visible', timeout: 10_000 });
    },
  },
  {
    id: 'data-backup-rollback',
    tab: 'data',
    title: '数据 · 恢复后撤销状态行',
    prepare: async (t, ctx) => {
      await uploadValidBackup(t, ctx.wallpaper);
      await Promise.all([
        t.page.waitForNavigation({ waitUntil: 'load', timeout: 20_000 }),
        t.page.getByTestId('backup-preview-confirm').click(),
      ]);
      await t.page.setViewportSize({ width: 1280, height: 900 });
      await ctx.openDrawer('data');
      await t.page.getByTestId('backup-rollback-row').waitFor({ state: 'visible', timeout: 10_000 });
      await t.page.getByTestId('backup-rollback-button').waitFor({ state: 'visible', timeout: 10_000 });
    },
    verify: (t, metrics) => {
      t.assert(
        metrics.statusRows.some((row) => row.button !== null),
        '数据 · 恢复后撤销状态行：未测量到带按钮的 StatusRow',
      );
    },
  },
  {
    id: 'data-bookmarks-preview',
    tab: 'data',
    title: '数据 · 书签导入预览',
    prepare: async (t) => {
      await t.page.getByTestId('bookmarks-file-input').setInputFiles(BOOKMARKS_FIXTURE);
      await t.page.getByTestId('bookmarks-preview-card').waitFor({ state: 'visible', timeout: 10_000 });
      await t.page.getByTestId('bookmarks-folder-list').waitFor({ state: 'visible', timeout: 10_000 });
    },
  },
];

// 深色图 → 浅色字 → 浅色抽屉；浅色图 → 深色字 → 深色抽屉。
// 13–17KB 的 fixture 会被 50KB 下限挡掉，所以补零到 64KB（JPEG 解码忽略 EOI 之后的数据）。
const THEMES = {
  light: { drawer: 'light', tone: 'dark', fixture: 'bright-snow.jpg', colorId: 'mist' },
  dark: { drawer: 'dark', tone: 'light', fixture: 'black.jpg', colorId: 'midnight' },
};

const THEME_CASES = [
  { id: 'appearance', tab: 'appearance', title: '外观', source: 'color' },
  { id: 'widgets', tab: 'widgets', title: '组件', source: 'color' },
  { id: 'wallpaper-bing', tab: 'wallpaper', title: '壁纸 · Bing 每日', source: 'bing', expect: '主题壁纸' },
  {
    id: 'wallpaper-unsplash-key',
    tab: 'wallpaper',
    title: '壁纸 · Unsplash（已填 Key）',
    source: 'unsplash',
    expect: 'Alice',
  },
  // 卡片首行用的是实测图片分辨率（引擎按 blob 分析），fixture 为 1920×1080。
  { id: 'wallpaper-wallhaven', tab: 'wallpaper', title: '壁纸 · 精选 4K', source: 'wallhaven', expect: '1920×1080' },
  { id: 'search', tab: 'search', title: '搜索', source: 'color', general: { searchEngine: 'custom' } },
  {
    id: 'search-custom-engines',
    tab: 'search',
    title: '搜索 · 自定义引擎列表',
    source: 'color',
    general: { customSearchEngines: SAMPLE_CUSTOM_ENGINES },
    prepare: async (t) => {
      await t.page.getByTestId('custom-engine-list').waitFor({ state: 'visible', timeout: 10_000 });
    },
  },
  { id: 'data', tab: 'data', title: '数据', source: 'color' },
  {
    id: 'data-backup-preview',
    tab: 'data',
    title: '数据 · 备份预览',
    source: 'color',
    prepare: async (t, ctx) => {
      await uploadValidBackup(t, ctx.settings);
      await t.page.getByTestId('restore-scope-layout').waitFor({ state: 'visible', timeout: 10_000 });
    },
  },
  {
    id: 'data-backup-rollback',
    tab: 'data',
    title: '数据 · 恢复后撤销状态行',
    source: 'color',
    prepare: async (t, ctx) => {
      await uploadValidBackup(t, ctx.settings);
      await Promise.all([
        t.page.waitForNavigation({ waitUntil: 'load', timeout: 20_000 }),
        t.page.getByTestId('backup-preview-confirm').click(),
      ]);
      await t.page.setViewportSize({ width: 1280, height: 900 });
      await t.page.getByTestId('wallpaper-color').waitFor({ state: 'visible', timeout: 20_000 });
      await t.page.waitForFunction(
        (tone) => document.documentElement.dataset.tone === tone,
        ctx.spec.tone,
        { timeout: 20_000 },
      );
      await ctx.openDrawer('data');
      await t.page.getByTestId('backup-rollback-row').waitFor({ state: 'visible', timeout: 10_000 });
      await t.page.getByTestId('backup-rollback-button').waitFor({ state: 'visible', timeout: 10_000 });
    },
    verify: (t, metrics, label) => {
      t.assert(
        metrics.statusRows.some((row) => row.button !== null),
        `${label}：未测量到带按钮的 StatusRow`,
      );
    },
  },
];

const paddedJpeg = (file) => {
  const bytes = fs.readFileSync(path.join(FIXTURES, file));
  if (bytes.length >= 64 * 1024) return bytes;
  const padded = Buffer.alloc(64 * 1024);
  bytes.copy(padded);
  return padded;
};

const DAYS = [
  {
    startdate: '20261116',
    urlbase: '/th?id=OHR.Spacing',
    title: '主题壁纸',
    copyright: '主题版权（Example）',
    copyrightlink: 'https://example.com/spacing',
  },
];

const photo = {
  id: 'p1',
  width: 3840,
  height: 2160,
  alt_description: 'mountain lake',
  description: '',
  user: { name: 'Alice' },
  urls: { raw: 'https://images.unsplash.com/photo-p1' },
  links: {
    html: 'https://unsplash.com/photos/p1',
    download_location: 'https://api.unsplash.com/photos/p1/download',
  },
};

export default async function settingsSpacing(t) {
  const openDrawer = async (tab) => {
    await t.page.locator('[data-testid="settings-trigger"]').click();
    await t.page.getByTestId('settings-drawer').waitFor({ state: 'visible' });
    await t.page.getByTestId(`settings-tab-${tab}`).click();
    await t.page.getByTestId(`settings-panel-${tab}`).waitFor({ state: 'visible' });
    await waitForDrawerSettled(t, SETTINGS_DRAWER_SELECTORS.drawerSelector);
  };

  // ---------- 1. 间距 / 控件规范（离线，含全部条件态与失败状态行） ----------
  await t.clearAll();
  await t.seedStorage({ [LAYOUT_KEY]: JSON.stringify({ state: state(wallpaper()), version: 5 }) });
  await t.reload();
  await t.page.setViewportSize({ width: 1280, height: 900 });
  await t.page.locator('[data-testid="settings-trigger"]').click();
  await t.page.getByTestId('settings-drawer').waitFor({ state: 'visible' });

  // 本地图片 + 收藏：上传 3 张 fixture，再把第一张加入收藏，供“我的收藏/本地图片”两栏截图。
  await t.page.getByTestId('wallpaper-source-local').click();
  await t.page.getByTestId('local-file-input').setInputFiles([
    path.join(FIXTURES, 'wallpaper-bing.jpg'),
    path.join(FIXTURES, 'black.jpg'),
    path.join(FIXTURES, 'bright-snow.jpg'),
  ]);
  await t.page.waitForFunction(
    () => document.querySelectorAll('[data-testid="local-tile"]').length >= 3,
    undefined,
    { timeout: 60_000 },
  );
  await t.page.getByTestId('local-tile').first().locator('button').first().click();
  await t.page.waitForTimeout(500);
  await t.page.getByTestId('wallpaper-section-current').getByRole('button', { name: '收藏', exact: true }).click();
  await t.page.waitForTimeout(500);
  await t.page.keyboard.press('Escape');
  await t.page.getByTestId('settings-drawer').waitFor({ state: 'hidden' });

  let geocodeMode = null;
  await t.route('https://geocoding-api.open-meteo.com/v1/search*', async (route) => {
    if (geocodeMode === 'results') {
      return { contentType: 'application/json', body: JSON.stringify({ results: GEOCODE_RESULTS }) };
    }
    if (geocodeMode === 'error') {
      return { status: 500, contentType: 'application/json', body: JSON.stringify({ error: true }) };
    }
    await route.abort('internetdisconnected');
    return null;
  });

  const rows = [];
  let lastWallpaper = wallpaper();
  for (const item of CASES) {
    if (item.wallpaper) lastWallpaper = item.wallpaper;
    await t.seedStorage({
      [LAYOUT_KEY]: JSON.stringify({
        state: state(lastWallpaper, item.general, item.appearance),
        version: 5,
      }),
    });
    geocodeMode = item.geocodeMode ?? null;
    await t.reload();
    await t.page.setViewportSize({ width: 1280, height: 900 });
    await openDrawer(item.tab);
    if (item.prepare) {
      await item.prepare(t, { wallpaper: lastWallpaper, openDrawer });
      await waitForDrawerSettled(t, SETTINGS_DRAWER_SELECTORS.drawerSelector);
    }

    const metrics = await t.evalExt(measureDrawer, SETTINGS_DRAWER_SELECTORS);
    assertLayout(t, item.title, metrics);
    assertControls(t, item.title, metrics);
    if (item.verify) {
      item.verify(t, metrics, item.title);
    }

    rows.push({ title: item.title, metrics });
    if (CAPTURE_SCREENSHOTS) {
      await shotDrawer(t, path.join(t.outDir, `settings-${item.id}.png`), SETTINGS_DRAWER_SELECTORS);
      t.log(`截图 settings-${item.id}.png（${metrics.theme}）`);
    }
    geocodeMode = null;
  }

  // 测量表：分栏 × 指标 × 实测。
  for (const row of rows) {
    t.log(formatMetricsSummary(row.title, row.metrics));
  }

  // ---------- 2. 浅色 / 深色主题截图 + 选中段计算样式 ----------
  let currentBody = paddedJpeg(THEMES.light.fixture);
  await t.route('**/HPImageArchive.aspx*', () => ({
    contentType: 'application/json',
    body: JSON.stringify({ images: DAYS }),
  }));
  await t.route('**/*_UHD.jpg', () => ({ body: currentBody, contentType: 'image/jpeg' }));
  await t.route('https://api.unsplash.com/**', (_route, request) => {
    const url = new URL(request.url());
    if (url.pathname.endsWith('/download')) {
      return { contentType: 'application/json', body: JSON.stringify({ url: 'https://images.unsplash.com/photo-p1' }) };
    }
    return { contentType: 'application/json', body: JSON.stringify([photo]) };
  });
  await t.route('https://images.unsplash.com/**', () => ({ body: currentBody, contentType: 'image/jpeg' }));
  await t.route('https://wallhaven.cc/api/v1/search*', () => ({
    contentType: 'application/json',
    body: JSON.stringify({
      data: [
        {
          id: 'spacingwh',
          url: 'https://wallhaven.cc/w/spacingwh',
          path: 'https://w.wallhaven.cc/full/spacingwh.jpg',
          dimension_x: 3840,
          dimension_y: 2160,
          file_size: 4_000_000,
        },
      ],
      meta: { last_page: 1 },
    }),
  }));
  await t.route('https://w.wallhaven.cc/**', () => ({ body: currentBody, contentType: 'image/jpeg' }));

  const themeDir = path.join(t.outDir, THEME_DIR);
  if (CAPTURE_SCREENSHOTS) fs.mkdirSync(themeDir, { recursive: true });
  let shotIndex = 0;
  for (const item of THEME_CASES) {
    for (const theme of ['light', 'dark']) {
      const spec = THEMES[theme];
      currentBody = paddedJpeg(spec.fixture);
      const settings =
        item.source === 'color'
          ? wallpaper({ source: 'color', colorId: spec.colorId })
          : wallpaper({
              source: item.source,
              unsplashKey: item.source === 'unsplash' ? 'demo-key-1234' : '',
            });

      await t.clearAll();
      await t.seedStorage({
        [LAYOUT_KEY]: JSON.stringify({
          state: state(settings, item.general, item.appearance),
          version: 5,
        }),
      });
      await t.reload();
      await t.page.setViewportSize({ width: 1280, height: 900 });

      if (item.source === 'color') {
        await t.page.getByTestId('wallpaper-color').waitFor({ state: 'visible', timeout: 20_000 });
      } else {
        await t.page.waitForFunction(
          ({ text, tone }) => {
            const info = document.querySelector('[data-testid="wallpaper-info"]');
            return (
              document.documentElement.dataset.tone === tone && Boolean(info?.textContent?.includes(text))
            );
          },
          { text: item.expect, tone: spec.tone },
          { timeout: 45_000 },
        );
      }
      await t.page.waitForFunction(
        (tone) => document.documentElement.dataset.tone === tone,
        spec.tone,
        { timeout: 20_000 },
      );
      await t.page.waitForTimeout(300);

      await openDrawer(item.tab);
      if (item.prepare) {
        await item.prepare(t, { settings, spec, openDrawer });
        await waitForDrawerSettled(t, SETTINGS_DRAWER_SELECTORS.drawerSelector);
      }

      const label = `${theme} / ${item.title}`;
      const metrics = await t.evalExt(measureDrawer, SETTINGS_DRAWER_SELECTORS);
      t.assert(metrics.theme === theme, `${label} 抽屉主题：实测 ${metrics.theme}，期望 ${theme}`);
      assertLayout(t, label, metrics);
      assertControls(t, label, metrics);
      if (item.verify) {
        item.verify(t, metrics, label);
      }

      if (CAPTURE_SCREENSHOTS) {
        shotIndex += 1;
        const file = path.join(themeDir, `${String(shotIndex).padStart(2, '0')}-${item.id}-${theme}.png`);
        await shotDrawer(t, file, SETTINGS_DRAWER_SELECTORS);
        t.log(`截图 ${THEME_DIR}/${path.basename(file)}`);
      }
      t.log(formatThemeSummary(theme, item.title, metrics));
    }
  }

  if (CAPTURE_SCREENSHOTS) {
    execFileSync(
      process.execPath,
      [path.resolve(HERE, '../montage.mjs'), themeDir, '--cols', '2', '--out', 'themes-montage.png'],
      { stdio: 'inherit' },
    );
    t.log(`${THEME_DIR}/themes-montage.png`);
  }
}
