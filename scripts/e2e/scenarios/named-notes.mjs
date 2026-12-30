const LAYOUT_KEY = 'shining-layout-storage';

const makeLegacyState = () => ({
  pages: [
    [
      { i: 'clock', x: 2, y: 0, w: 2, h: 2, type: 'clock', pinned: true, data: { variant: 'default' } },
      { i: 'search', x: 5, y: 0, w: 8, h: 1, type: 'search', pinned: true, data: { variant: 'default' } },
      // Legacy note widget without data.noteId should automatically bind to primary note ('default')
      { i: 'legacy-note', x: 2, y: 2, w: 2, h: 2, type: 'note', data: { variant: 'default' } },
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
  productivity: {
    dailyFocus: '',
    dailyFocusCompleted: false,
    todos: [],
    habits: [],
    notes: '旧版便签保留测试',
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

export default async function namedNotes(t) {
  const externalRequests = [];
  t.page.on('request', (req) => {
    const url = req.url();
    if (!url.startsWith('chrome-extension://') && !url.startsWith('data:') && !url.startsWith('blob:')) {
      externalRequests.push(url);
    }
  });

  // 1. Seed legacy state with productivity.notes and a legacy note widget without noteId
  await t.clearAll();
  await t.page.setViewportSize({ width: 1440, height: 900 });
  await t.seedStorage({
    [LAYOUT_KEY]: JSON.stringify({ state: makeLegacyState(), version: 6 }),
  });
  await t.reload();
  await t.page.waitForSelector('.layout', { state: 'visible' });
  const initialErrorCount = t.consoleErrors.length;

  const legacyCard = t.page.locator('[data-note-id="default"]');
  await legacyCard.waitFor({ state: 'visible' });
  t.assert(
    (await legacyCard.getByTestId('note-widget-textarea').inputValue()) === '旧版便签保留测试',
    '旧版便签卡片应完整保留原有 productivity.notes 内容',
  );
  t.assert(
    (await legacyCard.getByTestId('note-widget-title').inputValue()) === '快速便签',
    '旧版主便签默认标题应为「快速便签」',
  );

  // 2. Add a second note card via AddWidgetMenu and a third note card via desktop ContextMenu
  await t.page.locator('button[title="编辑布局"]').click();
  await t.page.getByRole('button', { name: '添加', exact: true }).click();
  const addMenu = t.page.getByTestId('add-widget-menu');
  await addMenu.waitFor({ state: 'visible' });
  await addMenu.getByRole('button', { name: '便签' }).click();
  await t.page.locator('button[title="完成"]').click();
  await t.page.waitForTimeout(250);

  await t.page.mouse.click(40, 450, { button: 'right' });
  const contextMenu = t.page.locator('[role="menu"]').first();
  await contextMenu.waitFor({ state: 'visible' });
  await contextMenu.getByRole('menuitem', { name: '添加组件' }).hover();
  const addSubmenu = t.page.getByTestId('context-submenu-add-widget');
  await addSubmenu.waitFor({ state: 'visible' });
  await addSubmenu.getByRole('menuitem', { name: '便签' }).click();
  await t.page.waitForTimeout(250);

  const noteCards = t.page.locator('[data-note-id]');
  t.assert((await noteCards.count()) === 3, '页面上应有 3 张便签卡片');

  const noteIds = await noteCards.evaluateAll((els) => els.map((el) => el.getAttribute('data-note-id')));
  t.assert(
    new Set(noteIds).size === 3 && noteIds[0] === 'default',
    `三张便签卡片应绑定不同的 noteId，实际为: ${JSON.stringify(noteIds)}`,
  );

  const workNoteId = noteIds[1];
  const studyNoteId = noteIds[2];
  const workCard = t.page.locator(`[data-note-id="${workNoteId}"]`);
  const studyCard = t.page.locator(`[data-note-id="${studyNoteId}"]`);

  // 3. Edit title, tint, content, and checkboxes independently on workCard and studyCard
  await workCard.getByTestId('note-widget-title').fill('工作会议');
  await workCard.getByTestId('note-widget-tint-trigger').click();
  await workCard.getByTestId('note-widget-tint-amber').click();
  await workCard.getByTestId('note-widget-textarea').fill('- [ ] 准备议程\n- [ ] 发送纪要');
  await workCard.getByTestId('note-widget-checkbox-0').click();

  await studyCard.getByTestId('note-widget-title').fill('学习清单');
  await studyCard.getByTestId('note-widget-tint-trigger').click();
  await studyCard.getByTestId('note-widget-tint-mint').click();
  await studyCard.getByTestId('note-widget-textarea').fill('- [ ] 复习设计系统');

  t.assert(
    (await workCard.getAttribute('data-note-tint')) === 'amber',
    '工作会议卡片底色应为 amber',
  );
  t.assert(
    (await studyCard.getAttribute('data-note-tint')) === 'mint',
    '学习清单卡片底色应为 mint',
  );
  t.assert(
    (await legacyCard.getByTestId('note-widget-textarea').inputValue()) === '旧版便签保留测试',
    '编辑新卡片不应影响主便签内容',
  );
  t.assert(
    (await workCard.getByTestId('note-widget-summary').innerText()).includes('1/2'),
    '工作会议卡片清单应为 1/2',
  );
  t.assert(
    (await studyCard.getByTestId('note-widget-summary').innerText()).includes('0/1'),
    '学习清单卡片清单应仍为 0/1',
  );

  await t.shot('01-named-notes-multi-cards');

  // 4. Deep-link from workCard to ProductivityDrawer and verify live sync
  await workCard.getByTestId('note-widget-open-drawer').click();
  await t.page.getByTestId('productivity-drawer').waitFor({ state: 'visible' });
  await t.page.getByTestId('productivity-panel-notes').waitFor({ state: 'visible' });

  t.assert(
    (await t.page.getByTestId('notes-title-input').inputValue()) === '工作会议',
    '从卡片深链打开效率面板应自动选中「工作会议」',
  );
  t.assert(
    (await t.page.getByTestId('notes-textarea').inputValue()).includes('- [x] 准备议程'),
    '效率面板应同步显示工作会议的勾选状态',
  );

  // Edit inside drawer and verify live sync back to card
  await t.page.getByTestId('notes-textarea').fill('- [x] 准备议程\n- [ ] 发送纪要\n补充：同步排期');
  await t.page.getByTestId('notes-tint-sky').click();

  // Switch to study note inside drawer
  await t.page.getByTestId(`notes-item-${studyNoteId}`).click();
  t.assert(
    (await t.page.getByTestId('notes-title-input').inputValue()) === '学习清单',
    '在抽屉切换器点击应切换到「学习清单」',
  );
  await t.shot('02-named-notes-drawer-sync');

  await t.page.keyboard.press('Escape');
  await t.page.getByTestId('productivity-drawer').waitFor({ state: 'hidden' });

  t.assert(
    (await workCard.getAttribute('data-note-tint')) === 'sky',
    '抽屉修改底色后工作会议卡片应实时同步为 sky',
  );
  t.assert(
    (await workCard.getByTestId('note-widget-textarea').inputValue()).includes('补充：同步排期'),
    '抽屉修改正文后工作会议卡片应实时同步',
  );

  // 5. Wait for persistence and reload to confirm everything survives reload
  await waitForStorage(
    t,
    (state) => {
      const work = state.productivity?.noteItems?.find((n) => n.id === workNoteId);
      const study = state.productivity?.noteItems?.find((n) => n.id === studyNoteId);
      return (
        state.productivity?.notes === '旧版便签保留测试' &&
        work?.title === '工作会议' &&
        work?.tint === 'sky' &&
        work?.content?.includes('补充：同步排期') &&
        study?.title === '学习清单' &&
        study?.tint === 'mint'
      );
    },
    '多便签标题、底色与内容持久化',
  );

  await t.reload();
  await t.page.locator(`[data-note-id="${workNoteId}"]`).waitFor({ state: 'visible' });
  await t.page.locator(`[data-note-id="${studyNoteId}"]`).waitFor({ state: 'visible' });

  t.assert(
    (await t.page.locator(`[data-note-id="${workNoteId}"]`).getByTestId('note-widget-title').inputValue()) ===
      '工作会议',
    '刷新后工作会议标题应保持',
  );
  t.assert(
    (await t.page.locator(`[data-note-id="${workNoteId}"]`).getAttribute('data-note-tint')) === 'sky',
    '刷新后工作会议底色应保持为 sky',
  );
  t.assert(
    (await t.page.locator(`[data-note-id="${studyNoteId}"]`).getAttribute('data-note-tint')) === 'mint',
    '刷新后学习清单底色应保持为 mint',
  );

  t.assert(
    externalRequests.length === 0,
    `命名便签场景应 100% 离线运行，但检测到外部请求: ${externalRequests.join(', ')}`,
  );
  t.assert(
    t.consoleErrors.length === initialErrorCount,
    `命名便签场景不应产生新的控制台错误: ${JSON.stringify(t.consoleErrors.slice(initialErrorCount))}`,
  );

  t.log('named-notes E2E OK (0 external requests)');
}
