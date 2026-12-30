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
    calendar: { weekStartsOn: 'monday', showLunar: true, showHolidays: true },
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

export default async function timeProgressWidget(t) {
  // 1. Seed a clean offline layout without time-progress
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
    (await t.page.locator('[data-widget-type="time-progress"]').count()) === 0,
    '默认布局不应包含时间进度组件',
  );

  // 2. Add 时间进度 from AddWidgetMenu in edit mode (default 2×2 compact variant)
  await t.page.locator('button[title="编辑布局"]').click();
  await t.page.getByRole('button', { name: '添加', exact: true }).click();
  const addMenu = t.page.getByTestId('add-widget-menu');
  await addMenu.waitFor({ state: 'visible' });
  await addMenu.getByRole('button', { name: '时间进度', exact: true }).click();

  const widgetBox = t.page.locator('[data-widget-type="time-progress"]').first();
  await widgetBox.waitFor({ state: 'visible' });
  await t.page.getByTestId('time-progress-compact').waitFor({ state: 'visible' });
  await assertNoOverflow(t, 'time-progress-compact');

  const compactBars = await widgetBox.getByRole('progressbar').count();
  t.assert(compactBars === 4, `紧凑模式应渲染 4 个进度条，实际 ${compactBars}`);
  t.assert(
    (await t.page.locator('[data-testid="time-progress-remaining-day"]').count()) === 0,
    '紧凑模式不应显示剩余时间详情',
  );

  // Exit edit mode for a clean 2×2 screenshot
  await t.page.locator('button[title="完成"]').click();
  await t.page.waitForTimeout(250);
  await t.shot('01-time-progress-compact-2x2');

  // 3. Re-enter edit mode and switch to 宽幅 (4×2) via appearance popover
  await t.page.locator('button[title="编辑布局"]').click();
  await t.page.waitForTimeout(200);

  await widgetBox.getByTestId('widget-appearance').click();
  const appearanceMenu = t.page.getByTestId('widget-appearance-menu');
  await appearanceMenu.waitFor({ state: 'visible' });
  const optionsText = await appearanceMenu.innerText();
  t.assert(
    optionsText.includes('紧凑 (2×2)') && optionsText.includes('宽幅 (4×2)'),
    `时间进度外观列表不完整: ${JSON.stringify(optionsText)}`,
  );

  await appearanceMenu.getByText('宽幅 (4×2)', { exact: true }).click();
  await t.page.getByTestId('time-progress-wide').waitFor({ state: 'visible' });
  await t.page.waitForFunction(() => {
    const el = document.querySelector('[data-testid="time-progress-wide"]');
    return el ? el.clientWidth >= 240 : false;
  });

  await t.page.locator('button[title="完成"]').click();
  await t.page.waitForTimeout(250);
  await assertNoOverflow(t, 'time-progress-wide');

  const remainingDay = (await t.page.getByTestId('time-progress-remaining-day').innerText()).trim();
  const remainingWeekBefore = (await t.page.getByTestId('time-progress-remaining-week').innerText()).trim();
  const remainingMonth = (await t.page.getByTestId('time-progress-remaining-month').innerText()).trim();
  const remainingYear = (await t.page.getByTestId('time-progress-remaining-year').innerText()).trim();
  t.assert(/^剩余 \d+ 小时$/.test(remainingDay), `今日剩余文案异常: ${remainingDay}`);
  t.assert(/^剩余 \d+ 天$/.test(remainingWeekBefore), `本周剩余文案异常: ${remainingWeekBefore}`);
  t.assert(/^剩余 \d+ 天$/.test(remainingMonth), `本月剩余文案异常: ${remainingMonth}`);
  t.assert(/^剩余 \d+ 天$/.test(remainingYear), `今年剩余文案异常: ${remainingYear}`);

  await t.shot('02-time-progress-wide-4x2');

  // 4. Verify persistence across reload
  await waitForStorage(
    t,
    (state) =>
      state.pages
        .flat()
        .some(
          (item) =>
            item.type === 'time-progress' &&
            item.data?.variant === 'wide' &&
            item.w === 4 &&
            item.h === 2,
        ),
    '时间进度宽幅布局持久化',
  );

  await t.reload();
  await t.page.getByTestId('time-progress-wide').waitFor({ state: 'visible' });
  await assertNoOverflow(t, 'time-progress-wide');

  // 5. Switch calendar weekStartsOn to sunday and verify 本周 updates immediately without reload
  await t.page.locator('[data-testid="settings-trigger"]').click();
  await t.page.getByTestId('settings-drawer').waitFor({ state: 'visible' });
  await t.page.getByTestId('settings-tab-widgets').click();
  await t.page.getByTestId('settings-section-calendar').waitFor({ state: 'visible' });
  await t.page.getByTestId('calendar-week-start-sunday').click();
  await t.page.keyboard.press('Escape');

  const remainingWeekAfter = (await t.page.getByTestId('time-progress-remaining-week').innerText()).trim();
  t.assert(
    remainingWeekAfter !== remainingWeekBefore,
    `切换每周起始日后「本周」剩余天数应立即变化（切换前 ${remainingWeekBefore}，切换后 ${remainingWeekAfter}）`,
  );

  // 6. Delete with undo toast, restore, then delete and re-add via desktop ContextMenu
  await t.page.locator('button[title="编辑布局"]').click();
  await t.page.waitForTimeout(200);
  await t.page.locator('[data-widget-type="time-progress"] button[title="删除"]').first().click();
  await t.page
    .getByTestId('toaster')
    .getByText('已删除「时间进度」', { exact: false })
    .waitFor({ state: 'visible' });
  t.assert(
    (await t.page.locator('[data-widget-type="time-progress"]').count()) === 0,
    '删除后应移除时间进度组件',
  );

  await t.page.getByTestId('toaster').getByRole('button', { name: '撤销' }).click();
  await t.page.getByTestId('time-progress-wide').waitFor({ state: 'visible' });

  await t.page.locator('[data-widget-type="time-progress"] button[title="删除"]').first().click();
  await t.page.locator('button[title="完成"]').click();
  await t.page.waitForTimeout(200);

  await t.page.mouse.click(40, 400, { button: 'right' });
  const contextMenu = t.page.locator('[role="menu"]').first();
  await contextMenu.waitFor({ state: 'visible' });
  await contextMenu.getByRole('menuitem', { name: '添加组件' }).hover();
  const addSubmenu = t.page.getByTestId('context-submenu-add-widget');
  await addSubmenu.waitFor({ state: 'visible' });
  await addSubmenu.getByRole('menuitem', { name: '时间进度', exact: true }).click();
  await t.page.getByTestId('time-progress-compact').waitFor({ state: 'visible' });

  t.assert(
    externalRequests.length === 0,
    `时间进度组件应 100% 离线运行，但检测到外部请求: ${externalRequests.join(', ')}`,
  );

  t.log('time-progress-widget E2E OK (0 external requests)');
}
