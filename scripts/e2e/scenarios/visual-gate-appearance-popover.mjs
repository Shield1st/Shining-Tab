// 离线视觉完整性门禁 2：编辑模式下非末尾组件（时钟、天气）的外观弹出菜单必须位于最顶层且可点击，不被后续兄弟卡片遮挡。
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
      // Non-last widgets whose appearance popover (right-aligned to the top-right button, 160px wide)
      // extends leftward over adjacent sibling cards rendered later in DOM order.
      { i: 'clock', x: 2, y: 0, w: 2, h: 2, type: 'clock', pinned: true, data: { variant: 'default' } },
      { i: 'weather', x: 7, y: 0, w: 2, h: 2, type: 'weather', pinned: true, data: { variant: 'default' } },
      // Adjacent sibling cards directly to the left of clock & weather (later in DOM order, zero grid overlap)
      { i: 'sibling-left-clock', x: 0, y: 0, w: 2, h: 2, type: 'calendar', pinned: false, data: { variant: 'compact' } },
      { i: 'sibling-left-weather', x: 5, y: 0, w: 2, h: 2, type: 'calendar', pinned: false, data: { variant: 'compact' } },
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
    weather: {
      locationMode: 'city',
      city: { name: '杭州', latitude: 30.29365, longitude: 120.16142, admin: '浙江省', country: '中国' },
    },
    search: { suggest: false },
  },
});

export default async function visualGateAppearancePopover(t) {
  // Unload the default-state initial page (which defaults to Bing wallpaper) before monitoring requests.
  await t.clearAll();

  const externalRequests = [];
  t.page.on('request', (req) => {
    const url = req.url();
    if (!url.startsWith('chrome-extension://') && !url.startsWith('data:') && !url.startsWith('blob:')) {
      if (!url.includes('/v1/forecast')) {
        externalRequests.push(url);
      }
    }
  });

  await t.route('**/v1/forecast*', () => ({
    path: path.join(FIXTURES, 'weather-sunny.json'),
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

    await t.page.getByTestId('edit-layout-trigger').click();
    await t.page.getByTestId('add-widget-button').waitFor({ state: 'visible' });
    await waitForVisualSettle(t.page, 300);

    for (const widgetId of ['clock', 'weather']) {
      const btn = t.page.locator(`[data-widget-id="${widgetId}"] [data-testid="widget-appearance"]`);
      await btn.waitFor({ state: 'visible' });
      await btn.click();

      const menu = t.page.getByTestId('widget-appearance-menu');
      await menu.waitFor({ state: 'visible' });
      await waitForVisualSettle(t.page, 150);
      await t.shot(`popover-${mode.scheme}-${widgetId}`);

      await assertElementClickableTopmost(t.page, menu, {
        label: `${mode.label} - ${widgetId} 外观弹出菜单`,
      });

      const options = menu.locator('button');
      const count = await options.count();
      t.assert(count >= 2, `${widgetId} 外观菜单应包含多个选项，实际 ${count}`);
      for (let i = 0; i < count; i += 1) {
        await assertElementClickableTopmost(t.page, options.nth(i), {
          label: `${mode.label} - ${widgetId} 外观菜单第 ${i + 1} 项`,
        });
      }

      // Close before checking next widget
      await t.page.keyboard.press('Escape');
      await menu.waitFor({ state: 'hidden' });
    }
  }

  t.assert(externalRequests.length === 0, `外观菜单门禁应 100% 离线运行，但检测到外部请求：${externalRequests.join(', ')}`);
  t.assert(t.pageErrors.length === 0, `页面存在未捕获错误：${t.pageErrors.map(String).join('; ')}`);
}
