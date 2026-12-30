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

  // 2. Todo tab: set 今日专注, add todos, toggle, delete single todo, and clear completed
  await t.page.getByTestId('daily-focus-input').fill('发布效率面板功能');
  await t.page.getByTestId('todo-input').fill('完成单元测试与构建');
  await t.page.getByTestId('todo-add-btn').click();
  await t.page.getByTestId('todo-input').fill('走查设置页间距');
  await t.page.getByTestId('todo-add-btn').click();
  await t.page.getByTestId('todo-input').fill('临时待删除项');
  await t.page.getByTestId('todo-add-btn').click();

  const todoItems = t.page.getByTestId('todo-item');
  t.assert((await todoItems.count()) === 3, '应显示 3 条待办');

  // Inline edit 1st todo via edit button + Enter save
  await todoItems.nth(0).hover();
  await todoItems.nth(0).locator('[data-testid^="todo-edit-"]').click();
  const editInput = todoItems.nth(0).locator('[data-testid^="todo-edit-input-"]');
  await editInput.fill('完成单元测试与构建（已更新）');
  await editInput.press('Enter');
  t.assert(
    (await todoItems.nth(0).locator('[data-testid^="todo-text-"]').textContent()) ===
      '完成单元测试与构建（已更新）',
    '行内编辑回车应保存新文本',
  );

  // Inline edit via double-click + Escape cancel without closing drawer
  await todoItems.nth(1).locator('[data-testid^="todo-text-"]').dblclick();
  const cancelInput = todoItems.nth(1).locator('[data-testid^="todo-edit-input-"]');
  await cancelInput.fill('不应保留的修改');
  await cancelInput.press('Escape');
  await t.page.getByTestId('productivity-drawer').waitFor({ state: 'visible' });
  t.assert(
    (await todoItems.nth(1).locator('[data-testid^="todo-text-"]').textContent()) ===
      '走查设置页间距',
    '行内编辑按 Escape 应取消修改且不关闭抽屉',
  );

  // Delete 3rd todo -> undo via toast restores it -> delete again cleanly
  await todoItems.nth(2).hover();
  await todoItems.nth(2).locator('[data-testid^="todo-delete-"]').click();
  t.assert((await todoItems.count()) === 2, '删除后应剩余 2 条待办');
  const deleteUndoBtn = t.page.getByTestId('toast-action').last();
  await deleteUndoBtn.waitFor({ state: 'visible' });
  t.assert((await deleteUndoBtn.textContent())?.trim() === '撤销', '删除待办后应显示撤销按钮');
  await deleteUndoBtn.click();
  t.assert((await todoItems.count()) === 3, '点击撤销后应恢复被删除的待办');
  t.assert(
    (await todoItems.nth(2).locator('[data-testid^="todo-text-"]').textContent()) ===
      '临时待删除项',
    '撤销后应恢复到原始位置',
  );
  await todoItems.nth(2).hover();
  await todoItems.nth(2).locator('[data-testid^="todo-delete-"]').click();
  t.assert((await todoItems.count()) === 2, '再次删除后应剩余 2 条待办');

  // Complete 1st todo, clear completed, undo via toast, then clear again
  await todoItems.first().locator('[data-testid^="todo-toggle-"]').click();
  await t.page.getByTestId('todo-clear-completed').click();
  t.assert((await todoItems.count()) === 1, '清理已完成待办后应剩余 1 条待办');
  const clearUndoBtn = t.page.getByTestId('toast-action').last();
  await clearUndoBtn.waitFor({ state: 'visible' });
  await clearUndoBtn.click();
  t.assert((await todoItems.count()) === 2, '撤销清理后应恢复已完成待办');
  await t.page.getByTestId('todo-clear-completed').click();
  t.assert((await todoItems.count()) === 1, '再次清理已完成待办后应剩余 1 条待办');
  t.assert(
    (await todoItems.first().locator('[data-testid^="todo-text-"]').textContent()) ===
      '走查设置页间距',
    '清理完成后应保留未完成待办',
  );

  // Add one more todo, reorder it up, toggle it, and promote a todo to 今日专注
  await t.page.getByTestId('todo-input').fill('确认本地存储持久化');
  await t.page.getByTestId('todo-add-btn').click();
  t.assert((await todoItems.count()) === 2, '新增后应显示 2 条待办');
  await todoItems.nth(1).hover();
  await todoItems.nth(1).locator('[data-testid^="todo-move-up-"]').click();
  t.assert(
    (await todoItems.nth(0).locator('[data-testid^="todo-text-"]').textContent()) ===
      '确认本地存储持久化',
    '点击上移后第 2 条待办应移动到首位',
  );
  // Move back down so order matches persistence check below, then verify reorder persistence
  await todoItems.nth(0).hover();
  await todoItems.nth(0).locator('[data-testid^="todo-move-down-"]').click();
  t.assert(
    (await todoItems.nth(1).locator('[data-testid^="todo-text-"]').textContent()) ===
      '确认本地存储持久化',
    '点击下移后应恢复顺序',
  );
  // Promote 1st todo to 今日专注 then restore original dailyFocus text
  await todoItems.nth(0).hover();
  await todoItems.nth(0).locator('[data-testid^="todo-promote-focus-"]').click();
  t.assert(
    (await t.page.getByTestId('daily-focus-input').inputValue()) === '走查设置页间距',
    '点击设为专注应更新今日专注内容',
  );
  await t.page.getByTestId('daily-focus-input').fill('发布效率面板功能');

  await todoItems.nth(1).locator('[data-testid^="todo-toggle-"]').click();
  await t.shot('01-drawer-todo');

  // 2b. Promote todo via 开始番茄 -> switches to Pomodoro tab, sets focusLabel, starts timer
  await todoItems.nth(0).hover();
  await todoItems.nth(0).locator('[data-testid^="todo-start-pomodoro-"]').click();
  await t.page.getByTestId('productivity-panel-pomodoro').waitFor({ state: 'visible' });
  t.assert(
    (await t.page.getByTestId('pomodoro-label-input').inputValue()) === '走查设置页间距',
    '点击开始番茄应自动同步专注事项标签',
  );
  t.assert(
    (await t.page.getByTestId('pomodoro-toggle-btn').textContent())?.includes('暂停'),
    '点击开始番茄应立即启动专注计时',
  );
  await t.page.getByTestId('pomodoro-reset-btn').click();
  // Restore dailyFocus for reload assertion
  await t.page.getByTestId('productivity-tab-todo').click();
  await t.page.getByTestId('daily-focus-input').fill('发布效率面板功能');

  // 3. Notes tab: clean plain-text scratchpad without duplicated checklist controls
  await t.page.getByTestId('productivity-tab-notes').click();
  await t.page.getByTestId('productivity-panel-notes').waitFor({ state: 'visible' });
  t.assert(
    (await t.page.getByTestId('notes-checklist-section').count()) === 0,
    '便签页不应渲染清单快捷勾选卡片',
  );
  t.assert(
    (await t.page.getByTestId('notes-insert-checkbox').count()) === 0,
    '便签页不应渲染插入清单项按钮',
  );
  const noteSample = '工作记录\n- [ ] 检查备份导出恢复\n参考链接：https://example.com';
  await t.page.getByTestId('notes-textarea').fill(noteSample);
  t.assert(
    (await t.page.getByTestId('notes-checklist-section').count()) === 0,
    '输入包含 - [ ] 的文本后也不应渲染清单快捷勾选卡片',
  );
  const charCount = (await t.page.getByTestId('notes-char-count').textContent())?.trim();
  t.assert(charCount === `${noteSample.length} 字`, `便签字数统计应准确，实测 ${charCount}`);
  // Copy notes and undoable clear notes
  await t.page.getByTestId('notes-copy-btn').click();
  await t.page.getByTestId('toaster').waitFor({ state: 'visible' });
  await t.page.getByTestId('notes-clear-btn').click();
  t.assert(
    (await t.page.getByTestId('notes-textarea').inputValue()) === '',
    '点击清空后便签内容应被清空',
  );
  const notesUndoBtn = t.page.getByTestId('toast-action').last();
  await notesUndoBtn.waitFor({ state: 'visible' });
  await notesUndoBtn.click();
  t.assert(
    (await t.page.getByTestId('notes-textarea').inputValue()) === noteSample,
    '点击撤销后应恢复完整便签内容',
  );
  await t.shot('02-drawer-notes');

  // 4. Pomodoro tab: phase switches, calm mode toggle, reset, skip + toast/counter, then run focus
  await t.page.getByTestId('productivity-tab-pomodoro').click();
  await t.page.getByTestId('productivity-panel-pomodoro').waitFor({ state: 'visible' });
  await t.page.getByTestId('pomodoro-label-input').fill('深度编码');

  // Switch phases via pomodoro-phase-*
  await t.page.getByTestId('pomodoro-phase-shortBreak').click();
  t.assert(
    (await t.page.getByTestId('pomodoro-display').textContent()) === '5m',
    '切换到短休后极简模式应显示 5m',
  );
  await t.page.getByTestId('pomodoro-phase-longBreak').click();
  t.assert(
    (await t.page.getByTestId('pomodoro-display').textContent()) === '15m',
    '切换到长休后极简模式应显示 15m',
  );
  await t.page.getByTestId('pomodoro-phase-focus').click();
  t.assert(
    (await t.page.getByTestId('pomodoro-display').textContent()) === '25m',
    '切回专注后极简模式应显示 25m',
  );

  // Toggle calm mode between 25m and 25:00
  const calmSwitch = t.page.locator('#drawer-pomodoro-calm-mode');
  await calmSwitch.click();
  const exactDisplay = await t.page.getByTestId('pomodoro-display').textContent();
  t.assert(exactDisplay === '25:00', `关闭极简模式应显示 25:00，实测 ${exactDisplay}`);
  await calmSwitch.click();
  const calmDisplay = await t.page.getByTestId('pomodoro-display').textContent();
  t.assert(calmDisplay === '25m', `重新开启极简模式应显示 25m，实测 ${calmDisplay}`);

  // Start and reset timer via pomodoro-reset-btn
  await t.page.getByTestId('pomodoro-toggle-btn').click();
  t.assert(
    (await t.page.getByTestId('pomodoro-toggle-btn').textContent())?.includes('暂停'),
    '开始计时后主按钮应显示暂停',
  );
  await t.page.getByTestId('pomodoro-reset-btn').click();
  t.assert(
    (await t.page.getByTestId('pomodoro-toggle-btn').textContent())?.includes('开始专注'),
    '重置计时后主按钮应恢复为开始专注',
  );

  // Skip focus phase -> verify toast, completed counter increment, and transition to shortBreak
  await t.page.getByTestId('pomodoro-skip-btn').click();
  const toaster = t.page.getByTestId('toaster');
  await toaster.waitFor({ state: 'visible' });
  t.assert(
    (await toaster.textContent())?.includes('已记入一次专注，休息一下吧'),
    '跳过专注阶段应弹出专注完成提示',
  );
  const completedCount = (await t.page.getByTestId('pomodoro-completed-count').textContent())?.trim();
  t.assert(completedCount === '1 次', `跳过专注后今日已完成专注应为 1 次，实测 ${completedCount}`);
  const historySummary = (await t.page.getByTestId('pomodoro-history-summary').textContent())?.trim();
  t.assert(
    historySummary === '1 次 · 25 分钟',
    `跳过专注后近 7 天专注统计应为 1 次 · 25 分钟，实测 ${historySummary}`,
  );
  t.assert(
    (await t.page.getByTestId('pomodoro-history-bars').locator('> div').count()) === 7,
    '近 7 天专注条应渲染 7 天柱状项',
  );
  t.assert(
    (await t.page.getByTestId('pomodoro-display').textContent()) === '5m',
    '跳过专注后应自动切到短休 5m',
  );

  // Skip shortBreak -> verify return toast and focus phase
  await t.page.getByTestId('pomodoro-skip-btn').click();
  t.assert(
    (await toaster.textContent())?.includes('已切回专注阶段'),
    '跳过短休阶段应弹出切回专注提示',
  );

  // Start calm focus timer, verify audio controls (preview, chime toggle, ambient selection, volume), close drawer, verify header countdown pill
  const soundSwitch = t.page.getByTestId('drawer-pomodoro-sound-enabled');
  t.assert(await soundSwitch.isChecked(), '阶段结束提示音默认应开启');
  await t.page.getByTestId('pomodoro-chime-preview').click();
  await soundSwitch.click();
  t.assert(!(await soundSwitch.isChecked()), '点击后阶段结束提示音应关闭');
  await soundSwitch.click();
  t.assert(await soundSwitch.isChecked(), '再次点击后阶段结束提示音应恢复开启');

  await t.page.getByTestId('drawer-pomodoro-ambient-rain').click();
  t.assert(
    (await t.page.getByTestId('drawer-pomodoro-ambient-rain').getAttribute('aria-pressed')) === 'true',
    '选择细雨后分段控件应高亮细雨',
  );

  const drawerVolume = t.page.getByTestId('drawer-pomodoro-volume');
  await drawerVolume.fill('75');
  t.assert((await drawerVolume.inputValue()) === '75', '调整音量滑块后值应为 75');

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
  await t.page.locator('[data-testid="settings-trigger"]').click();
  await t.page.getByTestId('settings-drawer').waitFor({ state: 'visible' });
  t.assert((await t.page.getByTestId('productivity-drawer').count()) === 0, '打开设置时应关闭效率面板');

  await t.page.getByTestId('settings-tab-widgets').click();
  await t.page.getByTestId('settings-section-pomodoro').waitFor({ state: 'visible' });
  t.assert(
    await t.page.getByTestId('pomodoro-sound-enabled').isChecked(),
    '设置页阶段结束提示音应与效率面板保持同步',
  );
  t.assert(
    (await t.page.getByTestId('pomodoro-ambient-rain').getAttribute('aria-pressed')) === 'true',
    '设置页专注白噪音应与效率面板同步为细雨',
  );
  t.assert(
    (await t.page.getByTestId('pomodoro-audio-volume').inputValue()) === '75',
    '设置页音量滑块应与效率面板同步为 75',
  );
  await t.page.getByTestId('settings-pomodoro-chime-preview').click();
  await t.page.getByTestId('pomodoro-sound-enabled').click();
  t.assert(
    !(await t.page.getByTestId('pomodoro-sound-enabled').isChecked()),
    '设置页关闭提示音后开关应变为关闭',
  );
  await t.page.getByTestId('pomodoro-ambient-warm').click();
  await t.page.getByTestId('pomodoro-audio-volume').fill('65');
  await t.shot('05-settings-widgets-pomodoro');

  // Reload and verify data persisted in chrome.storage.local
  await t.reload();
  await t.page.getByTestId('pomodoro-toolbar-pill').waitFor({ state: 'visible' });
  await t.page.getByTestId('productivity-trigger').click();
  await t.page.getByTestId('productivity-drawer').waitFor({ state: 'visible' });

  // Verify Todo tab persistence (daily focus + remaining todos & completion states)
  await t.page.getByTestId('productivity-tab-todo').click();
  await t.page.getByTestId('productivity-panel-todo').waitFor({ state: 'visible' });
  const focusValue = await t.page.getByTestId('daily-focus-input').inputValue();
  t.assert(focusValue === '发布效率面板功能', `重载后今日专注应保留，实测 ${focusValue}`);

  const reloadedTodos = t.page.getByTestId('todo-item');
  t.assert((await reloadedTodos.count()) === 2, `重载后应保留 2 条待办，实测 ${await reloadedTodos.count()}`);
  t.assert(
    (await reloadedTodos.nth(0).textContent())?.includes('走查设置页间距'),
    '重载后第 1 条待办文本应保留',
  );
  t.assert(
    (await reloadedTodos.nth(0).locator('[data-testid^="todo-toggle-"]').getAttribute('aria-pressed')) ===
      'false',
    '重载后第 1 条待办应保持未完成状态',
  );
  t.assert(
    (await reloadedTodos.nth(1).textContent())?.includes('确认本地存储持久化'),
    '重载后第 2 条待办文本应保留',
  );
  t.assert(
    (await reloadedTodos.nth(1).locator('[data-testid^="todo-toggle-"]').getAttribute('aria-pressed')) ===
      'true',
    '重载后第 2 条待办应保持已完成状态',
  );

  // Verify Notes tab persistence (verbatim plain text including any - [ ] lines)
  await t.page.getByTestId('productivity-tab-notes').click();
  await t.page.getByTestId('productivity-panel-notes').waitFor({ state: 'visible' });
  const reloadedNotes = await t.page.getByTestId('notes-textarea').inputValue();
  t.assert(
    reloadedNotes === noteSample,
    `重载后便签内容应原样保留，实测 ${JSON.stringify(reloadedNotes)}`,
  );
  t.assert(
    (await t.page.getByTestId('notes-checklist-section').count()) === 0,
    '重载后便签页仍不应渲染清单快捷勾选卡片',
  );

  // Verify Pomodoro tab persistence (focus label + completed count + audio preferences)
  await t.page.getByTestId('productivity-tab-pomodoro').click();
  await t.page.getByTestId('productivity-panel-pomodoro').waitFor({ state: 'visible' });
  const reloadedLabel = await t.page.getByTestId('pomodoro-label-input').inputValue();
  t.assert(reloadedLabel === '深度编码', `重载后专注事项标签应保留，实测 ${reloadedLabel}`);
  const reloadedCompleted = (await t.page.getByTestId('pomodoro-completed-count').textContent())?.trim();
  t.assert(reloadedCompleted === '1 次', `重载后今日已完成专注次数应保留，实测 ${reloadedCompleted}`);
  const reloadedHistory = (await t.page.getByTestId('pomodoro-history-summary').textContent())?.trim();
  t.assert(
    reloadedHistory === '1 次 · 25 分钟',
    `重载后近 7 天专注统计应保留为 1 次 · 25 分钟，实测 ${reloadedHistory}`,
  );
  t.assert(
    !(await t.page.getByTestId('drawer-pomodoro-sound-enabled').isChecked()),
    '重载后阶段结束提示音关闭状态应保留',
  );
  t.assert(
    (await t.page.getByTestId('drawer-pomodoro-ambient-warm').getAttribute('aria-pressed')) === 'true',
    '重载后专注白噪音暖风选择应保留',
  );
  t.assert(
    (await t.page.getByTestId('drawer-pomodoro-volume').inputValue()) === '65',
    '重载后音量设置 65 应保留',
  );

  t.assert(t.pageErrors.length === 0, `页面报错: ${t.pageErrors.map(String).join('; ')}`);
}
