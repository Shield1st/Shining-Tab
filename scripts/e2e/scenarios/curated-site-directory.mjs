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

  const dialog = t.page.getByRole('dialog');
  await dialog.waitFor({ state: 'visible' });
  await dialog.getByRole('tab', { name: '自定义网址' }).waitFor({ state: 'visible' });
  await dialog.getByRole('tab', { name: '常用网站' }).click();

  // 2) Verify existing sites across page 2 (GitHub) and folder (Figma) show 已添加 and are disabled.
  const githubBtn = dialog.locator('[data-curated-site-id="github"] button');
  const figmaBtn = dialog.locator('[data-curated-site-id="figma"] button');
  t.assert((await githubBtn.textContent())?.includes('已添加'), '第 2 页已有的 GitHub 应显示已添加');
  t.assert(await githubBtn.isDisabled(), '已添加的 GitHub 按钮应禁用');
  t.assert((await figmaBtn.textContent())?.includes('已添加'), '文件夹内已有的 Figma 应显示已添加');
  t.assert(await figmaBtn.isDisabled(), '已添加的 Figma 按钮应禁用');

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

  // 5) Verify persisted state and rendered grid icons with zero CSP errors.
  await waitForStored(
    t,
    (state) => {
      const urls = state.pages[0].filter((item) => item.type === 'shortcut').map((item) => item.data?.url);
      return (
        urls.includes('https://chatgpt.com') &&
        urls.includes('https://claude.ai') &&
        urls.includes('https://excalidraw.com')
      );
    },
    'curated shortcuts persisted on page 1',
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

  // 6) Verify edit mode hides the 常用网站 tab.
  const chatgptTile = t.page.locator('[data-widget-type="shortcut"]').filter({ hasText: 'ChatGPT' });
  await chatgptTile.click({ button: 'right' });
  await t.page.getByTestId('context-menu').getByRole('menuitem', { name: '编辑' }).click();
  await dialog.waitFor({ state: 'visible' });
  t.assert(
    (await dialog.getByRole('tab', { name: '常用网站' }).count()) === 0,
    '编辑模式下应隐藏常用网站标签页',
  );
  await dialog.getByRole('button', { name: '关闭' }).click();

  const cspErrors = t.consoleErrors.filter((message) =>
    /Content Security Policy|Refused to load|violates the following/im.test(message),
  );
  t.assert(cspErrors.length === 0, `控制台不应有 CSP 错误：${JSON.stringify(cspErrors)}`);
  t.assert(t.pageErrors.length === 0, `页面不应有未捕获错误：${JSON.stringify(t.pageErrors)}`);
}
