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

export default async function productivityWidgets(t) {
  // 1. Seed a clean offline layout and verify default layout has no productivity cards.
  // Unload the initial default-Bing page via clearAll() before attaching the request listener.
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

  for (const type of ['todo', 'note', 'pomodoro']) {
    t.assert(
      (await t.page.locator(`[data-widget-type="${type}"]`).count()) === 0,
      `默认布局不应包含 ${type} 组件`,
    );
  }

  // 2. Add 待办清单 and 便签 from AddWidgetMenu in edit mode
  await t.page.locator('button[title="编辑布局"]').click();
  await t.page.getByRole('button', { name: '添加', exact: true }).click();
  const addMenu = t.page.getByTestId('add-widget-menu');
  await addMenu.waitFor({ state: 'visible' });
  await addMenu.getByRole('button', { name: '待办清单' }).click();
  await t.page.getByTestId('todo-widget-compact').waitFor({ state: 'visible' });

  await t.page.getByRole('button', { name: '添加', exact: true }).click();
  await addMenu.waitFor({ state: 'visible' });
  await addMenu.getByRole('button', { name: '便签' }).click();
  await t.page.getByTestId('note-widget-compact').waitFor({ state: 'visible' });

  // Exit edit mode and add 番茄钟 from desktop right-click ContextMenu
  await t.page.locator('button[title="完成"]').click();
  await t.page.waitForTimeout(250);

  await t.page.mouse.click(40, 450, { button: 'right' });
  const contextMenu = t.page.locator('[role="menu"]').first();
  await contextMenu.waitFor({ state: 'visible' });
  await contextMenu.getByRole('menuitem', { name: '添加组件' }).hover();
  const addSubmenu = t.page.getByTestId('context-submenu-add-widget');
  await addSubmenu.waitFor({ state: 'visible' });
  await addSubmenu.getByRole('menuitem', { name: '番茄钟' }).click();
  await t.page.getByTestId('pomodoro-widget-compact').waitFor({ state: 'visible' });

  // Verify no overflow on all 3 compact (2×2) cards
  await assertNoOverflow(t, 'todo-widget-compact');
  await assertNoOverflow(t, 'note-widget-compact');
  await assertNoOverflow(t, 'pomodoro-widget-compact');
  await t.shot('01-productivity-widgets-compact-2x2');

  // 3. Interact directly with all 3 widgets (and confirm clicking/typing does NOT enter edit mode)
  const todoInput = t.page.getByTestId('todo-widget-input');
  await todoInput.click();
  await todoInput.fill('完成桌面组件回归测试');
  await todoInput.press('Enter');
  await t.page.getByTestId('todo-widget-list').waitFor({ state: 'visible' });

  // Hold mouse down briefly on input (>850ms) to ensure long-press edit mode is NOT triggered
  const inputBox = await todoInput.boundingBox();
  t.assert(inputBox !== null, 'todo-widget-input 应有边界框');
  await t.page.mouse.move(inputBox.x + 12, inputBox.y + inputBox.height / 2);
  await t.page.mouse.down();
  await t.page.waitForTimeout(900);
  await t.page.mouse.up();
  t.assert(
    (await t.page.locator('button[title="完成"]').count()) === 0,
    '在待办输入框内按住不应触发长按进入编辑模式',
  );

  // Toggle the newly added todo
  const firstTodoToggle = t.page.locator('[data-testid^="todo-widget-toggle-"]').first();
  await firstTodoToggle.click();

  // Edit note with a Markdown checklist and toggle checkbox
  const noteTextarea = t.page.getByTestId('note-widget-textarea');
  await noteTextarea.click();
  await noteTextarea.fill('今日记录\n- [ ] 检查打包产物\n- [ ] 提交代码');
  await t.page.getByTestId('note-widget-checkbox-1').waitFor({ state: 'visible' });
  await t.page.getByTestId('note-widget-checkbox-1').click();
  t.assert(
    (await t.page.getByTestId('note-widget-summary').innerText()).includes('1/2'),
    '勾选一条便签清单后摘要应为 清单 1/2',
  );

  // Start then pause Pomodoro timer
  const pomoToggle = t.page.getByTestId('pomodoro-widget-toggle');
  await pomoToggle.click();
  t.assert((await pomoToggle.innerText()).includes('暂停'), '点击开始后番茄钟应进入运行状态');
  await t.page.waitForTimeout(300);
  await pomoToggle.click();
  t.assert((await pomoToggle.innerText()).includes('继续'), '点击暂停后番茄钟应进入暂停状态');

  // 4. Verify instant two-way sync with ProductivityDrawer via corner open buttons
  await t.page.getByTestId('todo-widget-open-drawer').click();
  await t.page.getByTestId('productivity-drawer').waitFor({ state: 'visible' });
  await t.page.getByTestId('productivity-panel-todo').waitFor({ state: 'visible' });
  t.assert(
    (await t.page.getByTestId('todo-list').innerText()).includes('完成桌面组件回归测试'),
    '效率面板待办列表应立即同步桌面卡片的新增待办',
  );

  // Set Daily Focus inside drawer and confirm it immediately appears on TodoWidget
  await t.page.getByTestId('daily-focus-input').fill('专注打磨桌面卡片');
  await t.page.keyboard.press('Escape');
  await t.page.getByTestId('todo-widget-daily-focus').waitFor({ state: 'visible' });
  t.assert(
    (await t.page.getByTestId('todo-widget-daily-focus').innerText()).includes('专注打磨桌面卡片'),
    '待办卡片应立即显示今日专注',
  );

  // 5. Switch all 3 widgets to wide (4×2): Todo & Note via edit-mode 外观 popover, Pomodoro via right-click menu
  await t.page.locator('button[title="编辑布局"]').click();
  await t.page.waitForTimeout(250);

  for (const type of ['todo', 'note']) {
    const card = t.page.locator(`[data-widget-type="${type}"]`).first();
    await card.getByTestId('widget-appearance').click();
    const menu = t.page.getByTestId('widget-appearance-menu');
    await menu.waitFor({ state: 'visible' });
    await menu.getByText('宽幅 (4×2)', { exact: true }).click();
    await t.page.getByTestId(`${type}-widget-wide`).waitFor({ state: 'visible' });
  }

  await t.page.locator('button[title="完成"]').click();
  await t.page.waitForTimeout(250);

  // Switch Pomodoro to wide (4×2) via right-click context menu
  const pomoCard = t.page.locator('[data-widget-type="pomodoro"]').first();
  await pomoCard.click({ button: 'right' });
  const itemMenu = t.page.locator('[role="menu"]').first();
  await itemMenu.waitFor({ state: 'visible' });
  await itemMenu.getByRole('menuitem', { name: '更改外观' }).hover();
  await t.page.getByRole('menuitem', { name: '宽幅 (4×2)' }).click();
  await t.page.getByTestId('pomodoro-widget-wide').waitFor({ state: 'visible' });

  await t.page.waitForTimeout(250);
  await assertNoOverflow(t, 'todo-widget-wide');
  await assertNoOverflow(t, 'note-widget-wide');
  await assertNoOverflow(t, 'pomodoro-widget-wide');
  await t.shot('02-productivity-widgets-wide-4x2');

  // 6. Wait for storage persistence and reload
  await waitForStorage(
    t,
    (state) => {
      const items = state.pages.flat();
      const noteItem = items.find((item) => item.type === 'note' && item.data?.variant === 'wide');
      const boundNote = state.productivity?.noteItems?.find(
        (note) => note.id === noteItem?.data?.noteId,
      );
      return (
        items.some((item) => item.type === 'todo' && item.data?.variant === 'wide') &&
        Boolean(noteItem) &&
        items.some((item) => item.type === 'pomodoro' && item.data?.variant === 'wide') &&
        state.productivity?.todos?.some((todo) => todo.text === '完成桌面组件回归测试' && todo.completed) &&
        Boolean(boundNote?.content?.includes('- [x] 检查打包产物')) &&
        state.productivity?.pomodoro?.status === 'paused'
      );
    },
    '三个效率卡片及状态持久化',
  );

  await t.reload();
  await t.page.getByTestId('todo-widget-wide').waitFor({ state: 'visible' });
  await t.page.getByTestId('note-widget-wide').waitFor({ state: 'visible' });
  await t.page.getByTestId('pomodoro-widget-wide').waitFor({ state: 'visible' });
  t.assert(
    (await t.page.getByTestId('note-widget-summary').innerText()).includes('1/2'),
    '刷新后便签清单状态应保持',
  );
  t.assert(
    (await t.page.getByTestId('pomodoro-widget-toggle').innerText()).includes('继续'),
    '刷新后番茄钟暂停状态应保持',
  );

  t.assert(
    externalRequests.length === 0,
    `效率卡片应 100% 离线运行，但检测到外部请求: ${externalRequests.join(', ')}`,
  );

  t.log('productivity-widgets E2E OK (0 external requests)');
}
