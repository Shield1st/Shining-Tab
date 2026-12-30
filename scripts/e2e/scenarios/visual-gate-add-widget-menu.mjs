// 离线视觉完整性门禁 4：编辑模式下 AddWidgetMenu 必须紧贴「添加」按钮正下方锚定，不得发生水平漂移。
import {
  assertElementClickableTopmost,
  waitForVisualSettle,
} from '../helpers/visualAssertions.mjs';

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

export default async function visualGateAddWidgetMenu(t) {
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
    const addButton = t.page.getByTestId('add-widget-button');
    await addButton.waitFor({ state: 'visible' });
    await waitForVisualSettle(t.page, 200);

    await addButton.click();
    const menu = t.page.getByTestId('add-widget-menu');
    await menu.waitFor({ state: 'visible' });
    await waitForVisualSettle(t.page, 200);
    await t.shot(`add-widget-menu-${mode.scheme}`);

    await assertElementClickableTopmost(t.page, menu, {
      label: `${mode.label} - AddWidgetMenu 组件库菜单`,
    });

    const btnBox = await addButton.boundingBox();
    const menuBox = await menu.boundingBox();
    t.assert(btnBox && menuBox, `${mode.label}：未能获取添加按钮或菜单的边界框`);

    const anchorErrors = [];

    // Vertical anchoring: menu top should sit directly below the button (gap 0..24px)
    const verticalGap = menuBox.y - (btnBox.y + btnBox.height);
    if (verticalGap < -2 || verticalGap > 24) {
      anchorErrors.push(
        `纵向未紧贴「添加」按钮下方（按钮底部=${Math.round(btnBox.y + btnBox.height)}px，菜单顶部=${Math.round(menuBox.y)}px，间距=${Math.round(verticalGap)}px，期望 -2..24px）`,
      );
    }

    // Horizontal anchoring: menu must align under the button (left-aligned, right-aligned, or centered within 24px — no detached horizontal drift)
    const btnLeft = btnBox.x;
    const btnRight = btnBox.x + btnBox.width;
    const btnCenter = btnBox.x + btnBox.width / 2;
    const menuLeft = menuBox.x;
    const menuRight = menuBox.x + menuBox.width;
    const menuCenter = menuBox.x + menuBox.width / 2;

    const alignedLeft = Math.abs(menuLeft - btnLeft) <= 24;
    const alignedRight = Math.abs(menuRight - btnRight) <= 24;
    const alignedCenter = Math.abs(menuCenter - btnCenter) <= 24;
    const horizontallyOverlapsButton = menuLeft <= btnRight && menuRight >= btnLeft;

    if (!(horizontallyOverlapsButton && (alignedLeft || alignedRight || alignedCenter))) {
      anchorErrors.push(
        `发生水平漂移，未锚定在「添加」按钮下方（按钮=[${Math.round(btnLeft)}, ${Math.round(btnRight)}]，菜单=[${Math.round(menuLeft)}, ${Math.round(menuRight)}]，右缘偏移=${Math.round(menuRight - btnRight)}px，左缘偏移=${Math.round(menuLeft - btnLeft)}px）`,
      );
    }

    t.assert(
      anchorErrors.length === 0,
      `${mode.label} - AddWidgetMenu 锚定断言失败：${anchorErrors.join('；')}`,
    );
  }

  t.assert(externalRequests.length === 0, `添加菜单锚定门禁应 100% 离线运行，但检测到外部请求：${externalRequests.join(', ')}`);
  t.assert(t.pageErrors.length === 0, `页面存在未捕获错误：${t.pageErrors.map(String).join('; ')}`);
}
