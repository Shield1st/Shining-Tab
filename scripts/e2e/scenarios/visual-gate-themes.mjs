// 离线视觉完整性门禁 1：精选主题预设与自定义微调在浅色/深色模式下必须真实作用于画布控件的计算样式。
// 覆盖控件：搜索栏表面与提交按钮、顶栏工具胶囊、编辑模式「添加」按钮、命令面板、分页指示器胶囊与当前页圆点。
import {
  assertComputedSurfaceToken,
  waitForVisualSettle,
} from '../helpers/visualAssertions.mjs';

const LAYOUT_KEY = 'shining-layout-storage';

const makeState = (colorId) => ({
  pages: [
    [
      { i: 'clock', x: 2, y: 0, w: 2, h: 2, type: 'clock', pinned: true, data: { variant: 'default' } },
      { i: 'search', x: 4, y: 0, w: 8, h: 1, type: 'search', pinned: true, data: { variant: 'default' } },
    ],
    [
      { i: 'sc-p2', x: 2, y: 2, w: 1, h: 1, type: 'shortcut', pinned: false, data: { title: 'MDN', url: 'https://developer.mozilla.org', iconMode: 'letter' } },
    ],
  ],
  currentPage: 0,
  general: {
    searchEngine: 'google',
    customSearchTemplate: 'https://www.google.com/search?q=%s',
    openInNewTab: true,
  },
  wallpaper: {
    source: 'color',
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
  },
  appearance: {
    labelStyle: 'auto',
    showLabels: true,
    iconSize: 'md',
    themePreset: 'aurora',
    glassBlur: 24,
    widgetRadius: 'pill',
    accentColor: 'indigo',
  },
  widgets: {
    clock: { hour24: true, showSeconds: false, showLunar: true },
    weather: { locationMode: 'city', city: null },
    search: { suggest: false },
  },
});

async function openAppearanceTab(page) {
  await page.getByTestId('settings-trigger').click();
  await page.getByTestId('settings-drawer').waitFor({ state: 'visible' });
  await page.getByTestId('settings-tab-appearance').click();
  await page.getByTestId('settings-panel-appearance').waitFor({ state: 'visible' });
}

async function closeSettings(page) {
  await page.keyboard.press('Escape');
  await page.getByTestId('settings-drawer').waitFor({ state: 'hidden' });
  await waitForVisualSettle(page, 200);
}

async function verifyCanvasControls(t, labelPrefix, expected) {
  // 1. Search pill surface + active submit button
  const searchInput = t.page.locator('[data-search-input]');
  await searchInput.fill('shining');
  await waitForVisualSettle(t.page, 100);

  await assertComputedSurfaceToken(
    t.page,
    t.page.getByTestId('search-pill-surface'),
    {
      backgroundColor: expected.glassBg,
      backdropBlurPx: expected.glassBlur,
      matchesRootToken: { backgroundColor: '--glass-bg', backdropBlur: '--glass-blur' },
    },
    { label: `${labelPrefix} - 搜索栏玻璃表面` },
  );

  await assertComputedSurfaceToken(
    t.page,
    t.page.getByTestId('search-submit'),
    {
      backgroundColor: expected.accent,
      matchesRootToken: { backgroundColor: '--accent' },
    },
    { label: `${labelPrefix} - 搜索提交按钮强调色` },
  );

  await searchInput.fill('');

  // 2. Top-right toolbar pill
  await assertComputedSurfaceToken(
    t.page,
    t.page.getByTestId('top-toolbar'),
    {
      backgroundColor: expected.glassBg,
      backdropBlurPx: expected.glassBlur,
      matchesRootToken: { backgroundColor: '--glass-bg', backdropBlur: '--glass-blur' },
    },
    { label: `${labelPrefix} - 顶栏工具胶囊` },
  );

  // 3. Active page indicator pill & active dot
  await assertComputedSurfaceToken(
    t.page,
    t.page.getByTestId('page-indicator'),
    {
      backgroundColor: expected.glassBg,
      backdropBlurPx: expected.glassBlur,
      matchesRootToken: { backgroundColor: '--glass-bg', backdropBlur: '--glass-blur' },
    },
    { label: `${labelPrefix} - 分页指示器胶囊` },
  );

  await assertComputedSurfaceToken(
    t.page,
    t.page.getByTestId('workspace-tab-0'),
    expected.isDark
      ? { color: '#ffffff' }
      : {
          color: expected.accent,
          matchesRootToken: { color: '--accent' },
        },
    { label: `${labelPrefix} - 分页指示器当前页标签` },
  );

  // 4. Edit-mode Add button
  await t.page.getByTestId('edit-layout-trigger').click();
  await t.page.getByTestId('add-widget-button').waitFor({ state: 'visible' });
  await waitForVisualSettle(t.page, 200);

  await assertComputedSurfaceToken(
    t.page,
    t.page.getByTestId('add-widget-button'),
    {
      backgroundColor: expected.accent,
      matchesRootToken: { backgroundColor: '--accent' },
    },
    { label: `${labelPrefix} - 编辑模式添加按钮` },
  );

  await t.page.getByTestId('edit-layout-trigger').click();
  await t.page.getByTestId('add-widget-button').waitFor({ state: 'hidden' });
  await waitForVisualSettle(t.page, 150);

  // 5. Command Palette surface
  await t.page.keyboard.press('Control+k');
  const palette = t.page.getByTestId('command-palette');
  await palette.waitFor({ state: 'visible' });
  await waitForVisualSettle(t.page, 150);

  await assertComputedSurfaceToken(
    t.page,
    palette,
    {
      backgroundColor: expected.glassBgElevated,
      backdropBlurPx: expected.glassBlur,
      borderRadius: expected.widgetRadius,
      matchesRootToken: {
        backgroundColor: '--glass-bg-elevated',
        backdropBlur: '--glass-blur',
        borderRadius: '--widget-radius',
      },
    },
    { label: `${labelPrefix} - 命令面板表面` },
  );

  await t.page.keyboard.press('Escape');
  await palette.waitFor({ state: 'hidden' });
}

export default async function visualGateThemes(t) {
  // Unload the default-state initial page (which defaults to Bing wallpaper) before monitoring requests.
  await t.clearAll();

  const externalRequests = [];
  t.page.on('request', (req) => {
    const url = req.url();
    if (!url.startsWith('chrome-extension://') && !url.startsWith('data:') && !url.startsWith('blob:')) {
      externalRequests.push(url);
    }
  });

  const modes = [
    {
      scheme: 'light',
      colorId: 'mist',
      label: '浅色模式',
      jadeBg: 'rgba(236, 246, 242, 0.72)',
      jadeBgElevated: 'rgba(238, 248, 244, 0.90)',
    },
    {
      scheme: 'dark',
      colorId: 'midnight',
      label: '深色模式',
      jadeBg: 'rgba(9, 20, 18, 0.56)',
      jadeBgElevated: 'rgba(10, 24, 21, 0.86)',
    },
  ];

  for (const mode of modes) {
    await t.page.emulateMedia({ colorScheme: mode.scheme });
    await t.page.setViewportSize({ width: 1280, height: 800 });
    await t.clearAll();
    await t.seedStorage({
      [LAYOUT_KEY]: JSON.stringify({ state: makeState(mode.colorId), version: 5 }),
    });
    await t.reload();
    await waitForVisualSettle(t.page, 250);

    // Switch to curated preset: Jade (墨玉深邃: blur=28px, radius=24px, accent=#10b981)
    await openAppearanceTab(t.page);
    await t.page.getByTestId('theme-preset-jade').click();
    await closeSettings(t.page);
    await t.shot(`themes-${mode.scheme}-jade`);

    const isDark = mode.scheme === 'dark';

    await verifyCanvasControls(t, `${mode.label}/墨玉深邃预设`, {
      isDark,
      glassBg: mode.jadeBg,
      glassBgElevated: mode.jadeBgElevated,
      glassBlur: 28,
      widgetRadius: '24px',
      accent: '#10b981',
    });

    // Switch to custom tuning: blur=8px, radius=sharp(16px), accent=rose(#f43f5e)
    // basePreset ('jade') is preserved so the Jade glass surface palette stays active.
    await openAppearanceTab(t.page);
    await t.page.getByTestId('glass-blur-slider').fill('8');
    await t.page.getByTestId('widget-radius-sharp').click();
    await t.page.getByTestId('accent-color-rose').click();
    await closeSettings(t.page);
    await t.shot(`themes-${mode.scheme}-custom`);

    await verifyCanvasControls(t, `${mode.label}/自定义微调`, {
      isDark,
      glassBg: mode.jadeBg,
      glassBgElevated: mode.jadeBgElevated,
      glassBlur: 8,
      widgetRadius: '16px',
      accent: '#f43f5e',
    });
  }

  t.assert(externalRequests.length === 0, `主题门禁应 100% 离线运行，但检测到外部请求：${externalRequests.join(', ')}`);
  t.assert(t.pageErrors.length === 0, `页面存在未捕获错误：${t.pageErrors.map(String).join('; ')}`);
}
