// 离线 E2E：验证 Portal Popover 层级、Toaster 安全区、AddWidgetMenu 锚定与 Search EngineMenu 互斥关闭。
const LAYOUT_KEY = 'shining-layout-storage';

const makeState = (pages, extra = {}) => ({
  pages,
  currentPage: 0,
  general: {
    searchEngine: 'duckduckgo',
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
    weather: { locationMode: 'city', city: null },
    search: { suggest: true },
  },
  ...extra,
});

function rectsIntersect(a, b) {
  return !(
    a.right <= b.left ||
    a.left >= b.right ||
    a.bottom <= b.top ||
    a.top >= b.bottom
  );
}

export default async function popoverIntegrity(t) {
  // Mock offline search suggestions (duckduckgo / google / bing)
  await t.route('**/ac/*', () => ({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify(['天气', ['天气预报', '天气查询', '天气雷达']]),
  }));
  await t.route('**/complete/search*', () => ({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify(['天气', ['天气预报', '天气查询', '天气雷达']]),
  }));

  const page0 = [
    // Earlier-DOM widget adjacent to later-DOM widget to test stacking context escape
    { i: 'clock-1', x: 0, y: 0, w: 2, h: 2, type: 'clock', pinned: false, data: { variant: 'default' } },
    { i: 'calendar-1', x: 2, y: 0, w: 2, h: 2, type: 'calendar', pinned: false, data: { variant: 'compact' } },
    { i: 'search-1', x: 4, y: 0, w: 8, h: 1, type: 'search', pinned: false, data: { variant: 'default' } },
    {
      i: 'sc-demo',
      x: 4,
      y: 2,
      w: 1,
      h: 1,
      type: 'shortcut',
      pinned: false,
      data: { title: '示例站点', url: 'https://example.com', iconMode: 'letter' },
    },
  ];

  await t.clearAll();
  await t.page.setViewportSize({ width: 1280, height: 800 });
  await t.seedStorage({
    [LAYOUT_KEY]: JSON.stringify({
      state: makeState([page0, []]),
      version: 5,
    }),
  });
  await t.reload();
  await t.page.waitForSelector('.layout', { state: 'visible' });

  // Start Pomodoro via ProductivityDrawer so the toolbar pill is active
  await t.page.getByTestId('productivity-trigger').click();
  await t.page.getByTestId('productivity-drawer').waitFor({ state: 'visible' });
  await t.page.getByTestId('productivity-tab-pomodoro').click();
  await t.page.getByTestId('pomodoro-toggle-btn').click();
  await t.page.keyboard.press('Escape');
  await t.page.getByTestId('productivity-drawer').waitFor({ state: 'hidden' });
  await t.page.getByTestId('pomodoro-toolbar-pill').waitFor({ state: 'visible' });

  // --- Check 1: EngineMenu closes immediately on search input click/focus and suggestions render ---
  const engineButton = t.page.getByTestId('search-engine-button');
  await engineButton.waitFor({ state: 'visible' });
  await engineButton.click();

  const engineMenu = t.page.getByTestId('search-engine-menu');
  await engineMenu.waitFor({ state: 'visible' });

  const searchInput = t.page.locator('[data-search-input]');
  await searchInput.click();
  await engineMenu.waitFor({ state: 'hidden' });

  await searchInput.fill('天气');
  const suggestions = t.page.getByTestId('search-suggestions');
  await suggestions.waitFor({ state: 'visible', timeout: 5_000 });
  await t.shot('01-search-suggestions-after-engine-menu-close');

  // Reopen EngineMenu and verify Escape dismisses it cleanly
  await engineButton.click();
  await engineMenu.waitFor({ state: 'visible' });
  await t.page.keyboard.press('Escape');
  await engineMenu.waitFor({ state: 'hidden' });

  // --- Check 2: widget-appearance-menu on earlier-DOM Clock next to later-DOM Calendar ---
  await t.page.getByTestId('edit-layout-trigger').click();
  await t.page.locator('[data-testid="edit-layout-trigger"][title="完成"]').waitFor({ state: 'visible' });
  await t.page.waitForTimeout(250);

  const clockWidget = t.page.locator('[data-widget-id="clock-1"]');
  await clockWidget.getByTestId('widget-appearance').click();

  const appearanceMenu = t.page.getByTestId('widget-appearance-menu');
  await appearanceMenu.waitFor({ state: 'visible' });

  const appearanceHitTest = await t.page.evaluate(() => {
    const menuEl = document.querySelector('[data-testid="widget-appearance-menu"]');
    if (!menuEl) return { ok: false, reason: 'menu missing' };
    const inBody = menuEl.parentElement === document.body;
    const buttons = Array.from(menuEl.querySelectorAll('button'));
    if (buttons.length === 0) return { ok: false, reason: 'no options' };
    for (const btn of buttons) {
      const r = btn.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      const hit = document.elementFromPoint(cx, cy);
      if (!hit || !menuEl.contains(hit)) {
        return {
          ok: false,
          inBody,
          reason: `obstructed at (${cx.toFixed(1)}, ${cy.toFixed(1)}) by ${hit?.tagName ?? 'null'}`,
        };
      }
    }
    return { ok: true, inBody, optionCount: buttons.length };
  });
  t.assert(
    appearanceHitTest.ok && appearanceHitTest.inBody,
    `widget-appearance-menu 应渲染在 body portal 且所有选项可命中: ${JSON.stringify(appearanceHitTest)}`,
  );
  await t.shot('02-appearance-menu-above-adjacent-widget');

  await appearanceMenu.getByText('表盘 (2×2)', { exact: true }).click();
  await appearanceMenu.waitFor({ state: 'hidden' });
  await t.page.getByTestId('clock-analog').waitFor({ state: 'visible' });

  // --- Check 3: AddWidgetMenu stays aligned with + 添加 trigger when Pomodoro pill is active ---
  await t.page.getByTestId('pomodoro-toolbar-pill').waitFor({ state: 'visible' });
  const addButton = t.page.getByTestId('add-widget-button');
  await addButton.click();

  const addMenu = t.page.getByTestId('add-widget-menu');
  await addMenu.waitFor({ state: 'visible' });
  await t.page.waitForTimeout(250);

  const alignment = await t.page.evaluate(() => {
    const trigger = document.querySelector('[data-testid="add-widget-button"]');
    const menu = document.querySelector('[data-testid="add-widget-menu"]');
    if (!trigger || !menu) return null;
    const tr = trigger.getBoundingClientRect();
    const mr = menu.getBoundingClientRect();
    return {
      triggerRight: tr.right,
      triggerBottom: tr.bottom,
      menuLeft: mr.left,
      menuRight: mr.right,
      menuTop: mr.top,
      menuBottom: mr.bottom,
      viewportWidth: window.innerWidth,
      viewportHeight: window.innerHeight,
      rightEdgeDelta: Math.abs(mr.right - tr.right),
    };
  });
  t.assert(alignment !== null, '应能读取添加按钮和组件库菜单位置');
  t.assert(
    alignment.rightEdgeDelta <= 24,
    `AddWidgetMenu 水平边缘应与「+ 添加」对齐在 24px 以内，实际: ${JSON.stringify(alignment)}`,
  );
  t.assert(
    alignment.menuLeft >= 0 &&
      alignment.menuRight <= alignment.viewportWidth &&
      alignment.menuTop >= alignment.triggerBottom &&
      alignment.menuBottom <= alignment.viewportHeight,
    `AddWidgetMenu 应位于视口内且紧贴触发按钮下方，实际: ${JSON.stringify(alignment)}`,
  );
  await t.shot('03-add-widget-menu-anchored-with-pomodoro');

  // Escape closes AddWidgetMenu without exiting Edit Mode
  await t.page.keyboard.press('Escape');
  await addMenu.waitFor({ state: 'hidden' });
  await t.page.locator('[data-testid="edit-layout-trigger"][title="完成"]').waitFor({ state: 'visible' });

  // --- Check 4: Toaster vs PageIndicator zero overlap at 1280x800 and 1440x900 ---
  for (const vp of [
    { width: 1280, height: 800, label: '1280x800' },
    { width: 1440, height: 900, label: '1440x900' },
  ]) {
    await t.page.setViewportSize({ width: vp.width, height: vp.height });
    await t.page.waitForTimeout(150);

    const shortcutWidget = t.page.locator('[data-widget-id="sc-demo"]');
    await shortcutWidget.waitFor({ state: 'visible' });
    await shortcutWidget.locator('button[title="删除"]').click();

    const toaster = t.page.getByTestId('toaster');
    await toaster.waitFor({ state: 'visible' });

    const collision = await t.page.evaluate(() => {
      const toastEl = document.querySelector('[data-testid="toaster"]');
      const indicatorEl = document.querySelector('.fixed.bottom-8');
      if (!toastEl || !indicatorEl) return null;
      const tr = toastEl.getBoundingClientRect();
      const ir = indicatorEl.getBoundingClientRect();
      const actionBtn = toastEl.querySelector('[data-testid="toast-action"]');
      const ar = actionBtn?.getBoundingClientRect();
      const hit = ar ? document.elementFromPoint(ar.left + ar.width / 2, ar.top + ar.height / 2) : null;
      return {
        toastRect: { left: tr.left, right: tr.right, top: tr.top, bottom: tr.bottom },
        indicatorRect: { left: ir.left, right: ir.right, top: ir.top, bottom: ir.bottom },
        actionHitOk: Boolean(actionBtn && hit && actionBtn.contains(hit)),
      };
    });
    t.assert(collision !== null, `${vp.label}: Toaster 和 PageIndicator 均应可见`);
    t.assert(
      !rectsIntersect(collision.toastRect, collision.indicatorRect),
      `${vp.label}: Toaster 与 PageIndicator 不应重叠: ${JSON.stringify(collision)}`,
    );
    t.assert(
      collision.actionHitOk,
      `${vp.label}: Toaster 撤销按钮应可无遮挡点击: ${JSON.stringify(collision)}`,
    );

    if (vp.label === '1280x800') {
      await t.shot('04-toaster-safe-zone-1280x800');
    }

    await toaster.getByTestId('toast-action').click();
    await shortcutWidget.waitFor({ state: 'visible' });
    await toaster.waitFor({ state: 'hidden' });
  }

  t.assert(t.pageErrors.length === 0, `页面出现 pageerror: ${t.pageErrors[0]}`);
  t.log('popover-integrity E2E OK');
}
