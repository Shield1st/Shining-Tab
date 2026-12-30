// 离线 E2E：设置抽屉无障碍与键盘导航（dialog ARIA、初始焦点、Tab/Shift+Tab 焦点陷阱、WAI-ARIA tablist 方向键/Home/End、后台翻页隔离与关闭焦点恢复）。
const LAYOUT_KEY = 'shining-layout-storage';

const SETTINGS_TABS = [
  { id: 'wallpaper', name: '壁纸' },
  { id: 'appearance', name: '外观' },
  { id: 'widgets', name: '组件' },
  { id: 'search', name: '搜索' },
  { id: 'data', name: '数据' },
];

const makeState = (pages, currentPage = 0) => ({
  pages,
  currentPage,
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
    weather: { locationMode: 'city', city: null },
    search: { suggest: false },
  },
});

async function inspectDrawerFocus(page) {
  return page.evaluate(() => {
    const drawer = document.querySelector('[data-testid="settings-drawer"]');
    if (!drawer) return { exists: false };

    const selector = [
      'a[href]',
      'area[href]',
      'button:not([disabled])',
      'input:not([disabled]):not([type="hidden"])',
      'select:not([disabled])',
      'textarea:not([disabled])',
      '[tabindex]:not([tabindex="-1"])',
    ].join(', ');

    const isVisible = (element) => {
      let current = element;
      while (current && current !== drawer) {
        if (
          current.hidden ||
          current.getAttribute('aria-hidden') === 'true' ||
          current.hasAttribute('inert') ||
          current.classList.contains('hidden')
        ) {
          return false;
        }
        const style = window.getComputedStyle(current);
        if (style.display === 'none' || style.visibility === 'hidden') {
          return false;
        }
        current = current.parentElement;
      }
      return true;
    };

    const focusables = Array.from(drawer.querySelectorAll(selector)).filter(
      (element) => element.tabIndex >= 0 && isVisible(element),
    );
    const active = document.activeElement;
    const first = focusables[0] ?? null;
    const last = focusables[focusables.length - 1] ?? null;

    const describe = (element) => {
      if (!element) return null;
      return {
        tag: element.tagName.toLowerCase(),
        id: element.id || null,
        testId: element.getAttribute('data-testid'),
        ariaLabel: element.getAttribute('aria-label'),
        role: element.getAttribute('role'),
      };
    };

    return {
      exists: true,
      focusableCount: focusables.length,
      activeInsideDrawer: Boolean(active && drawer.contains(active)),
      activeIsFirst: Boolean(first && active === first),
      activeIsLast: Boolean(last && active === last),
      activeIndex: focusables.indexOf(active),
      active: describe(active),
      first: describe(first),
      last: describe(last),
    };
  });
}

async function assertTabState(t, activeTabId) {
  const panelLocator = t.page.getByTestId(`settings-panel-${activeTabId}`);
  await panelLocator.waitFor({ state: 'visible' });

  const snapshot = await t.page.evaluate(
    ({ tabs, expectedActiveId }) => {
      const drawer = document.querySelector('[data-testid="settings-drawer"]');
      const tablist = drawer?.querySelector('[role="tablist"]');
      const panel = drawer?.querySelector('[role="tabpanel"]');
      const active = document.activeElement;

      const tabStates = tabs.map(({ id }) => {
        const el = drawer?.querySelector(`[data-testid="settings-tab-${id}"]`);
        return {
          id,
          exists: Boolean(el),
          role: el?.getAttribute('role') ?? null,
          tabIndex: el?.getAttribute('tabindex') ?? null,
          ariaSelected: el?.getAttribute('aria-selected') ?? null,
          ariaControls: el?.getAttribute('aria-controls') ?? null,
          isFocused: Boolean(el && active === el),
          text: el?.textContent?.trim() ?? null,
        };
      });

      return {
        tablistExists: Boolean(tablist),
        tablistAriaLabel: tablist?.getAttribute('aria-label') ?? null,
        panelId: panel?.id ?? null,
        panelAriaLabelledBy: panel?.getAttribute('aria-labelledby') ?? null,
        panelTestId: panel?.getAttribute('data-testid') ?? null,
        activeTabFocused: Boolean(
          drawer?.querySelector(`[data-testid="settings-tab-${expectedActiveId}"]`) === active,
        ),
        tabStates,
      };
    },
    { tabs: SETTINGS_TABS, expectedActiveId: activeTabId },
  );

  t.assert(snapshot.tablistExists, '设置分栏应包含 role="tablist"');
  t.assert(snapshot.tablistAriaLabel === '设置分栏', `tablist aria-label 异常: ${snapshot.tablistAriaLabel}`);
  t.assert(snapshot.activeTabFocused, `焦点应落在当前分栏 settings-tab-${activeTabId}`);
  t.assert(
    snapshot.panelId === `settings-panel-${activeTabId}`,
    `tabpanel id 应为 settings-panel-${activeTabId}，实际: ${snapshot.panelId}`,
  );
  t.assert(
    snapshot.panelAriaLabelledBy === `settings-tab-${activeTabId}`,
    `tabpanel aria-labelledby 应为 settings-tab-${activeTabId}，实际: ${snapshot.panelAriaLabelledBy}`,
  );
  t.assert(
    snapshot.panelTestId === `settings-panel-${activeTabId}`,
    `tabpanel data-testid 应为 settings-panel-${activeTabId}，实际: ${snapshot.panelTestId}`,
  );

  for (const tab of snapshot.tabStates) {
    const isActive = tab.id === activeTabId;
    t.assert(tab.exists, `缺少分栏按钮 settings-tab-${tab.id}`);
    t.assert(tab.role === 'tab', `settings-tab-${tab.id} role 应为 tab，实际: ${tab.role}`);
    t.assert(
      tab.tabIndex === (isActive ? '0' : '-1'),
      `settings-tab-${tab.id} tabIndex 应为 ${isActive ? '0' : '-1'}，实际: ${tab.tabIndex}`,
    );
    t.assert(
      tab.ariaSelected === String(isActive),
      `settings-tab-${tab.id} aria-selected 应为 ${isActive}，实际: ${tab.ariaSelected}`,
    );
    t.assert(
      tab.ariaControls === `settings-panel-${tab.id}`,
      `settings-tab-${tab.id} aria-controls 应为 settings-panel-${tab.id}，实际: ${tab.ariaControls}`,
    );
    t.assert(
      tab.isFocused === isActive,
      `settings-tab-${tab.id} 焦点状态异常: expected=${isActive}, actual=${tab.isFocused}`,
    );
  }
}

export default async function settingsA11y(t) {
  await t.page.setViewportSize({ width: 1280, height: 800 });

  const page0 = [
    { i: 'clock-1', x: 0, y: 0, w: 2, h: 2, type: 'clock', pinned: true, data: { variant: 'default' } },
    { i: 'search-1', x: 4, y: 0, w: 8, h: 1, type: 'search', pinned: true, data: { variant: 'default' } },
  ];
  const page1 = [
    {
      i: 'sc-p2',
      x: 2,
      y: 2,
      w: 1,
      h: 1,
      type: 'shortcut',
      data: { title: 'Page2Item', url: 'https://p2.test', iconMode: 'letter' },
    },
  ];
  const page2 = [
    {
      i: 'sc-p3',
      x: 2,
      y: 2,
      w: 1,
      h: 1,
      type: 'shortcut',
      data: { title: 'Page3Item', url: 'https://p3.test', iconMode: 'letter' },
    },
  ];

  await t.clearAll();
  await t.seedStorage({
    [LAYOUT_KEY]: JSON.stringify({ state: makeState([page0, page1, page2], 0), version: 5 }),
  });
  await t.reload();
  await t.page.getByTestId('wallpaper-color').waitFor({ state: 'visible' });

  const pageIndicator = t.page.locator('.fixed.bottom-8');
  await pageIndicator.getByText('1 / 3').waitFor({ state: 'visible' });

  const settingsButton = t.page.locator('[data-testid="settings-trigger"]');
  const settingsDrawer = t.page.getByTestId('settings-drawer');

  // 1. Open settings-drawer and verify dialog ARIA attributes
  await settingsButton.click();
  await settingsDrawer.waitFor({ state: 'visible' });

  const dialogAttrs = await t.page.evaluate(() => {
    const drawer = document.querySelector('[data-testid="settings-drawer"]');
    const title = drawer?.querySelector('#settings-drawer-title');
    return {
      role: drawer?.getAttribute('role') ?? null,
      ariaModal: drawer?.getAttribute('aria-modal') ?? null,
      ariaLabelledBy: drawer?.getAttribute('aria-labelledby') ?? null,
      titleText: title?.textContent?.trim() ?? null,
    };
  });
  t.assert(dialogAttrs.role === 'dialog', `settings-drawer role 应为 dialog，实际: ${dialogAttrs.role}`);
  t.assert(dialogAttrs.ariaModal === 'true', `settings-drawer aria-modal 应为 true，实际: ${dialogAttrs.ariaModal}`);
  t.assert(
    dialogAttrs.ariaLabelledBy === 'settings-drawer-title',
    `settings-drawer aria-labelledby 应为 settings-drawer-title，实际: ${dialogAttrs.ariaLabelledBy}`,
  );
  t.assert(dialogAttrs.titleText === '设置', `settings-drawer-title 文案异常: ${dialogAttrs.titleText}`);

  // 2. Verify initial focus lands inside settings-drawer on close button (aria-label="关闭设置")
  const initialFocus = await inspectDrawerFocus(t.page);
  t.assert(initialFocus.exists, 'settings-drawer 应存在');
  t.assert(initialFocus.focusableCount > 2, `抽屉内可见可聚焦元素数量过少: ${initialFocus.focusableCount}`);
  t.assert(initialFocus.activeInsideDrawer, '打开抽屉后焦点应位于 settings-drawer 内部');
  t.assert(initialFocus.activeIsFirst, `初始焦点应落在首个可聚焦控件，实际: ${JSON.stringify(initialFocus.active)}`);
  t.assert(
    initialFocus.active?.ariaLabel === '关闭设置',
    `初始焦点应落在 aria-label="关闭设置" 按钮，实际: ${JSON.stringify(initialFocus.active)}`,
  );

  // 3. Shift+Tab from first focusable control wraps to last visible focusable control
  await t.page.keyboard.press('Shift+Tab');
  const wrappedToLast = await inspectDrawerFocus(t.page);
  t.assert(wrappedToLast.activeInsideDrawer, 'Shift+Tab 回绕后焦点不得离开 settings-drawer');
  t.assert(
    wrappedToLast.activeIsLast,
    `Shift+Tab 应回绕至最后一个可见可聚焦控件，实际: ${JSON.stringify(wrappedToLast.active)}，期望: ${JSON.stringify(wrappedToLast.last)}`,
  );

  // 4. Tab from last focusable control wraps back to first focusable control
  await t.page.keyboard.press('Tab');
  const wrappedToFirst = await inspectDrawerFocus(t.page);
  t.assert(wrappedToFirst.activeInsideDrawer, 'Tab 回绕后焦点不得离开 settings-drawer');
  t.assert(
    wrappedToFirst.activeIsFirst && wrappedToFirst.active?.ariaLabel === '关闭设置',
    `Tab 应回绕至首个可聚焦控件（关闭设置），实际: ${JSON.stringify(wrappedToFirst.active)}`,
  );

  // 5. Focus active tab in SegmentedControl and verify WAI-ARIA tablist attributes + keyboard navigation
  const wallpaperTab = t.page.getByTestId('settings-tab-wallpaper');
  await wallpaperTab.focus();
  await assertTabState(t, 'wallpaper');

  // ArrowRight -> appearance
  await t.page.keyboard.press('ArrowRight');
  await assertTabState(t, 'appearance');
  await t.shot('settings-a11y-tablist');

  // End -> data
  await t.page.keyboard.press('End');
  await assertTabState(t, 'data');

  // ArrowRight on last tab -> wraps to wallpaper
  await t.page.keyboard.press('ArrowRight');
  await assertTabState(t, 'wallpaper');

  // ArrowLeft on first tab -> wraps to data
  await t.page.keyboard.press('ArrowLeft');
  await assertTabState(t, 'data');

  // Home -> wallpaper
  await t.page.keyboard.press('Home');
  await assertTabState(t, 'wallpaper');

  // 6. Confirm ArrowRight / ArrowLeft inside settings-drawer did not flip the background New Tab page
  await t.page.waitForTimeout(100);
  await pageIndicator.getByText('1 / 3').waitFor({ state: 'visible' });

  // 7. Close settings-drawer with Escape and verify focus restores to [data-testid="settings-trigger"]
  await t.page.keyboard.press('Escape');
  await settingsDrawer.waitFor({ state: 'hidden' });

  const focusAfterEscape = await t.page.evaluate(() => {
    const trigger = document.querySelector('[data-testid="settings-trigger"]');
    const active = document.activeElement;
    return {
      matchesTrigger: Boolean(trigger && active === trigger),
      activeTag: active?.tagName?.toLowerCase() ?? null,
      activeTitle: active?.getAttribute('title') ?? null,
    };
  });
  t.assert(
    focusAfterEscape.matchesTrigger,
    `按 Escape 关闭抽屉后焦点应恢复到 [data-testid="settings-trigger"]，实际: ${JSON.stringify(focusAfterEscape)}`,
  );

  // 8. Reopen settings-drawer, close via close button (aria-label="关闭设置"), verify focus restores again
  await settingsButton.click();
  await settingsDrawer.waitFor({ state: 'visible' });

  const reopenFocus = await inspectDrawerFocus(t.page);
  t.assert(
    reopenFocus.activeInsideDrawer && reopenFocus.active?.ariaLabel === '关闭设置',
    `重新打开抽屉后初始焦点应回到关闭按钮，实际: ${JSON.stringify(reopenFocus.active)}`,
  );

  await settingsDrawer.getByRole('button', { name: '关闭设置' }).click();
  await settingsDrawer.waitFor({ state: 'hidden' });

  const focusAfterCloseButton = await t.page.evaluate(() => {
    const trigger = document.querySelector('[data-testid="settings-trigger"]');
    const active = document.activeElement;
    return {
      matchesTrigger: Boolean(trigger && active === trigger),
      activeTag: active?.tagName?.toLowerCase() ?? null,
      activeTitle: active?.getAttribute('title') ?? null,
    };
  });
  t.assert(
    focusAfterCloseButton.matchesTrigger,
    `点击关闭按钮后焦点应恢复到 [data-testid="settings-trigger"]，实际: ${JSON.stringify(focusAfterCloseButton)}`,
  );

  // 9. Confirm background page is still on page 1 and zero runtime errors occurred
  await pageIndicator.getByText('1 / 3').waitFor({ state: 'visible' });
  t.assert(t.pageErrors.length === 0, `页面出现 pageerror: ${t.pageErrors[0]}`);
  t.assert(t.consoleErrors.length === 0, `控制台出现 error: ${t.consoleErrors[0]}`);
  t.log('settings-a11y OK: dialog ARIA, focus trap wrap, tablist keys, page isolation, focus restoration');
}
