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

const formatLocalOffsetDate = (offsetDays) => {
  const date = new Date();
  date.setDate(date.getDate() + offsetDays);
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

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

export default async function countdownWidget(t) {
  // 1. Seed a clean offline layout without countdown widget
  await t.clearAll();
  await t.page.setViewportSize({ width: 1440, height: 900 });
  await t.seedStorage({
    [LAYOUT_KEY]: JSON.stringify({ state: makeBaseState(), version: 5 }),
  });

  // Attach request listener after clearAll/seedStorage so initial bootstrap
  // default-Bing discovery requests before offline seeding are not recorded.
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
    (await t.page.locator('[data-widget-type="countdown"]').count()) === 0,
    '默认布局不应包含倒数日组件',
  );

  // 2. Add 倒数日 from AddWidgetMenu in edit mode
  await t.page.locator('button[title="编辑布局"]').click();
  await t.page.getByRole('button', { name: '添加', exact: true }).click();
  const addMenu = t.page.getByTestId('add-widget-menu');
  await addMenu.waitFor({ state: 'visible' });
  await addMenu.getByRole('button', { name: '倒数日' }).click();

  const countdownBox = t.page.locator('[data-widget-type="countdown"]').first();
  await countdownBox.waitFor({ state: 'visible' });
  await t.page.getByTestId('countdown-empty').waitFor({ state: 'visible' });

  // Exit edit mode and click empty card to open CountdownEditorModal
  await t.page.locator('button[title="完成"]').click();
  await t.page.waitForTimeout(200);
  await t.page.getByTestId('countdown-empty').click();

  const editorModal = t.page.getByTestId('countdown-editor-modal');
  await editorModal.waitFor({ state: 'visible' });

  // 3. Create a countdown event (10 days in the future, yearly repeat, emoji, accent)
  const futureDate = formatLocalOffsetDate(10);
  await editorModal.getByTestId('countdown-title-input').fill('期末考试');
  await editorModal.getByTestId('countdown-date-input').fill(futureDate);
  await editorModal.getByTestId('countdown-repeat-toggle').check();
  await editorModal.getByTestId('countdown-emoji-🎓').click();
  await editorModal.getByTestId('countdown-accent-indigo').click();
  await t.shot('01-countdown-editor-modal');
  await editorModal.getByTestId('countdown-save-btn').click();
  await editorModal.waitFor({ state: 'hidden' });

  await t.page.getByTestId('countdown-card').waitFor({ state: 'visible' });
  await assertNoOverflow(t, 'countdown-card');
  const cardTitle = (await t.page.getByTestId('countdown-card-title').innerText()).trim();
  const cardValue = (await t.page.getByTestId('countdown-card-value').innerText()).trim();
  t.assert(cardTitle === '期末考试', `2×2 卡片标题应为「期末考试」，实际 ${cardTitle}`);
  t.assert(cardValue === '10', `2×2 卡片剩余天数应为 10，实际 ${cardValue}`);
  await t.shot('02-countdown-card-2x2');

  // 4. Right-click widget -> 编辑日程 -> add an anniversary event (100 days ago)
  await countdownBox.click({ button: 'right' });
  const itemMenu = t.page.getByTestId('context-menu');
  await itemMenu.waitFor({ state: 'visible' });
  await itemMenu.getByRole('menuitem', { name: '编辑日程' }).click();
  await editorModal.waitFor({ state: 'visible' });

  await editorModal.getByTestId('countdown-new-event-btn').click();
  const pastAnniversaryDate = formatLocalOffsetDate(-100);
  await editorModal.getByTestId('countdown-title-input').fill('结婚纪念日');
  await editorModal.getByTestId('countdown-date-input').fill(pastAnniversaryDate);
  await editorModal.getByTestId('countdown-mode-anniversary').click();
  await editorModal.getByTestId('countdown-emoji-💍').click();
  await editorModal.getByTestId('countdown-accent-rose').click();
  await editorModal.getByTestId('countdown-save-btn').click();
  await editorModal.waitFor({ state: 'hidden' });

  // 5. Switch from 单日卡片 (2×2) to 日程列表 (4×2) via context menu 更改外观
  await countdownBox.click({ button: 'right' });
  await itemMenu.waitFor({ state: 'visible' });
  await itemMenu.getByRole('menuitem', { name: '更改外观' }).hover();
  const appearanceSubmenu = t.page.getByTestId('context-submenu-appearance');
  await appearanceSubmenu.waitFor({ state: 'visible' });
  const submenuText = await appearanceSubmenu.innerText();
  t.assert(
    submenuText.includes('单日卡片 (2×2)') && submenuText.includes('日程列表 (4×2)'),
    `外观菜单应包含单日卡片和日程列表，实际: ${JSON.stringify(submenuText)}`,
  );
  await appearanceSubmenu.getByRole('menuitem', { name: '日程列表 (4×2)' }).click();

  await t.page.getByTestId('countdown-list').waitFor({ state: 'visible' });
  await assertNoOverflow(t, 'countdown-list');

  const listItems = t.page.getByTestId('countdown-list-item');
  t.assert((await listItems.count()) === 2, '4×2 列表应显示 2 条日程');
  const firstLabel = (await listItems.nth(0).getByTestId('countdown-item-label').innerText()).trim();
  const secondLabel = (await listItems.nth(1).getByTestId('countdown-item-label').innerText()).trim();
  t.assert(firstLabel === '还有 10 天', `第一条日程应为「还有 10 天」，实际 ${firstLabel}`);
  t.assert(secondLabel === '已满 100 天', `第二条日程应为「已满 100 天」，实际 ${secondLabel}`);
  t.assert(
    (await t.page.getByTestId('countdown-progress-bar').count()) >= 1,
    '4×2 列表应显示进度条',
  );
  await t.shot('03-countdown-list-4x2');

  // 6. Verify persistence across reload
  await waitForStorage(
    t,
    (state) =>
      state.pages
        .flat()
        .some(
          (item) =>
            item.type === 'countdown' &&
            item.data?.variant === 'list' &&
            Array.isArray(item.data?.countdownEvents) &&
            item.data.countdownEvents.length === 2,
        ),
    '倒数日 4×2 列表与日程持久化',
  );

  await t.reload();
  await t.page.getByTestId('countdown-list').waitFor({ state: 'visible' });
  t.assert((await t.page.getByTestId('countdown-list-item').count()) === 2, '刷新后应保留 2 条日程');

  // 7. Delete widget and verify undo toast restores it with all events
  await countdownBox.click({ button: 'right' });
  await itemMenu.waitFor({ state: 'visible' });
  await itemMenu.getByRole('menuitem', { name: '删除' }).click();

  await t.page
    .getByTestId('toaster')
    .getByText('已删除「倒数日」', { exact: false })
    .waitFor({ state: 'visible' });
  t.assert((await t.page.locator('[data-widget-type="countdown"]').count()) === 0, '删除后应移除倒数日组件');

  await t.page.getByTestId('toaster').getByRole('button', { name: '撤销' }).click();
  await t.page.getByTestId('countdown-list').waitFor({ state: 'visible' });
  t.assert((await t.page.getByTestId('countdown-list-item').count()) === 2, '撤销后应恢复所有日程');

  // 8. Also verify adding 倒数日 via desktop ContextMenu (添加组件)
  await t.page.mouse.click(40, 460, { button: 'right' });
  const desktopMenu = t.page.getByTestId('context-menu');
  await desktopMenu.waitFor({ state: 'visible' });
  await desktopMenu.getByRole('menuitem', { name: '添加组件' }).hover();
  const addSubmenu = t.page.getByTestId('context-submenu-add-widget');
  await addSubmenu.waitFor({ state: 'visible' });
  await addSubmenu.getByRole('menuitem', { name: '倒数日' }).click();
  t.assert(
    (await t.page.locator('[data-widget-type="countdown"]').count()) === 2,
    '桌面右键菜单应能添加第二个倒数日组件',
  );

  t.assert(
    externalRequests.length === 0,
    `倒数日组件应 100% 离线运行，但检测到外部请求: ${externalRequests.join(', ')}`,
  );

  t.log('countdown-widget E2E OK (0 external requests)');
}
