// 离线视觉完整性门禁 3：多页布局下删除组件触发撤销 Toast 时，Toaster 与 PageIndicator 必须零边界框重叠。
import {
  assertElementClickableTopmost,
  assertNoBoundingBoxOverlap,
  waitForVisualSettle,
} from '../helpers/visualAssertions.mjs';

const LAYOUT_KEY = 'shining-layout-storage';

const makeState = (colorId) => ({
  pages: [
    [
      { i: 'clock', x: 2, y: 0, w: 2, h: 2, type: 'clock', pinned: true, data: { variant: 'default' } },
      { i: 'sc-del', x: 6, y: 2, w: 1, h: 1, type: 'shortcut', pinned: false, data: { title: '博客', url: 'https://blog.example.com', iconMode: 'letter' } },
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

export default async function visualGateToastOverlap(t) {
  // Unload the default-state initial page (which defaults to Bing wallpaper) before monitoring requests.
  await t.clearAll();

  const externalRequests = [];
  t.page.on('request', (req) => {
    const url = req.url();
    if (!url.startsWith('chrome-extension://') && !url.startsWith('data:') && !url.startsWith('blob:')) {
      externalRequests.push(url);
    }
  });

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

    await t.page.getByTestId('edit-layout-trigger').click();
    await t.page.getByTestId('add-widget-button').waitFor({ state: 'visible' });
    await waitForVisualSettle(t.page, 200);

    const shortcut = t.page.locator('[data-widget-id="sc-del"]');
    await shortcut.locator('button[title="删除"]').click();

    const toaster = t.page.getByTestId('toaster');
    const pageIndicator = t.page.getByTestId('workspace-switcher');
    await toaster.waitFor({ state: 'visible' });
    await pageIndicator.waitFor({ state: 'visible' });
    await waitForVisualSettle(t.page, 200);
    await t.shot(`toast-overlap-${mode.scheme}`);

    await assertNoBoundingBoxOverlap(t.page, toaster, pageIndicator, {
      labelA: `${mode.label} - 撤销提示 Toaster`,
      labelB: `${mode.label} - 分页指示器 PageIndicator`,
    });

    await assertElementClickableTopmost(t.page, toaster.getByTestId('toast-action'), {
      label: `${mode.label} - 撤销按钮`,
    });
  }

  t.assert(externalRequests.length === 0, `Toast 防重叠门禁应 100% 离线运行，但检测到外部请求：${externalRequests.join(', ')}`);
  t.assert(t.pageErrors.length === 0, `页面存在未捕获错误：${t.pageErrors.map(String).join('; ')}`);
}
