// 离线 E2E：完整图标编辑器（文字徽标、自定义配色、Emoji、目标位置选择）与右键跨页/跨文件夹移动及刷新持久化。
const LAYOUT_KEY = 'shining-layout-storage';

const makeState = (pages) => ({
  pages,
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
    colorId: 'aurora',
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

const readStored = (t) =>
  t.evalExt(async (key) => {
    const raw = (await chrome.storage.local.get(key))[key];
    return raw ? JSON.parse(raw).state : null;
  }, LAYOUT_KEY);

async function waitForStored(t, predicate, label, timeoutMs = 6000) {
  const deadline = Date.now() + timeoutMs;
  let lastState = null;
  while (Date.now() < deadline) {
    lastState = await readStored(t);
    if (lastState && predicate(lastState)) return lastState;
    await t.page.waitForTimeout(100);
  }
  throw new Error(`等待持久化状态超时 (${label}): ${JSON.stringify(lastState?.pages)}`);
}

export default async function iconEditorAndMoves(t) {
  // Mock any external favicon/metadata requests so scenario stays 100% offline.
  await t.route('**/*', async (route, request) => {
    const url = request.url();
    if (url.startsWith('chrome-extension://') || url.startsWith('data:') || url.startsWith('blob:')) {
      return route.continue();
    }
    return route.abort('internetdisconnected');
  });

  const initialPages = [
    [
      { i: 'clock', x: 2, y: 0, w: 2, h: 2, type: 'clock', pinned: true },
      { i: 'search', x: 5, y: 0, w: 8, h: 1, type: 'search', pinned: true, data: { variant: 'default' } },
      {
        i: 'sc-read',
        x: 3,
        y: 3,
        w: 1,
        h: 1,
        type: 'shortcut',
        data: { title: '阅读清单', url: 'https://read.example.com', iconMode: 'letter' },
      },
      {
        i: 'folder-old',
        x: 5,
        y: 3,
        w: 1,
        h: 1,
        type: 'folder',
        data: {
          title: '旧项目',
          items: [
            { id: 'f-a', title: '监控面板', url: 'https://monitor.example.com', iconMode: 'letter' },
            { id: 'f-b', title: '日志中心', url: 'https://logs.example.com', iconMode: 'letter' },
          ],
        },
      },
    ],
    [
      {
        i: 'folder-work',
        x: 3,
        y: 3,
        w: 1,
        h: 1,
        type: 'folder',
        data: {
          title: '研发工具',
          items: [
            { id: 'w1', title: 'Git', url: 'https://git.example.com', iconMode: 'letter' },
            { id: 'w2', title: 'Jira', url: 'https://jira.example.com', iconMode: 'letter' },
          ],
        },
      },
    ],
  ];

  await t.clearAll();
  await t.seedStorage({
    [LAYOUT_KEY]: JSON.stringify({ state: makeState(initialPages), version: 5 }),
  });
  await t.reload();
  await t.page.waitForSelector('.layout', { state: 'visible' });

  // 1) Create a shortcut with a custom text badge directly into a folder on page 2.
  await t.page.mouse.click(200, 620, { button: 'right' });
  await t.page.getByTestId('context-menu').getByText('添加网页快捷方式', { exact: true }).click();
  const dialog = t.page.getByRole('dialog');
  await dialog.waitFor({ state: 'visible' });
  await dialog.getByPlaceholder('例如: bilibili.com').fill('ci.internal.example');
  await dialog.getByPlaceholder('网站标题').fill('持续集成');
  await dialog.getByLabel('添加到').selectOption('folder:folder-work');
  await dialog.getByRole('tab', { name: '文字徽标' }).click();
  await dialog.getByPlaceholder('1-4 字，如 CI').fill('CI');
  await dialog.getByRole('radio', { name: '翠绿' }).click();

  // Verify live preview shows text badge inside modal.
  const previewBadge = dialog.locator('[data-icon-mode="text"]');
  await previewBadge.waitFor({ state: 'visible' });
  t.assert((await previewBadge.textContent()) === 'CI', '预览徽标应显示 CI');
  await t.shot('01-modal-text-badge');

  await dialog.getByRole('button', { name: '确认添加' }).click();
  await dialog.waitFor({ state: 'hidden' });

  await waitForStored(
    t,
    (state) =>
      state.pages[1]
        ?.find((item) => item.i === 'folder-work')
        ?.data?.items?.some(
          (item) => item.iconMode === 'text' && item.iconText === 'CI' && item.iconBgColor === 'emerald',
        ),
    'text badge added to page 2 folder',
  );

  // 2) Edit existing grid shortcut to switch to Emoji mode with background tint.
  const readTile = t.page.locator('[data-widget-type="shortcut"]').filter({ hasText: '阅读清单' });
  await readTile.click({ button: 'right' });
  await t.page.getByTestId('context-menu').getByRole('menuitem', { name: '编辑' }).click();
  await dialog.waitFor({ state: 'visible' });
  await dialog.getByRole('tab', { name: 'Emoji' }).click();
  await dialog.getByRole('button', { name: '选择 Emoji 📚' }).click();
  await dialog.getByRole('radio', { name: '琥珀' }).click();
  await t.shot('02-modal-emoji');
  await dialog.getByRole('button', { name: '保存修改' }).click();
  await dialog.waitFor({ state: 'hidden' });

  const emojiIcon = readTile.locator('[data-icon-mode="emoji"]');
  await emojiIcon.waitFor({ state: 'visible' });
  t.assert((await emojiIcon.textContent()) === '📚', '网格快捷方式应立即渲染 📚 Emoji');

  // 3) Right-click grid shortcut -> 移动到… -> 第 2 页.
  await readTile.click({ button: 'right' });
  await t.page.getByTestId('context-menu').getByRole('menuitem', { name: '移动到…' }).click();
  const moveSubmenu = t.page.getByTestId('context-submenu-move');
  await moveSubmenu.waitFor({ state: 'visible' });
  await t.shot('03-context-menu-move');
  await moveSubmenu.getByRole('menuitem', { name: '第 2 页', exact: true }).click();

  await waitForStored(
    t,
    (state) =>
      !state.pages[0].some((item) => item.i === 'sc-read') &&
      state.pages[1].some(
        (item) =>
          item.i === 'sc-read' &&
          item.data?.iconMode === 'emoji' &&
          item.data?.iconEmoji === '📚' &&
          item.data?.iconBgColor === 'amber',
      ),
    'shortcut moved to page 2',
  );

  // 4) Open 2-item folder on page 1, move one item into page 2 folder -> source folder dissolves.
  await t.page.locator('[data-folder-origin-id="folder-old"]').click();
  const folderPanel = t.page.locator('[data-folder-panel]');
  await folderPanel.waitFor({ state: 'visible' });
  await folderPanel.locator('[data-folder-shortcut-id="f-a"]').click({ button: 'right' });
  await t.page.getByTestId('context-menu').getByRole('menuitem', { name: '移动到…' }).click();
  await t.page.getByTestId('context-submenu-move').getByRole('menuitem', { name: /研发工具/ }).click();
  await folderPanel.waitFor({ state: 'hidden' });

  await waitForStored(
    t,
    (state) =>
      !state.pages[0].some((item) => item.i === 'folder-old') &&
      state.pages[0].some((item) => item.i === 'f-b') &&
      state.pages[1]
        .find((item) => item.i === 'folder-work')
        ?.data?.items?.some((item) => item.id === 'f-a'),
    'folder item moved to page 2 folder and source dissolved',
  );

  // 5) Reload and verify persistence on page 2 (both folder preview and open folder panel).
  await t.reload();
  await t.page.waitForSelector('.layout', { state: 'visible' });
  await t.page.locator('.fixed.bottom-8 button').nth(1).click();
  await t.page.waitForTimeout(300);

  const page2Emoji = t.page.locator('[data-widget-type="shortcut"] [data-icon-mode="emoji"]');
  await page2Emoji.waitFor({ state: 'visible' });
  t.assert((await page2Emoji.textContent()) === '📚', '刷新后第 2 页应保留 📚 Emoji');

  const workFolderOrigin = t.page.locator('[data-folder-origin-id="folder-work"]');
  await workFolderOrigin.waitFor({ state: 'visible' });
  t.assert(
    (await workFolderOrigin.locator('[data-icon-mode="text"]').textContent()) === 'CI',
    '文件夹预览中应渲染 CI 文字徽标',
  );

  await workFolderOrigin.click();
  await folderPanel.waitFor({ state: 'visible' });
  t.assert(
    (await folderPanel.locator('[data-icon-mode="text"]').textContent()) === 'CI',
    '打开文件夹面板后应渲染 CI 文字徽标',
  );
  t.assert(
    (await folderPanel.locator('[data-folder-shortcut-id="f-a"]').count()) === 1,
    '跨文件夹移动过来的监控面板应在研发工具文件夹内',
  );
  await t.shot('04-page2-folder-panel');
}
