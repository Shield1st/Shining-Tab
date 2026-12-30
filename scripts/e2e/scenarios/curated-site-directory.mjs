// 离线 E2E：AddShortcutModal 常用网站分类目录、搜索筛选、跨页/文件夹去重、连续一键添加与零 CSP 报错。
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

export default async function curatedSiteDirectory(t) {
  const ICON = 'scripts/e2e/fixtures/test-wallpaper.png';
  await t.route('**/faviconV2*', () => ({ path: ICON, contentType: 'image/png' }));
  await t.route('**/favicon.ico', () => ({ path: ICON, contentType: 'image/png' }));

  const initialPages = [
    [
      { i: 'clock', x: 2, y: 0, w: 2, h: 2, type: 'clock', pinned: true },
      { i: 'search', x: 5, y: 0, w: 8, h: 1, type: 'search', pinned: true, data: { variant: 'default' } },
      {
        i: 'folder-design',
        x: 2,
        y: 3,
        w: 1,
        h: 1,
        type: 'folder',
        data: {
          title: '设计',
          items: [
            { id: 'f-figma', title: 'Figma', url: 'https://www.figma.com/', iconMode: 'auto' },
            { id: 'f-other', title: 'Other', url: 'https://other.example.com', iconMode: 'letter' },
          ],
        },
      },
    ],
    [
      {
        i: 'sc-github',
        x: 2,
        y: 3,
        w: 1,
        h: 1,
        type: 'shortcut',
        data: { title: 'GitHub', url: 'https://github.com/', iconMode: 'auto' },
      },
    ],
  ];

  await t.clearAll();
  await t.seedStorage({
    [LAYOUT_KEY]: JSON.stringify({ state: makeState(initialPages), version: 5 }),
  });
  await t.reload();
  await t.page.waitForSelector('.layout', { state: 'visible' });

  // 1) Open AddShortcutModal via desktop context menu and switch to 常用网站 tab.
  await t.page.mouse.click(220, 620, { button: 'right' });
  await t.page.getByTestId('context-menu').getByText('添加网页快捷方式', { exact: true }).click();

  const dialog = t.page.getByRole('dialog', { name: '添加网页快捷方式' });
  await dialog.waitFor({ state: 'visible' });
  await dialog.getByRole('tab', { name: '自定义网址' }).waitFor({ state: 'visible' });
  const destinationSelect = dialog.getByLabel('保存到');
  t.assert((await destinationSelect.inputValue()) === 'page:0', '桌面打开弹窗默认目标应为第 1 页');

  await dialog.getByRole('tab', { name: '常用网站' }).click();
  t.assert(await destinationSelect.isVisible(), '常用网站标签页应显示共享的保存到选择器');
  t.assert(
    await dialog.getByText('点击“添加”可连续加入当前页', { exact: true }).isVisible(),
    '默认当前页应显示对应底部提示',
  );

  // 2) Verify destination-scoped 已添加 states when switching between page 1, page 2, and folder-design.
  const githubBtn = dialog.locator('[data-curated-site-id="github"] button');
  const figmaBtn = dialog.locator('[data-curated-site-id="figma"] button');
  t.assert(!(await githubBtn.isDisabled()), '目标为第 1 页时，第 2 页的 GitHub 应可添加');
  t.assert(!(await figmaBtn.isDisabled()), '目标为第 1 页时，文件夹内的 Figma 应可添加');

  await destinationSelect.selectOption('page:1');
  t.assert(
    await dialog.getByText('点击“添加”可连续加入第 2 页', { exact: true }).isVisible(),
    '切换到第 2 页后底部提示应同步更新',
  );
  t.assert((await githubBtn.textContent())?.includes('已添加'), '目标为第 2 页时，第 2 页已有的 GitHub 应显示已添加');
  t.assert(await githubBtn.isDisabled(), '第 2 页已添加的 GitHub 按钮应禁用');
  t.assert(!(await figmaBtn.isDisabled()), '目标为第 2 页时，第 1 页文件夹内的 Figma 应可添加');

  // Retarget and add DeepSeek directly to page 2 from the 常用网站 tab.
  const deepseekBtn = dialog.locator('[data-curated-site-id="deepseek"] button');
  await deepseekBtn.click();
  t.assert((await deepseekBtn.textContent())?.includes('已添加') && (await deepseekBtn.isDisabled()), 'DeepSeek 添加到第 2 页后应变为已添加');

  await destinationSelect.selectOption('folder:folder-design');
  t.assert(
    await dialog.getByText('点击“添加”可连续加入「设计」', { exact: true }).isVisible(),
    '切换到文件夹后底部提示应显示文件夹名称',
  );
  t.assert((await figmaBtn.textContent())?.includes('已添加'), '目标为设计文件夹时，文件夹内已有的 Figma 应显示已添加');
  t.assert(await figmaBtn.isDisabled(), '文件夹内已添加的 Figma 按钮应禁用');
  t.assert(!(await githubBtn.isDisabled()), '目标为设计文件夹时，第 2 页的 GitHub 应可添加');

  // Switch back to current page (page 1) before capturing directory screenshot and adding to page 1.
  await destinationSelect.selectOption('page:0');
  t.assert(
    await dialog.getByText('点击“添加”可连续加入当前页', { exact: true }).isVisible(),
    '切回第 1 页后底部提示应恢复为当前页',
  );

  // Wait for directory icons to load via mocked faviconV2 route before screenshot.
  await t.page.waitForFunction(
    () => {
      const imgs = [...document.querySelectorAll('[role="dialog"] [data-curated-site-id] img')];
      return imgs.length > 0 && imgs.every((img) => img.complete && img.naturalWidth > 0);
    },
    undefined,
    { timeout: 15_000 },
  );
  await t.shot('01-directory-all');

  // 3) Filter by AI category and one-click add ChatGPT & Claude in sequence without closing modal.
  await dialog.getByRole('button', { name: 'AI', exact: true }).click();
  t.assert(
    (await dialog.locator('[data-curated-site-id="github"]').count()) === 0,
    '切换到 AI 分类后不应显示开发分类网站',
  );

  const chatgptBtn = dialog.locator('[data-curated-site-id="chatgpt"] button');
  const claudeBtn = dialog.locator('[data-curated-site-id="claude"] button');
  await chatgptBtn.click();
  await claudeBtn.click();

  t.assert(await dialog.isVisible(), '一键添加后弹窗应保持打开以支持连续添加');
  t.assert((await chatgptBtn.textContent())?.includes('已添加') && (await chatgptBtn.isDisabled()), 'ChatGPT 应变为已添加');
  t.assert((await claudeBtn.textContent())?.includes('已添加') && (await claudeBtn.isDisabled()), 'Claude 应变为已添加');
  await t.shot('02-directory-ai-added');

  // 4) Switch to 全部 and search by Chinese keyword, then add Excalidraw.
  await dialog.getByRole('button', { name: '全部', exact: true }).click();
  await dialog.getByPlaceholder('搜索常用网站').fill('白板');
  const excalidrawCard = dialog.locator('[data-curated-site-id="excalidraw"]');
  await excalidrawCard.waitFor({ state: 'visible' });
  await excalidrawCard.locator('button').click();
  t.assert(await excalidrawCard.locator('button').isDisabled(), 'Excalidraw 添加后应变为已添加');

  // Close modal via 完成 button.
  await dialog.getByRole('button', { name: '完成', exact: true }).click();
  await dialog.waitFor({ state: 'hidden' });

  // 5) Verify persisted state on page 1 and page 2, and rendered grid icons.
  await waitForStored(
    t,
    (state) => {
      const page0Urls = state.pages[0].filter((item) => item.type === 'shortcut').map((item) => item.data?.url);
      const page1Urls = state.pages[1].filter((item) => item.type === 'shortcut').map((item) => item.data?.url);
      return (
        page0Urls.includes('https://chatgpt.com') &&
        page0Urls.includes('https://claude.ai') &&
        page0Urls.includes('https://excalidraw.com') &&
        page1Urls.includes('https://chat.deepseek.com')
      );
    },
    'curated shortcuts persisted on page 1 and page 2',
  );

  await t.page.waitForFunction(
    () => {
      const imgs = [...document.querySelectorAll('[data-widget-type="shortcut"] img')];
      return imgs.length >= 3 && imgs.every((img) => img.complete && img.naturalWidth > 0);
    },
    undefined,
    { timeout: 15_000 },
  );
  await t.shot('03-grid-with-curated-sites');

  // 6) Open folder-design, click folder-add-shortcut, switch to 常用网站, and add curated sites into the folder.
  const gridShortcutsBeforeFolderAdd = await t.page.locator('[data-widget-type="shortcut"]').count();
  await t.page.locator('[data-widget-type="folder"]').filter({ hasText: '设计' }).click();
  const folderPanel = t.page.locator('[data-folder-panel]');
  await folderPanel.waitFor({ state: 'visible' });
  await folderPanel.getByTestId('folder-add-shortcut').click();

  await dialog.waitFor({ state: 'visible' });
  await t.page.waitForFunction(
    (expected) => document.querySelector('#shortcut-destination-select')?.value === expected,
    'folder:folder-design',
  );
  await dialog.getByRole('tab', { name: '常用网站' }).click();
  t.assert(
    (await destinationSelect.inputValue()) === 'folder:folder-design',
    '切换到常用网站后应保持选中该文件夹',
  );
  t.assert(
    await dialog.getByText('点击“添加”可连续加入「设计」', { exact: true }).isVisible(),
    '文件夹添加模式下底部提示应显示该文件夹名称',
  );
  t.assert(await dialog.locator('[data-curated-site-id="figma"] button').isDisabled(), '文件夹内已有 Figma 应显示已添加');

  const dribbbleBtn = dialog.locator('[data-curated-site-id="dribbble"] button');
  const behanceBtn = dialog.locator('[data-curated-site-id="behance"] button');
  await dribbbleBtn.click();
  await behanceBtn.click();
  t.assert(await dialog.isVisible(), '向文件夹连续添加常用网站后弹窗应保持打开');
  t.assert(await dribbbleBtn.isDisabled(), 'Dribbble 添加到文件夹后应变为已添加');
  t.assert(await behanceBtn.isDisabled(), 'Behance 添加到文件夹后应变为已添加');
  await t.shot('04-directory-folder-target');

  await dialog.getByRole('button', { name: '完成', exact: true }).click();
  await dialog.waitFor({ state: 'hidden' });

  await waitForStored(
    t,
    (state) => {
      const folder = state.pages[0].find((item) => item.i === 'folder-design');
      const folderUrls = (folder?.data?.items ?? []).map((item) => item.url);
      return (
        folderUrls.includes('https://dribbble.com') &&
        folderUrls.includes('https://behance.net')
      );
    },
    'curated shortcuts persisted inside folder-design',
  );

  const gridShortcutsAfterFolderAdd = await t.page.locator('[data-widget-type="shortcut"]').count();
  t.assert(
    gridShortcutsAfterFolderAdd === gridShortcutsBeforeFolderAdd,
    `向文件夹添加常用网站不应增加桌面背景快捷方式数量 (before=${gridShortcutsBeforeFolderAdd}, after=${gridShortcutsAfterFolderAdd})`,
  );
  t.assert(
    (await folderPanel.locator('[data-folder-shortcut-id]').count()) === 4,
    '文件夹面板应立即更新为 4 个快捷方式',
  );
  await t.shot('05-folder-updated-with-curated-sites');

  // Close folder panel by clicking outside or pressing Escape.
  await t.page.keyboard.press('Escape');
  await folderPanel.waitFor({ state: 'hidden' });

  // 7) Verify edit mode hides the 常用网站 tab while keeping 所在位置 visible.
  const chatgptTile = t.page.locator('[data-widget-type="shortcut"]').filter({ hasText: 'ChatGPT' });
  await chatgptTile.click({ button: 'right' });
  await t.page.getByTestId('context-menu').getByRole('menuitem', { name: '编辑' }).click();
  const editDialog = t.page.getByRole('dialog', { name: '编辑快捷方式' });
  await editDialog.waitFor({ state: 'visible' });
  t.assert(
    (await editDialog.getByRole('tab', { name: '常用网站' }).count()) === 0,
    '编辑模式下应隐藏常用网站标签页',
  );
  t.assert(await editDialog.getByLabel('所在位置').isVisible(), '编辑模式下应保留所在位置选择器');
  await editDialog.getByRole('button', { name: '关闭' }).click();

  const cspErrors = t.consoleErrors.filter((message) =>
    /Content Security Policy|Refused to load|violates the following/im.test(message),
  );
  t.assert(cspErrors.length === 0, `控制台不应有 CSP 错误：${JSON.stringify(cspErrors)}`);
  t.assert(t.pageErrors.length === 0, `页面不应有未捕获错误：${JSON.stringify(t.pageErrors)}`);
}
