const LAYOUT_KEY = 'shining-layout-storage';

const makeBaseState = () => ({
  pages: [
    [
      { i: 'clock', x: 2, y: 0, w: 2, h: 2, type: 'clock', pinned: true, data: { variant: 'default' } },
      { i: 'search', x: 5, y: 0, w: 8, h: 1, type: 'search', pinned: true, data: { variant: 'default' } },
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
});

const readStoredState = (t) =>
  t.evalExt(async (key) => {
    const raw = (await chrome.storage.local.get(key))[key];
    return raw ? JSON.parse(raw).state : null;
  }, LAYOUT_KEY);

async function waitForStorage(t, predicate, label, timeoutMs = 10_000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    const state = await readStoredState(t);
    if (state && predicate(state)) return state;
    await t.page.waitForTimeout(100);
  }
  throw new Error(`等待持久化状态超时: ${label}`);
}

async function assertNoOverflow(t, testId) {
  const metrics = await t.page.evaluate((id) => {
    const el = document.querySelector(`[data-testid="${id}"]`);
    if (!el) return null;
    return {
      scrollWidth: el.scrollWidth,
      clientWidth: el.clientWidth,
      scrollHeight: el.scrollHeight,
      clientHeight: el.clientHeight,
    };
  }, testId);
  t.assert(metrics !== null, `未找到组件元素 ${testId}`);
  t.assert(
    metrics.scrollWidth <= metrics.clientWidth + 1 && metrics.scrollHeight <= metrics.clientHeight + 1,
    `${testId} 内容溢出: ${metrics.scrollWidth}x${metrics.scrollHeight} > ${metrics.clientWidth}x${metrics.clientHeight}`,
  );
}

export default async function calendarWidget(t) {
  // 1. Seed a clean offline layout without calendar and verify default layout stays uncluttered
  await t.clearAll();
  await t.page.setViewportSize({ width: 1440, height: 900 });
  await t.seedStorage({
    [LAYOUT_KEY]: JSON.stringify({ state: makeBaseState(), version: 5 }),
  });

  const externalRequests = [];
  t.page.on('request', (req) => {
    const url = req.url();
    if (!url.startsWith('chrome-extension://') && !url.startsWith('data:') && !url.startsWith('blob:')) {
      externalRequests.push(url);
    }
  });

  await t.reload();
  await t.page.waitForSelector('.layout', { state: 'visible' });

  t.assert(
    (await t.page.locator('[data-widget-type="calendar"]').count()) === 0,
    '默认布局不应包含日历组件',
  );

  // 2. Add 日历 from AddWidgetMenu in edit mode (default 2×2 compact variant)
  await t.page.locator('button[title="编辑布局"]').click();
  await t.page.getByRole('button', { name: '添加', exact: true }).click();
  const addMenu = t.page.getByTestId('add-widget-menu');
  await addMenu.waitFor({ state: 'visible' });
  await addMenu.getByRole('button', { name: '日历' }).click();

  const calendarBox = t.page.locator('[data-widget-type="calendar"]').first();
  await calendarBox.waitFor({ state: 'visible' });
  await t.page.getByTestId('calendar-compact').waitFor({ state: 'visible' });
  await assertNoOverflow(t, 'calendar-compact');

  const today = new Date();
  const expectedDay = String(today.getDate());
  const actualDay = (await t.page.getByTestId('calendar-today-day').innerText()).trim();
  t.assert(actualDay === expectedDay, `2×2 卡片应显示今天日期 ${expectedDay}，实际 ${actualDay}`);
  const lunarText = (await t.page.getByTestId('calendar-today-lunar').innerText()).trim();
  t.assert(lunarText.length > 0, '2×2 卡片应显示农历文本');

  // Exit edit mode briefly for a clean 2×2 screenshot
  await t.page.locator('button[title="完成"]').click();
  await t.page.waitForTimeout(250);
  await t.shot('01-calendar-compact-2x2');

  // 3. Re-enter edit mode and switch 2×2 -> 4×2 -> 4×4 via appearance popover
  await t.page.locator('button[title="编辑布局"]').click();
  await t.page.waitForTimeout(250);

  const openAppearanceMenu = async () => {
    const btn = calendarBox.getByTestId('widget-appearance');
    await btn.waitFor({ state: 'visible' });
    await btn.click();
    const menu = t.page.getByTestId('widget-appearance-menu');
    await menu.waitFor({ state: 'visible' });

    const hitTest = await t.page.evaluate(() => {
      const menuEl = document.querySelector('[data-testid="widget-appearance-menu"]');
      if (!menuEl) return { ok: false, reason: 'missing menu' };
      const buttons = Array.from(menuEl.querySelectorAll('button'));
      if (buttons.length === 0) return { ok: false, reason: 'no buttons' };
      for (const button of buttons) {
        const rect = button.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        const hit = document.elementFromPoint(cx, cy);
        if (!hit || !menuEl.contains(hit)) {
          return {
            ok: false,
            reason: `obstructed at (${cx}, ${cy}) by ${hit?.tagName ?? 'null'}`,
          };
        }
      }
      return { ok: true, count: buttons.length };
    });
    t.assert(hitTest.ok, `widget-appearance-menu 命中测试失败: ${JSON.stringify(hitTest)}`);
    return menu;
  };

  let appearanceMenu = await openAppearanceMenu();
  const optionsText = await appearanceMenu.innerText();
  t.assert(
    optionsText.includes('紧凑 (2×2)') &&
      optionsText.includes('月历 (4×2)') &&
      optionsText.includes('大月历 (4×4)'),
    `日历外观列表应包含三种尺寸，实际: ${JSON.stringify(optionsText)}`,
  );

  await appearanceMenu.getByText('月历 (4×2)', { exact: true }).click();
  await t.page.getByTestId('calendar-month').waitFor({ state: 'visible' });
  await t.page.waitForFunction(() => {
    const el = document.querySelector('[data-testid="calendar-month"]');
    return el ? el.clientWidth >= 240 : false;
  });
  await t.page.waitForTimeout(250);
  await assertNoOverflow(t, 'calendar-month');
  const clippedSubLabels = await t.page.evaluate(() => {
    const labels = [...document.querySelectorAll('[data-testid="calendar-month"] [data-calendar-sublabel="true"]')];
    return labels
      .filter((el) => el.scrollWidth > el.clientWidth + 1)
      .map((el) => ({ text: el.textContent, scrollWidth: el.scrollWidth, clientWidth: el.clientWidth }));
  });
  t.assert(
    clippedSubLabels.length === 0,
    `4×2 月历农历/节日标签不应截断，但发现截断项: ${JSON.stringify(clippedSubLabels)}`,
  );
  await t.shot('02-calendar-month-4x2');

  appearanceMenu = await openAppearanceMenu();
  await appearanceMenu.getByText('大月历 (4×4)', { exact: true }).click();
  await t.page.getByTestId('calendar-full').waitFor({ state: 'visible' });

  // Exit edit mode for interactive month navigation & clean 4×4 screenshot
  await t.page.locator('button[title="完成"]').click();
  await t.page.waitForTimeout(250);
  await assertNoOverflow(t, 'calendar-full');
  await t.shot('03-calendar-full-4x4');

  // 4. Test month navigation: next month, prev month, and 今天 reset
  const expectedCurrentMonth = `${today.getFullYear()}年${today.getMonth() + 1}月`;
  const monthTitle = t.page.getByTestId('calendar-month-title');
  t.assert(
    (await monthTitle.innerText()).trim() === expectedCurrentMonth,
    `月历标题应为 ${expectedCurrentMonth}，实际 ${(await monthTitle.innerText()).trim()}`,
  );
  t.assert((await t.page.getByTestId('calendar-today-button').count()) === 0, '当前月份不应显示「今天」按钮');

  await t.page.getByTestId('calendar-next-month').click();
  const nextMonthDate = new Date(today.getFullYear(), today.getMonth() + 1, 1);
  const expectedNextMonth = `${nextMonthDate.getFullYear()}年${nextMonthDate.getMonth() + 1}月`;
  t.assert(
    (await monthTitle.innerText()).trim() === expectedNextMonth,
    `点击下个月后应为 ${expectedNextMonth}，实际 ${(await monthTitle.innerText()).trim()}`,
  );
  await t.page.getByTestId('calendar-today-button').waitFor({ state: 'visible' });

  await t.page.getByTestId('calendar-prev-month').click();
  await t.page.getByTestId('calendar-prev-month').click();
  const prevMonthDate = new Date(today.getFullYear(), today.getMonth() - 1, 1);
  const expectedPrevMonth = `${prevMonthDate.getFullYear()}年${prevMonthDate.getMonth() + 1}月`;
  t.assert(
    (await monthTitle.innerText()).trim() === expectedPrevMonth,
    `点击上个月后应为 ${expectedPrevMonth}，实际 ${(await monthTitle.innerText()).trim()}`,
  );

  await t.page.getByTestId('calendar-today-button').click();
  t.assert(
    (await monthTitle.innerText()).trim() === expectedCurrentMonth,
    `点击「今天」后应回到 ${expectedCurrentMonth}`,
  );
  t.assert((await t.page.getByTestId('calendar-today-button').count()) === 0, '回到本月后应隐藏「今天」按钮');

  // 5. Update calendar settings (week start -> 周日) and verify persistence across reload
  await t.page.locator('[data-testid="settings-trigger"]').click();
  await t.page.getByTestId('settings-drawer').waitFor({ state: 'visible' });
  await t.page.getByTestId('settings-tab-widgets').click();
  await t.page.getByTestId('settings-section-calendar').waitFor({ state: 'visible' });
  await t.page.getByTestId('calendar-week-start-sunday').click();
  await t.shot('04-calendar-settings');
  await t.page.keyboard.press('Escape');

  const weekdayRow = t.page.getByTestId('calendar-weekday-row');
  t.assert(
    (await weekdayRow.innerText()).replace(/\s+/g, '') === '日一二三四五六',
    `切换周日起始后表头应为 日一二三四五六，实际 ${await weekdayRow.innerText()}`,
  );

  await waitForStorage(
    t,
    (state) =>
      state.widgets?.calendar?.weekStartsOn === 'sunday' &&
      state.pages.flat().some((item) => item.type === 'calendar' && item.data?.variant === 'full'),
    '日历 4×4 样式与周日设置持久化',
  );

  await t.reload();
  await t.page.getByTestId('calendar-full').waitFor({ state: 'visible' });
  t.assert(
    (await t.page.getByTestId('calendar-weekday-row').innerText()).replace(/\s+/g, '') === '日一二三四五六',
    '刷新页面后周日起始设置应保持生效',
  );

  // 6. Remove calendar widget with undo support, then add via ContextMenu
  await t.page.locator('button[title="编辑布局"]').click();
  await t.page.waitForTimeout(200);
  await t.page.locator('[data-widget-type="calendar"] button[title="删除"]').first().click();
  await t.page.getByTestId('toaster').getByText('已删除「日历」', { exact: false }).waitFor({ state: 'visible' });
  t.assert((await t.page.locator('[data-widget-type="calendar"]').count()) === 0, '删除后应移除日历组件');

  // Undo deletion
  await t.page.getByTestId('toaster').getByRole('button', { name: '撤销' }).click();
  await t.page.getByTestId('calendar-full').waitFor({ state: 'visible' });

  // Delete again and re-add via desktop context menu
  await t.page.locator('[data-widget-type="calendar"] button[title="删除"]').first().click();
  await t.page.locator('button[title="完成"]').click();
  await t.page.waitForTimeout(200);

  await t.page.mouse.click(40, 400, { button: 'right' });
  const contextMenu = t.page.locator('[role="menu"]').first();
  await contextMenu.waitFor({ state: 'visible' });
  await contextMenu.getByRole('menuitem', { name: '添加组件' }).hover();
  const addSubmenu = t.page.getByTestId('context-submenu-add-widget');
  await addSubmenu.waitFor({ state: 'visible' });
  await addSubmenu.getByRole('menuitem', { name: '日历' }).click();
  await t.page.getByTestId('calendar-compact').waitFor({ state: 'visible' });

  t.assert(
    externalRequests.length === 0,
    `日历组件应 100% 离线运行，但检测到外部请求: ${externalRequests.join(', ')}`,
  );

  t.log('calendar-widget E2E OK (0 external requests)');
}
