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
    pomodoro: { focusMinutes: 25, shortBreakMinutes: 5, longBreakMinutes: 15, calmMode: false },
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

export default async function habitWidget(t) {
  // 1. Seed a clean offline layout and verify default layout has no habit widget.
  // Unload the initial default-Bing page via clearAll() before attaching the request listener.
  await t.clearAll();
  await t.page.setViewportSize({ width: 1440, height: 900 });
  await t.seedStorage({
    [LAYOUT_KEY]: JSON.stringify({ state: makeBaseState(), version: 6 }),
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
    (await t.page.locator('[data-widget-type="habit"]').count()) === 0,
    '默认布局不应包含 habit 组件',
  );

  // 2. Add 习惯打卡 from AddWidgetMenu in edit mode
  await t.page.locator('button[title="编辑布局"]').click();
  await t.page.getByRole('button', { name: '添加', exact: true }).click();
  const addMenu = t.page.getByTestId('add-widget-menu');
  await addMenu.waitFor({ state: 'visible' });
  await addMenu.getByRole('button', { name: '习惯打卡' }).click();
  await t.page.getByTestId('habit-widget-compact').waitFor({ state: 'visible' });
  await t.page.locator('button[title="完成"]').click();
  await t.page.waitForTimeout(250);

  await assertNoOverflow(t, 'habit-widget-compact');
  await t.shot('01-habit-widget-compact-empty');

  // 3. Create habit via preset chip and custom inline form, then toggle check-in
  await t.page.getByTestId('habit-preset-喝水').click();
  await t.page.getByTestId('habit-widget-list').waitFor({ state: 'visible' });

  const input = t.page.getByTestId('habit-widget-input');
  await input.click();
  await input.fill('晚间阅读');
  await input.press('Enter');

  t.assert(
    (await t.page.getByTestId('habit-widget-progress').innerText()) === '0/2',
    '添加两条习惯后今日进度应为 0/2',
  );

  // Click first habit row to check in today
  const firstRow = t.page.locator('[data-testid^="habit-row-"]').first();
  await firstRow.click();
  t.assert(
    (await t.page.getByTestId('habit-widget-progress').innerText()) === '1/2',
    '打卡后今日进度应更新为 1/2',
  );
  t.assert(
    (await t.page.locator('[data-testid^="habit-streak-"]').first().innerText()).includes('1天'),
    '打卡后连续天数应更新为 1天',
  );

  await assertNoOverflow(t, 'habit-widget-compact');
  await t.shot('02-habit-widget-compact-checked');

  // 4. Switch to wide (4×2) variant via edit-mode 外观 popover and verify 7-day dots
  await t.page.locator('button[title="编辑布局"]').click();
  await t.page.waitForTimeout(250);
  const habitCard = t.page.locator('[data-widget-type="habit"]').first();
  await habitCard.getByTestId('widget-appearance').click();
  const appearanceMenu = t.page.getByTestId('widget-appearance-menu');
  await appearanceMenu.waitFor({ state: 'visible' });
  await appearanceMenu.getByText('宽幅 (4×2)', { exact: true }).click();
  await t.page.getByTestId('habit-widget-wide').waitFor({ state: 'visible' });
  await t.page.locator('button[title="完成"]').click();
  await t.page.waitForTimeout(250);

  const dotCount = await t.page.locator('[data-testid^="habit-dots-"]').first().locator('[data-testid^="habit-dot-"]').count();
  t.assert(dotCount === 7, `宽幅模式每条习惯应展示 7 个打卡圆点，实际: ${dotCount}`);
  const checkedDots = await t.page
    .locator('[data-testid^="habit-dots-"]')
    .first()
    .locator('[data-checked="true"]')
    .count();
  t.assert(checkedDots === 1, `打卡今天后应有 1 个已打卡圆点，实际: ${checkedDots}`);

  await assertNoOverflow(t, 'habit-widget-wide');
  await t.shot('03-habit-widget-wide-4x2');

  // 5. Verify inline manage mode (rename & delete)
  await t.page.getByTestId('habit-widget-manage-toggle').click();
  const secondRenameInput = t.page.locator('[data-testid^="habit-rename-input-"]').nth(1);
  await secondRenameInput.fill('睡前阅读 20 分钟');
  await secondRenameInput.press('Enter');
  await t.page.getByTestId('habit-widget-manage-toggle').click();
  t.assert(
    (await t.page.getByTestId('habit-widget-list').innerText()).includes('睡前阅读 20 分钟'),
    '内联重命名后列表应立即显示新名称',
  );

  // 6. Wait for storage persistence and verify reload keeps variant + habits + check-ins
  await waitForStorage(
    t,
    (state) => {
      const items = state.pages.flat();
      return (
        items.some((item) => item.type === 'habit' && item.data?.variant === 'wide') &&
        state.productivity?.habits?.some((h) => h.name === '喝水' && h.checkIns.length === 1) &&
        state.productivity?.habits?.some((h) => h.name === '睡前阅读 20 分钟')
      );
    },
    '习惯打卡组件与打卡记录持久化',
  );

  await t.reload();
  await t.page.getByTestId('habit-widget-wide').waitFor({ state: 'visible' });
  t.assert(
    (await t.page.getByTestId('habit-widget-progress').innerText()) === '1/2',
    '刷新后今日打卡进度 1/2 应保持',
  );
  t.assert(
    (await t.page.getByTestId('habit-widget-list').innerText()).includes('睡前阅读 20 分钟'),
    '刷新后习惯列表应保持',
  );

  // 7. Also verify adding 习惯打卡 from desktop right-click ContextMenu works
  await t.page.mouse.click(40, 450, { button: 'right' });
  const contextMenu = t.page.locator('[role="menu"]').first();
  await contextMenu.waitFor({ state: 'visible' });
  await contextMenu.getByRole('menuitem', { name: '添加组件' }).hover();
  const addSubmenu = t.page.getByTestId('context-submenu-add-widget');
  await addSubmenu.waitFor({ state: 'visible' });
  await addSubmenu.getByRole('menuitem', { name: '习惯打卡' }).click();
  await t.page.getByTestId('habit-widget-compact').waitFor({ state: 'visible' });
  t.assert(
    (await t.page.locator('[data-widget-type="habit"]').count()) === 2,
    '右键菜单添加习惯打卡后网格中应有两个 habit 组件',
  );

  // 8. Verify dark theme rendering with both compact (2×2) and wide (4×2) cards visible
  const currentState = await waitForStorage(
    t,
    (state) => state.pages.flat().filter((item) => item.type === 'habit').length === 2,
    '两个 habit 组件持久化',
  );
  await t.seedStorage({
    [LAYOUT_KEY]: JSON.stringify({
      state: {
        ...currentState,
        wallpaper: { ...currentState.wallpaper, source: 'color', colorId: 'aurora' },
      },
      version: 6,
    }),
  });
  await t.reload();
  await t.page.getByTestId('habit-widget-compact').waitFor({ state: 'visible' });
  await t.page.getByTestId('habit-widget-wide').waitFor({ state: 'visible' });
  await t.page.waitForTimeout(250);
  await assertNoOverflow(t, 'habit-widget-compact');
  await assertNoOverflow(t, 'habit-widget-wide');
  await t.shot('04-habit-widget-dark-theme');

  t.assert(
    externalRequests.length === 0,
    `习惯打卡组件应 100% 离线运行，但检测到外部请求: ${externalRequests.join(', ')}`,
  );

  t.log('habit-widget E2E OK (0 external requests)');
}
