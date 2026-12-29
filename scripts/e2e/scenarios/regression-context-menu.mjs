// 回归：1280×800 下右键菜单防裁切、二级菜单左翻、键盘导航/Escape 关闭、DeletePageDialog 屏蔽右键菜单。
const LAYOUT_KEY = 'shining-layout-storage';
const FIXTURES = 'scripts/e2e/fixtures';
const MARGIN = 8;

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

async function assertWithinViewport(t, locator, label) {
  const box = await locator.boundingBox();
  const viewport = t.page.viewportSize();
  t.assert(box !== null, `${label} 应可见`);
  t.assert(
    box.x >= MARGIN - 0.5 &&
      box.y >= MARGIN - 0.5 &&
      box.x + box.width <= viewport.width - MARGIN + 0.5 &&
      box.y + box.height <= viewport.height - MARGIN + 0.5,
    `${label} 越界: box=${JSON.stringify(box)}, viewport=${JSON.stringify(viewport)}`,
  );
  return box;
}

export default async function regressionContextMenu(t) {
  await t.page.setViewportSize({ width: 1280, height: 800 });

  await t.route('**/v1/forecast*', () => ({
    path: `${FIXTURES}/weather-sunny.json`,
    contentType: 'application/json',
  }));

  const weatherNearRight = {
    i: 'weather-right',
    x: 14,
    y: 0,
    w: 2,
    h: 2,
    type: 'weather',
    pinned: true,
    data: { variant: 'default' },
  };
  const pageTwoItem = {
    i: 'clock-p2',
    x: 0,
    y: 0,
    w: 2,
    h: 2,
    type: 'clock',
    pinned: true,
    data: { variant: 'default' },
  };

  await t.clearAll();
  await t.seedStorage({
    [LAYOUT_KEY]: JSON.stringify({ state: state([[weatherNearRight], [pageTwoItem]]), version: 5 }),
  });
  await t.reload();

  // 1. Right-click Weather widget near right edge and open 更改外观 submenu -> flips left inside [8, viewport - 8]
  const weatherWidget = t.page.locator('[data-widget-id="weather-right"]');
  await weatherWidget.waitFor({ state: 'visible', timeout: 10_000 });
  await weatherWidget.click({ button: 'right' });

  const widgetMenu = t.page.getByTestId('context-menu');
  await widgetMenu.waitFor({ state: 'visible', timeout: 10_000 });
  const widgetMenuBox = await assertWithinViewport(t, widgetMenu, '天气组件右键菜单');

  await widgetMenu.getByRole('menuitem', { name: '更改外观' }).hover();
  const appearanceSubmenu = t.page.getByTestId('context-submenu-appearance');
  await appearanceSubmenu.waitFor({ state: 'visible', timeout: 10_000 });
  const appearanceBox = await assertWithinViewport(t, appearanceSubmenu, '更改外观二级菜单');
  t.assert(
    (await appearanceSubmenu.getAttribute('data-submenu-side')) === 'left',
    '右侧边缘的更改外观二级菜单应向左翻转',
  );
  t.assert(
    appearanceBox.x + appearanceBox.width <= widgetMenuBox.x + 1,
    `左翻二级菜单应在主菜单左侧: sub=${JSON.stringify(appearanceBox)}, root=${JSON.stringify(widgetMenuBox)}`,
  );
  await t.shot('10-weather-context-menu-flipped');

  // Escape closes submenu first, second Escape closes root menu
  await t.page.keyboard.press('Escape');
  await appearanceSubmenu.waitFor({ state: 'hidden', timeout: 5_000 });
  t.assert(await widgetMenu.isVisible(), '第一次按 Escape 应只关闭二级菜单');

  await t.page.keyboard.press('Escape');
  await widgetMenu.waitFor({ state: 'hidden', timeout: 5_000 });

  // 2. Right-click desktop near bottom-right (1200, 750) -> clamps inside viewport & flips 添加组件 left
  await t.page.mouse.click(1200, 750, { button: 'right' });
  const desktopMenu = t.page.getByTestId('context-menu');
  await desktopMenu.waitFor({ state: 'visible', timeout: 10_000 });
  await assertWithinViewport(t, desktopMenu, '右下角桌面右键菜单');

  // Keyboard navigation: ArrowDown -> 添加网页快捷方式, ArrowDown -> 添加组件, ArrowRight -> open submenu
  await t.page.keyboard.press('ArrowDown');
  await t.page.keyboard.press('ArrowDown');
  await t.page.keyboard.press('ArrowRight');

  const addWidgetSubmenu = t.page.getByTestId('context-submenu-add-widget');
  await addWidgetSubmenu.waitFor({ state: 'visible', timeout: 10_000 });
  await assertWithinViewport(t, addWidgetSubmenu, '添加组件二级菜单');
  t.assert(
    (await addWidgetSubmenu.getAttribute('data-submenu-side')) === 'left',
    '右下角的添加组件二级菜单应向左翻转',
  );
  await t.shot('20-desktop-context-menu-bottom-right');

  // Activate 时钟 via Enter
  await t.page.keyboard.press('Enter');
  await desktopMenu.waitFor({ state: 'hidden', timeout: 5_000 });
  t.assert(
    (await t.page.locator('[data-widget-id^="clock-"]').count()) >= 1,
    '键盘 Enter 应成功添加时钟组件',
  );

  // 3. Right-clicking DeletePageDialog card body never opens ContextMenu
  await t.page.locator('button[title="Edit Layout"]').click();
  await t.page.waitForTimeout(300);
  // Switch to page 2 (page 1 cannot be deleted)
  await t.page.locator('.fixed.bottom-8 button.rounded-full').nth(1).click();
  await t.page.waitForTimeout(200);
  const deletePageButton = t.page.locator('button[title="删除当前页"]');
  await deletePageButton.waitFor({ state: 'visible', timeout: 10_000 });
  await deletePageButton.click();

  const dialog = t.page.getByRole('dialog');
  await dialog.waitFor({ state: 'visible', timeout: 10_000 });
  await dialog.getByText('删除页面').click({ button: 'right' });
  await t.page.waitForTimeout(200);
  t.assert(
    (await t.page.getByTestId('context-menu').count()) === 0,
    '在删除页面弹窗上右键不应弹出桌面菜单',
  );
  await t.shot('30-delete-page-dialog-no-context-menu');
}
