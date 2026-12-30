// 离线 E2E：验证 Portal Popover 层级、底行翻转、Toaster 安全区、WorkspaceMetaPopover 与 Zen 模式壁纸菜单 Esc 隔离。
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DIR = path.dirname(fileURLToPath(import.meta.url));
const BING_FIXTURE = path.resolve(DIR, '../fixtures/wallpaper-bing.jpg');
const LAYOUT_KEY = 'shining-layout-storage';

const BING_DAYS = [
  {
    startdate: '20261229',
    urlbase: '/th?id=OHR.PopoverIntegrityA',
    title: '晨雾湖岸',
    copyright: '晨雾湖岸（Shining Tab E2E）',
    copyrightlink: 'https://example.com/popover-a',
  },
];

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
  // Mock offline Bing wallpaper for WallpaperControls More menu check
  await t.route('**/HPImageArchive.aspx*', () => ({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ images: BING_DAYS }),
  }));
  await t.route('**/th?*', () => ({ path: BING_FIXTURE, contentType: 'image/jpeg' }));

  const mockSuggestions = [
    '天气',
    ['天气预报', '天气查询', '天气雷达', '天气穿衣指南', '天气 15天', '天气空气质量', '天气实况'],
  ];
  // Mock offline search suggestions (duckduckgo / google / bing)
  await t.route('**/ac/*', () => ({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify(mockSuggestions),
  }));
  await t.route('**/complete/search*', () => ({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify(mockSuggestions),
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
  await t.page.locator('button[title="编辑布局"]').click();
  await t.page.locator('button[title="完成"]').waitFor({ state: 'visible' });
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
  await t.page.locator('button[title="完成"]').waitFor({ state: 'visible' });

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

  // --- Check 5: Bottom-row Search (y=7) EngineMenu & suggestions flip upward and pass hit-testing at 1024x700 and 1280x800 ---
  // Allow any pending 250ms Zustand storage debounce from Check 4's undo to flush before re-seeding.
  await t.page.waitForTimeout(350);
  const bottomSearchPage = [
    { i: 'clock-1', x: 0, y: 0, w: 2, h: 2, type: 'clock', pinned: false, data: { variant: 'default' } },
    { i: 'search-bottom', x: 4, y: 7, w: 8, h: 1, type: 'search', pinned: false, data: { variant: 'default' } },
  ];

  await t.seedStorage({
    [LAYOUT_KEY]: JSON.stringify({
      state: makeState([bottomSearchPage, []], {
        wallpaper: {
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
        },
        appearance: {
          labelStyle: 'auto',
          showLabels: true,
          iconSize: 'md',
          pageSwitcherPosition: 'bottom',
        },
      }),
      version: 5,
    }),
  });
  await t.reload();
  await t.page.waitForSelector('.layout', { state: 'visible' });
  await t.page.getByTestId('wallpaper-controls').waitFor({ state: 'visible' });

  for (const vp of [
    { width: 1024, height: 700, label: '1024x700' },
    { width: 1280, height: 800, label: '1280x800' },
  ]) {
    await t.page.setViewportSize({ width: vp.width, height: vp.height });
    await t.page.waitForTimeout(150);

    // 5a. EngineMenu flips upward inside viewport and passes elementFromPoint hit-testing above PageIndicator
    const bottomEngineBtn = t.page.getByTestId('search-engine-button');
    await bottomEngineBtn.click();
    const bottomEngineMenu = t.page.getByTestId('search-engine-menu');
    await bottomEngineMenu.waitFor({ state: 'visible' });

    const engineAudit = await t.page.evaluate(() => {
      const btn = document.querySelector('[data-testid="search-engine-button"]');
      const menu = document.querySelector('[data-testid="search-engine-menu"]');
      if (!btn || !menu) return { ok: false, reason: 'missing' };
      const br = btn.getBoundingClientRect();
      const mr = menu.getBoundingClientRect();
      const inBody = menu.parentElement === document.body;
      const layer = menu.getAttribute('data-overlay-layer');
      const zIndex = Number(window.getComputedStyle(menu).zIndex);
      const buttons = Array.from(menu.querySelectorAll('button'));
      let hitFail = null;
      for (const item of buttons) {
        const r = item.getBoundingClientRect();
        const cx = r.left + r.width / 2;
        const cy = r.top + r.height / 2;
        const hit = document.elementFromPoint(cx, cy);
        if (!hit || !menu.contains(hit)) {
          hitFail = `obstructed at (${cx.toFixed(1)}, ${cy.toFixed(1)}) by ${hit?.getAttribute('data-testid') ?? hit?.tagName ?? 'null'}`;
          break;
        }
      }
      return {
        ok:
          inBody &&
          layer === 'search-engine-menu' &&
          zIndex === 400 &&
          mr.top >= 0 &&
          mr.bottom <= window.innerHeight &&
          mr.bottom <= br.top + 1 &&
          hitFail === null,
        inBody,
        layer,
        zIndex,
        flippedUp: mr.bottom <= br.top + 1,
        menuRect: { top: mr.top, bottom: mr.bottom, left: mr.left, right: mr.right },
        triggerTop: br.top,
        viewportHeight: window.innerHeight,
        hitFail,
      };
    });
    t.assert(
      engineAudit.ok,
      `${vp.label}: 底行 EngineMenu 应 portal 至 body、向上翻转且全部选项可命中: ${JSON.stringify(engineAudit)}`,
    );
    await t.shot(`05-bottom-search-engine-menu-${vp.label}`);

    // 5b. Click search input -> EngineMenu closes; type query -> search-suggestions flips upward & matches pill width
    const bottomInput = t.page.locator('[data-search-input]');
    await bottomInput.click();
    await bottomEngineMenu.waitFor({ state: 'hidden' });
    await bottomInput.fill('天气');
    const bottomSuggestions = t.page.getByTestId('search-suggestions');
    await bottomSuggestions.waitFor({ state: 'visible', timeout: 5_000 });

    const suggestionsAudit = await t.page.evaluate(() => {
      const pill = document.querySelector('[data-testid="search-pill-surface"]')?.parentElement;
      const list = document.querySelector('[data-testid="search-suggestions"]');
      if (!pill || !list) return { ok: false, reason: 'missing' };
      const pr = pill.getBoundingClientRect();
      const lr = list.getBoundingClientRect();
      const inBody = list.parentElement === document.body;
      const layer = list.getAttribute('data-overlay-layer');
      const zIndex = Number(window.getComputedStyle(list).zIndex);
      const widthDelta = Math.abs(lr.width - pr.width);
      const options = Array.from(list.querySelectorAll('[role="option"]'));
      let hitFail = null;
      for (const opt of options) {
        const r = opt.getBoundingClientRect();
        const cx = r.left + r.width / 2;
        const cy = r.top + r.height / 2;
        const hit = document.elementFromPoint(cx, cy);
        if (!hit || !list.contains(hit)) {
          hitFail = `obstructed at (${cx.toFixed(1)}, ${cy.toFixed(1)}) by ${hit?.getAttribute('data-testid') ?? hit?.tagName ?? 'null'}`;
          break;
        }
      }
      return {
        ok:
          inBody &&
          layer === 'search-suggestions' &&
          zIndex === 400 &&
          widthDelta <= 2 &&
          lr.top >= 0 &&
          lr.bottom <= window.innerHeight &&
          lr.bottom <= pr.top + 1 &&
          options.length > 0 &&
          hitFail === null,
        inBody,
        layer,
        zIndex,
        widthDelta,
        flippedUp: lr.bottom <= pr.top + 1,
        listRect: { top: lr.top, bottom: lr.bottom, width: lr.width },
        pillRect: { top: pr.top, bottom: pr.bottom, width: pr.width },
        viewportHeight: window.innerHeight,
        hitFail,
      };
    });
    t.assert(
      suggestionsAudit.ok,
      `${vp.label}: 底行 search-suggestions 应 portal 至 body、匹配宽度、向上翻转且可命中: ${JSON.stringify(suggestionsAudit)}`,
    );
    await t.shot(`06-bottom-search-suggestions-${vp.label}`);

    // Dismiss suggestions cleanly before next iteration
    await t.page.keyboard.press('Escape');
    await bottomSuggestions.waitFor({ state: 'hidden' });
  }

  // --- Check 6: WorkspaceMetaPopover portals at z-index 420 in both bottom and top switcher modes ---
  await t.page.setViewportSize({ width: 1280, height: 800 });
  await t.page.waitForTimeout(150);

  for (const switcherPos of ['bottom', 'top']) {
    if (switcherPos === 'top') {
      await t.seedStorage({
        [LAYOUT_KEY]: JSON.stringify({
          state: makeState([bottomSearchPage, []], {
            wallpaper: {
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
            },
            appearance: {
              labelStyle: 'auto',
              showLabels: true,
              iconSize: 'md',
              pageSwitcherPosition: 'top',
            },
          }),
          version: 5,
        }),
      });
      await t.reload();
      await t.page.waitForSelector('.layout', { state: 'visible' });
    }

    await t.page.getByTestId('workspace-tab-0').dblclick();
    const metaPopover = t.page.getByTestId('workspace-meta-popover');
    await metaPopover.waitFor({ state: 'visible' });

    const metaAudit = await t.page.evaluate((expectedPos) => {
      const switcher = document.querySelector('[data-testid="workspace-switcher"]');
      const pop = document.querySelector('[data-testid="workspace-meta-popover"]');
      if (!switcher || !pop) return { ok: false, reason: 'missing' };
      const sr = switcher.getBoundingClientRect();
      const pr = pop.getBoundingClientRect();
      const inBody = pop.parentElement === document.body;
      const layer = pop.getAttribute('data-overlay-layer');
      const zIndex = Number(window.getComputedStyle(pop).zIndex);
      const centerDelta = Math.abs((pr.left + pr.right) / 2 - (sr.left + sr.right) / 2);
      const verticalOk =
        expectedPos === 'top' ? pr.top >= sr.bottom - 1 : pr.bottom <= sr.top + 1;
      const inViewport =
        pr.left >= 0 &&
        pr.right <= window.innerWidth &&
        pr.top >= 0 &&
        pr.bottom <= window.innerHeight;
      return {
        ok:
          inBody &&
          layer === 'workspace-meta-popover' &&
          zIndex === 420 &&
          centerDelta <= 4 &&
          verticalOk &&
          inViewport,
        inBody,
        layer,
        zIndex,
        centerDelta,
        verticalOk,
        inViewport,
      };
    }, switcherPos);
    t.assert(
      metaAudit.ok,
      `WorkspaceMetaPopover (${switcherPos}) 应 portal 至 body、zIndex=420 且居中于切换器: ${JSON.stringify(metaAudit)}`,
    );
    await t.shot(`07-workspace-meta-popover-${switcherPos}`);

    await t.page.keyboard.press('Escape');
    await metaPopover.waitFor({ state: 'hidden' });
  }

  // --- Check 7: WallpaperControls z-index=40 and More menu Escape isolation in Zen mode ---
  await t.page.getByTestId('wallpaper-controls').waitFor({ state: 'visible' });
  // Enter Zen mode via Alt+Z
  await t.page.keyboard.press('Alt+z');
  await t.page.waitForFunction(
    () => !document.querySelector('[data-testid="workspace-switcher"]'),
    null,
    { timeout: 5_000 },
  );

  // Open WallpaperControls More menu
  await t.page.getByTestId('wallpaper-controls').hover();
  await t.page.locator('[data-testid="wallpaper-controls"] button[title="更多"]').click();
  const wpMenu = t.page.getByTestId('wallpaper-controls-menu');
  await wpMenu.waitFor({ state: 'visible' });

  const wpAudit = await t.page.evaluate(() => {
    const bar = document.querySelector('[data-testid="wallpaper-controls"]');
    const menu = document.querySelector('[data-testid="wallpaper-controls-menu"]');
    if (!bar || !menu) return { ok: false, reason: 'missing' };
    const barZ = Number(window.getComputedStyle(bar).zIndex);
    const menuZ = Number(window.getComputedStyle(menu).zIndex);
    const mr = menu.getBoundingClientRect();
    const inBody = menu.parentElement === document.body;
    const layer = menu.getAttribute('data-overlay-layer');
    const inViewport =
      mr.left >= 0 &&
      mr.right <= window.innerWidth &&
      mr.top >= 0 &&
      mr.bottom <= window.innerHeight;
    return {
      ok:
        inBody &&
        layer === 'wallpaper-controls-menu' &&
        barZ === 40 &&
        menuZ === 400 &&
        inViewport,
      inBody,
      layer,
      barZ,
      menuZ,
      inViewport,
    };
  });
  t.assert(
    wpAudit.ok,
    `WallpaperControls (z=40) 与 More 菜单 (z=400, body portal) 应层级正确且在视口内: ${JSON.stringify(wpAudit)}`,
  );
  await t.shot('08-zen-wallpaper-controls-menu');

  // First Escape closes only the More menu while Zen mode remains active (workspace-switcher stays hidden)
  await t.page.keyboard.press('Escape');
  await wpMenu.waitFor({ state: 'hidden' });
  const stillZen = await t.page.evaluate(
    () => !document.querySelector('[data-testid="workspace-switcher"]'),
  );
  t.assert(stillZen, 'Zen 模式下按 Escape 关闭壁纸更多菜单后应保持 Zen 模式');

  // Second Escape exits Zen mode (workspace-switcher reappears)
  await t.page.keyboard.press('Escape');
  await t.page.getByTestId('workspace-switcher').waitFor({ state: 'visible', timeout: 5_000 });

  t.assert(t.pageErrors.length === 0, `页面出现 pageerror: ${t.pageErrors[0]}`);
  t.log('popover-integrity E2E OK');
}
