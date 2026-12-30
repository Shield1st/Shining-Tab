// 离线视觉完整性门禁 5：搜索栏打开引擎菜单后，聚焦搜索输入框必须立即关闭引擎菜单，避免与联想下拉列表层叠遮挡。
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  assertElementClickableTopmost,
  waitForVisualSettle,
} from '../helpers/visualAssertions.mjs';

const FIXTURES = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../fixtures');
const LAYOUT_KEY = 'shining-layout-storage';

const makeState = (colorId) => ({
  pages: [
    [
      { i: 'clock', x: 2, y: 0, w: 2, h: 2, type: 'clock', pinned: true, data: { variant: 'default' } },
      { i: 'search', x: 4, y: 0, w: 8, h: 1, type: 'search', pinned: true, data: { variant: 'default' } },
    ],
  ],
  currentPage: 0,
  general: {
    searchEngine: 'baidu',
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
    search: { suggest: true },
  },
});

export default async function visualGateSearchMenus(t) {
  // Unload the default-state initial page (which defaults to Bing wallpaper) before monitoring requests.
  await t.clearAll();

  const externalRequests = [];
  t.page.on('request', (req) => {
    const url = req.url();
    if (!url.startsWith('chrome-extension://') && !url.startsWith('data:') && !url.startsWith('blob:')) {
      if (!url.includes('suggestion.baidu.com')) {
        externalRequests.push(url);
      }
    }
  });

  await t.route('**/suggestion.baidu.com/su*', () => ({
    path: path.join(FIXTURES, 'suggest-baidu.json'),
    contentType: 'application/json',
  }));

  for (const mode of [
    { scheme: 'light', colorId: 'mist', label: '浅色模式' },
    { scheme: 'dark', colorId: 'midnight', label: '深色模式' },
  ]) {
    await t.page.emulateMedia({ colorScheme: mode.scheme });
    await t.page.setViewportSize({ width: 1280, height: 800 });
    await t.clearAll();
    await t.seedStorage({
      [LAYOUT_KEY]: JSON.stringify({ state: makeState(mode.colorId), version: 5 }),
    });
    await t.reload();
    await waitForVisualSettle(t.page, 250);

    // 1. Open search engine menu
    const engineBtn = t.page.getByTestId('search-engine-button');
    const engineMenu = t.page.getByTestId('search-engine-menu');
    await engineBtn.click();
    await engineMenu.waitFor({ state: 'visible' });
    await waitForVisualSettle(t.page, 150);

    // 2. Focus search input -> engine menu must close immediately
    const searchInput = t.page.locator('[data-search-input]');
    await searchInput.click();
    await waitForVisualSettle(t.page, 150);
    await t.shot(`search-focus-${mode.scheme}`);

    const menuStillVisible = (await engineMenu.count()) > 0 && (await engineMenu.isVisible());
    t.assert(
      !menuStillVisible,
      `${mode.label} - 聚焦搜索输入框后，已打开的搜索引擎下拉菜单（search-engine-menu）仍保持可见，未自动关闭`,
    );

    // 3. Type query to trigger suggestions -> suggestions must be visible, topmost, and engine menu closed
    await searchInput.fill('re');
    const suggestions = t.page.getByTestId('search-suggestions');
    await suggestions.waitFor({ state: 'visible', timeout: 10_000 });
    await waitForVisualSettle(t.page, 150);

    const menuOverSuggestions = (await engineMenu.count()) > 0 && (await engineMenu.isVisible());
    t.assert(
      !menuOverSuggestions,
      `${mode.label} - 搜索联想列表展开时，搜索引擎菜单仍未关闭并发生层叠`,
    );

    await assertElementClickableTopmost(t.page, suggestions, {
      label: `${mode.label} - 搜索联想下拉列表`,
    });
  }

  t.assert(externalRequests.length === 0, `搜索菜单门禁应 100% 离线运行，但检测到外部请求：${externalRequests.join(', ')}`);
  t.assert(t.pageErrors.length === 0, `页面存在未捕获错误：${t.pageErrors.map(String).join('; ')}`);
}
