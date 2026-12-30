// E2E：画布专注条（默认关闭、设置页开启、行内勾选、待办计数深链、编辑模式隐藏）+ 暂停番茄钟顶栏胶囊 + 重载持久化。
const LAYOUT_KEY = 'shining-layout-storage';

export default async function focusGlanceBar(t) {
  await t.clearAll();
  await t.seedStorage({
    [LAYOUT_KEY]: JSON.stringify({
      state: {
        pages: [
          [
            { i: 'clock', x: 2, y: 0, w: 2, h: 2, type: 'clock', pinned: true, data: { variant: 'default' } },
            { i: 'search', x: 5, y: 0, w: 8, h: 1, type: 'search', pinned: true, data: { variant: 'default' } },
            { i: 'weather', x: 14, y: 0, w: 2, h: 2, type: 'weather', pinned: true, data: { variant: 'default' } },
          ],
        ],
        currentPage: 0,
        wallpaper: { source: 'color', colorId: 'aurora', rotation: 'manual', paused: true },
        appearance: { labelStyle: 'auto', showLabels: true, iconSize: 'md' },
      },
      version: 5,
    }),
  });
  await t.reload();
  await t.page.setViewportSize({ width: 1280, height: 800 });

  // 1. Seed Daily Focus + 1 pending todo, verify FocusGlanceBar is hidden by default
  await t.page.getByTestId('productivity-trigger').click();
  await t.page.getByTestId('productivity-drawer').waitFor({ state: 'visible' });
  await t.page.getByTestId('daily-focus-input').fill('完成画布专注条验收');
  await t.page.getByTestId('todo-input').fill('核对设置页间距节奏');
  await t.page.getByTestId('todo-add-btn').click();
  await t.page.keyboard.press('Escape');
  await t.page.getByTestId('productivity-drawer').waitFor({ state: 'hidden' });

  t.assert(
    (await t.page.getByTestId('focus-glance-bar').count()) === 0,
    '默认关闭时画布专注条不应渲染',
  );

  // 2. Enable 画布专注条 in WidgetsTab
  await t.page.locator('button[title="Settings"]').click();
  await t.page.getByTestId('settings-drawer').waitFor({ state: 'visible' });
  await t.page.getByTestId('settings-tab-widgets').click();
  await t.page.getByTestId('settings-section-focus-glance').waitFor({ state: 'visible' });

  const glanceSwitch = t.page.getByTestId('widgets-show-focus-glance-switch');
  t.assert(!(await glanceSwitch.isChecked()), '画布专注条开关默认应为关闭');
  await glanceSwitch.click();
  t.assert(await glanceSwitch.isChecked(), '点击后画布专注条开关应变为开启');
  await t.shot('01-widgets-tab-focus-glance');

  await t.page.keyboard.press('Escape');
  await t.page.getByTestId('settings-drawer').waitFor({ state: 'hidden' });

  // 3. Verify FocusGlanceBar appears on canvas with Daily Focus & pending todo chip
  const bar = t.page.getByTestId('focus-glance-bar');
  await bar.waitFor({ state: 'visible' });
  const focusText = (await t.page.getByTestId('focus-glance-text').textContent())?.trim();
  t.assert(focusText === '完成画布专注条验收', `专注条应显示今日专注文本，实测 ${focusText}`);
  const todoChip = (await t.page.getByTestId('focus-glance-todo-chip').textContent())?.trim();
  t.assert(todoChip === '待办 1', `待办计数应显示「待办 1」，实测 ${todoChip}`);
  await t.shot('02-canvas-focus-glance-active');

  // 4. Toggle Daily Focus completion inline on the canvas pill
  const toggleBtn = t.page.getByTestId('focus-glance-toggle');
  await toggleBtn.click();
  t.assert(
    (await toggleBtn.getAttribute('aria-pressed')) === 'true',
    '点击专注条复选框应行内切换完成状态',
  );

  // 5. Clicking focus text opens ProductivityDrawer on the todo tab
  await t.page.getByTestId('focus-glance-open').click();
  await t.page.getByTestId('productivity-panel-todo').waitFor({ state: 'visible' });

  // 6. Start and pause Pomodoro, close drawer, verify paused toolbar pill stays visible
  await t.page.getByTestId('productivity-tab-pomodoro').click();
  await t.page.getByTestId('productivity-panel-pomodoro').waitFor({ state: 'visible' });
  await t.page.getByTestId('pomodoro-toggle-btn').click(); // start
  await t.page.getByTestId('pomodoro-toggle-btn').click(); // pause
  await t.page.keyboard.press('Escape');
  await t.page.getByTestId('productivity-drawer').waitFor({ state: 'hidden' });

  const pill = t.page.getByTestId('pomodoro-toolbar-pill');
  await pill.waitFor({ state: 'visible' });
  t.assert(
    (await pill.getAttribute('data-status')) === 'paused',
    '暂停后顶栏番茄钟胶囊应为 paused 状态',
  );
  const pausedLabel = (await t.page.getByTestId('pomodoro-paused-label').textContent())?.trim();
  t.assert(pausedLabel === '已暂停', `暂停胶囊应显示「已暂停」，实测 ${pausedLabel}`);
  await t.shot('03-canvas-completed-focus-and-paused-pomodoro');

  // 7. Clicking paused Pomodoro pill reopens ProductivityDrawer on pomodoro tab
  await pill.click();
  await t.page.getByTestId('productivity-panel-pomodoro').waitFor({ state: 'visible' });
  await t.page.keyboard.press('Escape');
  await t.page.getByTestId('productivity-drawer').waitFor({ state: 'hidden' });

  // 8. Edit mode hides FocusGlanceBar
  await t.page.locator('button[title="Edit Layout"]').click();
  t.assert(
    (await t.page.getByTestId('focus-glance-bar').count()) === 0,
    '进入编辑模式后画布专注条应隐藏',
  );
  await t.page.locator('button[title="Done"]').click();
  await bar.waitFor({ state: 'visible' });

  // 9. Reload and verify persistence across reloads
  await t.reload();
  await t.page.getByTestId('focus-glance-bar').waitFor({ state: 'visible' });
  t.assert(
    (await t.page.getByTestId('focus-glance-toggle').getAttribute('aria-pressed')) === 'true',
    '重载后今日专注完成状态应保留',
  );
  await t.page.getByTestId('pomodoro-toolbar-pill').waitFor({ state: 'visible' });
  t.assert(
    (await t.page.getByTestId('pomodoro-toolbar-pill').getAttribute('data-status')) === 'paused',
    '重载后暂停番茄钟胶囊应保持可见',
  );

  t.assert(t.pageErrors.length === 0, `页面报错: ${t.pageErrors.map(String).join('; ')}`);
}
