// E2E：效率面板抽屉（待办、便签、专注番茄钟）+ 顶栏倒计时胶囊 + 与设置抽屉互斥。
const LAYOUT_KEY = 'shining-layout-storage';

export default async function productivityDrawer(t) {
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

  // 1. Open ProductivityDrawer from top-right toolbar trigger
  await t.page.getByTestId('productivity-trigger').click();
  await t.page.getByTestId('productivity-drawer').waitFor({ state: 'visible' });

  // 2. Todo tab: set 今日专注 and add + toggle todos
  await t.page.getByTestId('daily-focus-input').fill('发布效率面板功能');
  await t.page.getByTestId('todo-input').fill('完成单元测试与构建');
  await t.page.getByTestId('todo-add-btn').click();
  await t.page.getByTestId('todo-input').fill('走查设置页间距');
  await t.page.getByTestId('todo-add-btn').click();

  const todoItems = t.page.getByTestId('todo-item');
  t.assert((await todoItems.count()) === 2, '应显示 2 条待办');
  await todoItems.first().locator('button').first().click();
  await t.shot('01-drawer-todo');

  // 3. Notes tab: write Markdown checklist and click to toggle
  await t.page.getByTestId('productivity-tab-notes').click();
  await t.page.getByTestId('productivity-panel-notes').waitFor({ state: 'visible' });
  await t.page
    .getByTestId('notes-textarea')
    .fill('工作记录\n- [ ] 检查备份导出恢复\n- [ ] 核对暗色模式对比度');
  await t.page.getByTestId('note-checkbox-1').click();
  const noteVal = await t.page.getByTestId('notes-textarea').inputValue();
  t.assert(noteVal.includes('- [x] 检查备份导出恢复'), '点击清单复选框应更新 Markdown 文本');
  await t.shot('02-drawer-notes');

  // 4. Pomodoro tab: start calm focus timer, close drawer, verify header countdown pill
  await t.page.getByTestId('productivity-tab-pomodoro').click();
  await t.page.getByTestId('productivity-panel-pomodoro').waitFor({ state: 'visible' });
  await t.page.getByTestId('pomodoro-label-input').fill('深度编码');
  await t.page.getByTestId('pomodoro-toggle-btn').click();
  const display = await t.page.getByTestId('pomodoro-display').textContent();
  t.assert(display === '25m', `极简模式应显示 25m，实测 ${display}`);
  await t.shot('03-drawer-pomodoro');

  // Close drawer with Escape -> header pill remains visible on clean canvas
  await t.page.keyboard.press('Escape');
  await t.page.getByTestId('productivity-drawer').waitFor({ state: 'hidden' });
  const pill = t.page.getByTestId('pomodoro-toolbar-pill');
  await pill.waitFor({ state: 'visible' });
  const pillText = (await pill.textContent())?.trim();
  t.assert(pillText?.includes('25m'), `顶栏胶囊应显示 25m，实测 ${pillText}`);
  await t.shot('04-canvas-with-pill');

  // 5. Mutual exclusion with SettingsPanel + persistence across reload
  await t.page.locator('button[title="Settings"]').click();
  await t.page.getByTestId('settings-drawer').waitFor({ state: 'visible' });
  t.assert((await t.page.getByTestId('productivity-drawer').count()) === 0, '打开设置时应关闭效率面板');

  await t.page.getByTestId('settings-tab-widgets').click();
  await t.page.getByTestId('settings-section-pomodoro').waitFor({ state: 'visible' });
  await t.shot('05-settings-widgets-pomodoro');

  // Reload and verify data persisted in chrome.storage.local
  await t.reload();
  await t.page.getByTestId('pomodoro-toolbar-pill').waitFor({ state: 'visible' });
  await t.page.getByTestId('productivity-trigger').click();
  await t.page.getByTestId('productivity-drawer').waitFor({ state: 'visible' });
  await t.page.getByTestId('productivity-tab-todo').click();
  const focusValue = await t.page.getByTestId('daily-focus-input').inputValue();
  t.assert(focusValue === '发布效率面板功能', `重载后今日专注应保留，实测 ${focusValue}`);

  t.assert(t.pageErrors.length === 0, `页面报错: ${t.pageErrors.map(String).join('; ')}`);
}
