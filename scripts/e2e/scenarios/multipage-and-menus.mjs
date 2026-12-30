// 离线 E2E：多页 CRUD 与滚轮翻页（PageIndicator / DeletePageDialog / GridWrapper）
// + 组件库菜单、快捷方式弹窗与右键菜单（AddWidgetMenu / AddShortcutModal / ContextMenu）。
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const LAYOUT_KEY = 'shining-layout-storage';
const FIXTURES_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../fixtures');
const ICON_FIXTURE = path.join(FIXTURES_DIR, 'test-wallpaper.png');
const VIEWPORT_MARGIN = 8;

const makeState = (pages, currentPage = 0) => ({
  pages,
  currentPage,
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
    search: { suggest: false },
  },
});

async function readStoredState(page) {
  return page.evaluate(async (key) => {
    const result = await chrome.storage.local.get(key);
    const raw = result[key];
    if (!raw) return null;
    return typeof raw === 'string' ? JSON.parse(raw) : raw;
  }, LAYOUT_KEY);
}

async function waitForStoredState(page, predicate, timeout = 8_000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    const parsed = await readStoredState(page);
    if (parsed?.state && predicate(parsed.state)) return parsed;
    await page.waitForTimeout(80);
  }
  const last = await readStoredState(page);
  throw new Error(`等待持久化状态超时，最后读取: ${JSON.stringify(last?.state?.pages?.length ?? null)}`);
}

async function assertWithinViewport(t, locator, label) {
  const box = await locator.boundingBox();
  const viewport = t.page.viewportSize();
  t.assert(box !== null, `${label} 应可见`);
  t.assert(
    box.x >= VIEWPORT_MARGIN - 0.5 &&
      box.y >= VIEWPORT_MARGIN - 0.5 &&
      box.x + box.width <= viewport.width - VIEWPORT_MARGIN + 0.5 &&
      box.y + box.height <= viewport.height - VIEWPORT_MARGIN + 0.5,
    `${label} 越界: box=${JSON.stringify(box)}, viewport=${JSON.stringify(viewport)}`,
  );
  return box;
}

export default async function multipageAndMenus(t) {
  await t.page.setViewportSize({ width: 1280, height: 800 });

  await t.ctx.addInitScript(() => {
    window.__openedUrls = [];
    window.open = (url) => {
      window.__openedUrls.push(String(url));
      return null;
    };
  });

  let faviconRequests = 0;
  await t.route('**/faviconV2*', () => {
    faviconRequests += 1;
    return { path: ICON_FIXTURE, contentType: 'image/png' };
  });
  await t.route('https://*.test/favicon.ico', () => {
    faviconRequests += 1;
    return { path: ICON_FIXTURE, contentType: 'image/png' };
  });
  await t.route('https://*.test/**', () => ({
    status: 200,
    contentType: 'text/html; charset=utf-8',
    body: '<!doctype html><html><head><title>Mock Test Page</title></head><body>ok</body></html>',
  }));

  const page0 = [
    { i: 'clock-main', x: 0, y: 0, w: 2, h: 2, type: 'clock', pinned: true, data: { variant: 'default' } },
    { i: 'search-main', x: 3, y: 0, w: 8, h: 1, type: 'search', pinned: true, data: { variant: 'default' } },
    {
      i: 'sc-p1',
      x: 0,
      y: 2,
      w: 1,
      h: 1,
      type: 'shortcut',
      data: { title: 'Page1Site', url: 'https://page1.test', iconMode: 'letter' },
    },
    {
      i: 'folder-main',
      x: 2,
      y: 2,
      w: 1,
      h: 1,
      type: 'folder',
      data: {
        title: '测试文件夹',
        items: [
          { id: 'sc-f1', title: 'FolderOne', url: 'https://f1.test', iconMode: 'letter' },
          { id: 'sc-f2', title: 'FolderTwo', url: 'https://f2.test', iconMode: 'letter' },
          { id: 'sc-f3', title: 'FolderThree', url: 'https://f3.test', iconMode: 'letter' },
        ],
      },
    },
  ];
  const page1 = [
    {
      i: 'sc-p2',
      x: 1,
      y: 2,
      w: 1,
      h: 1,
      type: 'shortcut',
      data: { title: 'Page2Site', url: 'https://page2.test', iconMode: 'letter' },
    },
  ];
  // Page 2 has no page-local items, so only pinned items from page 0 are visible (hasNonPinnedItems(2) === false).
  const page2PinnedOnly = [];

  await t.clearAll();
  await t.seedStorage({
    [LAYOUT_KEY]: JSON.stringify({
      state: makeState([page0, page1, page2PinnedOnly], 0),
      version: 5,
    }),
  });
  await t.reload();
  await t.page.locator('[data-widget-id="sc-p1"]').waitFor({ state: 'visible' });

  const pageIndicator = t.page.locator('.fixed.bottom-8');
  const pageDots = pageIndicator.locator('[data-workspace-tab]');
  const addPageBtn = pageIndicator.locator('button[title="添加新页面"]');
  const removePageBtn = pageIndicator.locator('button[title="删除当前页"]');
  const deleteDialog = t.page.getByRole('dialog', { name: '删除页面' });

  // =========================================================================
  // 1. Multi-page CRUD: MAX_PAGES cap, dot switching, instant vs dialog delete
  // =========================================================================
  await t.page.locator('button[title="编辑布局"]').click();
  await addPageBtn.waitFor({ state: 'visible' });

  // Add pages from 3 -> 4 -> 5 (MAX_PAGES) via starter template popover (空白页)
  await addPageBtn.click();
  await t.page.getByTestId('workspace-template-blank').click();
  await pageIndicator.getByText('4 / 4').waitFor({ state: 'visible' });
  t.assert(await addPageBtn.isEnabled(), '4 页时 添加新页面 应仍可用');

  await addPageBtn.click();
  await t.page.getByTestId('workspace-template-blank').click();
  await pageIndicator.getByText('5 / 5').waitFor({ state: 'visible' });
  t.assert(await addPageBtn.isDisabled(), '达到 5 页上限时 添加新页面 应禁用');
  t.assert((await pageDots.count()) === 5, `应渲染 5 个页码圆点，实际 ${await pageDots.count()}`);
  await t.shot('01-multipage-cap');

  // Dot switching updates currentPage and renders matching page items
  await pageDots.nth(0).click();
  await pageIndicator.getByText('1 / 5').waitFor({ state: 'visible' });
  await t.page.locator('[data-widget-id="sc-p1"]').waitFor({ state: 'visible' });
  t.assert((await t.page.locator('[data-widget-id="sc-p2"]').count()) === 0, '第 1 页不应渲染第 2 页非固定项');

  await pageDots.nth(1).click();
  await pageIndicator.getByText('2 / 5').waitFor({ state: 'visible' });
  await t.page.locator('[data-widget-id="sc-p2"]').waitFor({ state: 'visible' });
  t.assert((await t.page.locator('[data-widget-id="sc-p1"]').count()) === 0, '第 2 页不应渲染第 1 页非固定项');

  // Delete empty page (page 5, index 4) -> instant delete without DeletePageDialog
  await pageDots.nth(4).click();
  await pageIndicator.getByText('5 / 5').waitFor({ state: 'visible' });
  await removePageBtn.click();
  await pageIndicator.getByText('4 / 4').waitFor({ state: 'visible' });
  t.assert((await deleteDialog.count()) === 0, '删除空白页不应弹出 DeletePageDialog');
  t.assert(await addPageBtn.isEnabled(), '删除一页后 添加新页面 应恢复可用');

  // Delete pinned-only page (page 3, index 2) -> instant delete without DeletePageDialog
  await pageDots.nth(2).click();
  await pageIndicator.getByText('3 / 4').waitFor({ state: 'visible' });
  await removePageBtn.click();
  await pageIndicator.getByText('3 / 3').waitFor({ state: 'visible' });
  t.assert((await deleteDialog.count()) === 0, '删除仅含固定项的页面不应弹出 DeletePageDialog');

  // Switch to page 2 (index 1 with sc-p2) and delete -> opens DeletePageDialog
  await pageDots.nth(1).click();
  await pageIndicator.getByText('2 / 3').waitFor({ state: 'visible' });
  await t.page.locator('[data-widget-id="sc-p2"]').waitFor({ state: 'visible' });
  await removePageBtn.click();
  await deleteDialog.waitFor({ state: 'visible' });
  await t.shot('02-delete-page-dialog');

  // Cancel preserves page and item
  await deleteDialog.getByRole('button', { name: '取消' }).click();
  await deleteDialog.waitFor({ state: 'hidden' });
  await pageIndicator.getByText('2 / 3').waitFor({ state: 'visible' });
  await t.page.locator('[data-widget-id="sc-p2"]').waitFor({ state: 'visible' });

  // Confirm deletes page and removes sc-p2 from storage
  await removePageBtn.click();
  await deleteDialog.waitFor({ state: 'visible' });
  await deleteDialog.getByRole('button', { name: '删除' }).click();
  await deleteDialog.waitFor({ state: 'hidden' });
  await pageIndicator.getByText('2 / 2').waitFor({ state: 'visible' });
  t.assert((await t.page.locator('[data-widget-id="sc-p2"]').count()) === 0, '确认删除后 sc-p2 应被移除');
  await waitForStoredState(
    t.page,
    (state) => state.pages.length === 2 && !state.pages.flat().some((item) => item.i === 'sc-p2'),
  );

  // =========================================================================
  // 2. Wheel switching: threshold, cooldown, edit-mode lock
  // =========================================================================
  // Add a 3rd page so we can verify multi-step wheel switching and cooldown
  await addPageBtn.click();
  await t.page.getByTestId('workspace-template-blank').click();
  await pageIndicator.getByText('3 / 3').waitFor({ state: 'visible' });
  await pageDots.nth(0).click();
  await pageIndicator.getByText('1 / 3').waitFor({ state: 'visible' });

  // In edit mode, wheel events must NOT switch pages
  await t.page.evaluate(() => {
    window.dispatchEvent(new WheelEvent('wheel', { deltaY: 120, bubbles: true }));
  });
  await t.page.waitForTimeout(150);
  await pageIndicator.getByText('1 / 3').waitFor({ state: 'visible' });

  // Exit edit mode for normal wheel navigation
  await t.page.locator('button[title="完成"]').click();
  await addPageBtn.waitFor({ state: 'hidden' });

  // Below 50px threshold -> stays on 1 / 3
  await t.page.evaluate(() => {
    window.dispatchEvent(new WheelEvent('wheel', { deltaY: 30, bubbles: true }));
  });
  await t.page.waitForTimeout(150);
  await pageIndicator.getByText('1 / 3').waitFor({ state: 'visible' });

  // Above 50px threshold + immediate second wheel within 500ms cooldown -> advances only once (1 -> 2, not 3)
  await t.page.evaluate(() => {
    window.dispatchEvent(new WheelEvent('wheel', { deltaY: 120, bubbles: true }));
    window.dispatchEvent(new WheelEvent('wheel', { deltaY: 120, bubbles: true }));
  });
  await pageIndicator.getByText('2 / 3').waitFor({ state: 'visible' });
  await t.page.waitForTimeout(100);
  t.assert(await pageIndicator.getByText('2 / 3').isVisible(), '500ms 冷却期内连续滚轮只应翻一页');

  // After 500ms cooldown, wheel down -> 3 / 3, then after cooldown wheel up -> 2 / 3 -> 1 / 3
  await t.page.waitForTimeout(550);
  await t.page.evaluate(() => {
    window.dispatchEvent(new WheelEvent('wheel', { deltaY: 120, bubbles: true }));
  });
  await pageIndicator.getByText('3 / 3').waitFor({ state: 'visible' });

  await t.page.waitForTimeout(550);
  await t.page.evaluate(() => {
    window.dispatchEvent(new WheelEvent('wheel', { deltaY: -120, bubbles: true }));
  });
  await pageIndicator.getByText('2 / 3').waitFor({ state: 'visible' });

  // Return to page 0 for menu & modal tests
  await pageDots.nth(0).click();
  await pageIndicator.getByText('1 / 3').waitFor({ state: 'visible' });

  // =========================================================================
  // 3. AddWidgetMenu: open, outside-click close, add widget, open AddShortcutModal
  // =========================================================================
  await t.page.locator('button[title="编辑布局"]').click();
  const addMenuTrigger = t.page.locator('header button', { hasText: '添加' });
  await addMenuTrigger.waitFor({ state: 'visible' });
  await addMenuTrigger.click();

  const widgetLibraryHeading = t.page.getByText('组件库', { exact: true });
  await widgetLibraryHeading.waitFor({ state: 'visible' });

  // Outside click closes AddWidgetMenu
  await t.page.mouse.click(40, 40);
  await widgetLibraryHeading.waitFor({ state: 'hidden' });

  // Reopen AddWidgetMenu and add a Clock widget
  const clockCountBefore = await t.page.locator('[data-widget-type="clock"]').count();
  await addMenuTrigger.click();
  await widgetLibraryHeading.waitFor({ state: 'visible' });
  const addMenu = t.page.getByTestId('add-widget-menu');
  await addMenu.getByRole('button', { name: '时钟', exact: true }).click();
  await widgetLibraryHeading.waitFor({ state: 'hidden' });
  await t.page.waitForFunction(
    (expected) => document.querySelectorAll('[data-widget-type="clock"]').length === expected,
    clockCountBefore + 1,
    { timeout: 5_000 },
  );

  // Reopen AddWidgetMenu and open AddShortcutModal
  await addMenuTrigger.click();
  await widgetLibraryHeading.waitFor({ state: 'visible' });
  await addMenu.getByRole('button', { name: '网页快捷方式' }).click();
  await widgetLibraryHeading.waitFor({ state: 'hidden' });

  const shortcutModal = t.page.getByRole('dialog', { name: /快捷方式/ });
  await shortcutModal.waitFor({ state: 'visible' });
  t.assert(
    await shortcutModal.getByText('添加网页快捷方式', { exact: true }).isVisible(),
    '应打开 添加网页快捷方式 弹窗',
  );

  // =========================================================================
  // 4. AddShortcutModal: URL normalization, letter mode, custom PNG upload, refetch icon
  // =========================================================================
  const modalTextInputs = shortcutModal.locator('input[type="text"]');
  // Fill title before URL so URL blur metadata fetch never overwrites the custom title.
  await modalTextInputs.nth(1).fill('NormSite');
  await modalTextInputs.nth(0).fill('norm-site.test');
  await shortcutModal.getByRole('button', { name: '确认添加' }).click();
  await shortcutModal.waitFor({ state: 'hidden' });

  const storedAfterAdd = await waitForStoredState(t.page, (state) =>
    state.pages[0].some(
      (item) => item.type === 'shortcut' && item.data?.title === 'NormSite' && item.data?.url === 'https://norm-site.test',
    ),
  );
  const normShortcut = storedAfterAdd.state.pages[0].find(
    (item) => item.type === 'shortcut' && item.data?.title === 'NormSite',
  );
  t.assert(Boolean(normShortcut), '应保存标准化为 https:// 的快捷方式');
  const normId = normShortcut.i;

  // Exit edit mode to test normal-mode ContextMenu & modal edits
  await t.page.locator('button[title="完成"]').click();

  const openEditForGridShortcut = async (id) => {
    await t.page.locator(`[data-widget-id="${id}"]`).click({ button: 'right' });
    const menu = t.page.getByTestId('context-menu');
    await menu.waitFor({ state: 'visible' });
    await menu.getByRole('menuitem', { name: '编辑' }).click();
    await shortcutModal.waitFor({ state: 'visible' });
    // Wait for AddShortcutModal's setTimeout(0) form hydration
    await t.page.waitForFunction(
      () => {
        const input = document.querySelector('[role="dialog"] input[type="text"]');
        return Boolean(input) && input.value.length > 0;
      },
      undefined,
      { timeout: 5_000 },
    );
  };

  // 4a. Switch to text badge mode (文字徽标)
  await openEditForGridShortcut(normId);
  await shortcutModal.getByRole('tab', { name: '文字徽标' }).click();
  await shortcutModal.getByRole('button', { name: '保存修改' }).click();
  await shortcutModal.waitFor({ state: 'hidden' });
  await waitForStoredState(t.page, (state) => {
    const item = state.pages[0].find((entry) => entry.i === normId);
    return item?.data?.iconMode === 'text' && !item?.data?.base64Icon;
  });
  t.assert(
    (await t.page.locator(`[data-widget-id="${normId}"] img`).count()) === 0,
    '文字徽标模式下快捷方式不应渲染 img',
  );

  // 4b. Upload custom PNG via hidden file input
  await openEditForGridShortcut(normId);
  await shortcutModal.locator('input[type="file"]').setInputFiles(ICON_FIXTURE);
  await t.page.waitForFunction(
    () => {
      const img = document.querySelector('[role="dialog"] img');
      return Boolean(img) && (img.getAttribute('src') ?? '').startsWith('data:image/png');
    },
    undefined,
    { timeout: 5_000 },
  );
  await shortcutModal.getByRole('button', { name: '保存修改' }).click();
  await shortcutModal.waitFor({ state: 'hidden' });
  await waitForStoredState(t.page, (state) => {
    const item = state.pages[0].find((entry) => entry.i === normId);
    return (
      item?.data?.iconMode === 'manual' &&
      typeof item?.data?.base64Icon === 'string' &&
      item.data.base64Icon.startsWith('data:image/png')
    );
  });

  // 4c. Refetch icon (重新抓取图标) against mocked t.route response
  await openEditForGridShortcut(normId);
  const requestsBeforeRefetch = faviconRequests;
  await shortcutModal.getByRole('tab', { name: '自动图标' }).click();
  await shortcutModal.getByRole('button', { name: '重新抓取图标' }).click();
  await t.page.waitForFunction(
    () => {
      const btn = [...document.querySelectorAll('[role="dialog"] button')].find(
        (el) => el.textContent?.trim() === '重新抓取图标',
      );
      return Boolean(btn) && !btn.disabled;
    },
    undefined,
    { timeout: 8_000 },
  );
  t.assert(faviconRequests > requestsBeforeRefetch, '重新抓取图标 应触发被拦截的 favicon 请求');
  await shortcutModal.getByRole('button', { name: '保存修改' }).click();
  await shortcutModal.waitFor({ state: 'hidden' });
  await waitForStoredState(t.page, (state) => {
    const item = state.pages[0].find((entry) => entry.i === normId);
    return (
      item?.data?.iconMode === 'auto' &&
      typeof item?.data?.base64Icon === 'string' &&
      item.data.base64Icon.startsWith('data:image/')
    );
  });

  // =========================================================================
  // 5. ContextMenu: grid actions, folder shortcut actions, suppression, clamping
  // =========================================================================
  const contextMenu = t.page.getByTestId('context-menu');

  // 5a. Grid shortcut: Open
  await t.page.locator(`[data-widget-id="${normId}"]`).click({ button: 'right' });
  await contextMenu.waitFor({ state: 'visible' });
  await contextMenu.getByRole('menuitem', { name: '打开' }).click();
  await contextMenu.waitFor({ state: 'hidden' });
  const openedAfterGrid = await t.page.evaluate(() => window.__openedUrls ?? []);
  t.assert(
    openedAfterGrid.includes('https://norm-site.test'),
    `网格快捷方式右键打开应调用 window.open，实际: ${JSON.stringify(openedAfterGrid)}`,
  );

  // 5b. Grid clock: Variant change (更改外观 -> 大字横幅 (4×2))
  await t.page.locator('[data-widget-id="clock-main"]').click({ button: 'right' });
  await contextMenu.waitFor({ state: 'visible' });
  await contextMenu.getByRole('menuitem', { name: '更改外观' }).hover();
  const appearanceSubmenu = t.page.getByTestId('context-submenu-appearance');
  await appearanceSubmenu.waitFor({ state: 'visible' });
  await appearanceSubmenu.getByRole('menuitem', { name: /大字横幅/ }).click();
  await contextMenu.waitFor({ state: 'hidden' });
  await t.page.locator('[data-widget-id="clock-main"] [data-testid="clock-wide"]').waitFor({ state: 'visible' });
  await waitForStoredState(t.page, (state) => {
    const clock = state.pages[0].find((item) => item.i === 'clock-main');
    return clock?.data?.variant === 'wide' && clock?.w === 4 && clock?.h === 2;
  });

  // 5c. Grid shortcut: Delete
  await t.page.locator(`[data-widget-id="${normId}"]`).click({ button: 'right' });
  await contextMenu.waitFor({ state: 'visible' });
  await contextMenu.getByRole('menuitem', { name: '删除' }).click();
  await contextMenu.waitFor({ state: 'hidden' });
  await t.page.locator(`[data-widget-id="${normId}"]`).waitFor({ state: 'hidden' });
  await waitForStoredState(t.page, (state) => !state.pages[0].some((item) => item.i === normId));

  // 5d. Folder: Open folder via ContextMenu -> folder shortcut Open / Edit / Delete
  await t.page.locator('[data-widget-id="folder-main"]').click({ button: 'right' });
  await contextMenu.waitFor({ state: 'visible' });
  await contextMenu.getByRole('menuitem', { name: '打开文件夹' }).click();
  await contextMenu.waitFor({ state: 'hidden' });

  const folderPanel = t.page.locator('[data-folder-panel]');
  await folderPanel.waitFor({ state: 'visible' });

  // Folder shortcut: Open
  await folderPanel.locator('[data-folder-shortcut-id="sc-f1"]').click({ button: 'right' });
  await contextMenu.waitFor({ state: 'visible' });
  await contextMenu.getByRole('menuitem', { name: '打开' }).click();
  await contextMenu.waitFor({ state: 'hidden' });
  const openedAfterFolder = await t.page.evaluate(() => window.__openedUrls ?? []);
  t.assert(
    openedAfterFolder.includes('https://f1.test'),
    `文件夹快捷方式右键打开失败: ${JSON.stringify(openedAfterFolder)}`,
  );

  // Folder shortcut: Edit via AddShortcutModal (with bare URL normalization)
  await folderPanel.locator('[data-folder-shortcut-id="sc-f1"]').click({ button: 'right' });
  await contextMenu.waitFor({ state: 'visible' });
  await contextMenu.getByRole('menuitem', { name: '编辑' }).click();
  await shortcutModal.waitFor({ state: 'visible' });
  await t.page.waitForFunction(
    () => {
      const input = document.querySelector('[role="dialog"]:not([data-folder-panel]) input[type="text"]');
      return Boolean(input) && input.value.includes('f1.test');
    },
    undefined,
    { timeout: 5_000 },
  );
  await modalTextInputs.nth(0).fill('edited-folder.test');
  await modalTextInputs.nth(1).fill('EditedFolderOne');
  await shortcutModal.getByRole('button', { name: '保存修改' }).click();
  await shortcutModal.waitFor({ state: 'hidden' });

  await folderPanel.getByText('EditedFolderOne').waitFor({ state: 'visible' });
  await waitForStoredState(t.page, (state) => {
    const folder = state.pages[0].find((item) => item.i === 'folder-main');
    const sc = folder?.data?.items?.find((item) => item.id === 'sc-f1');
    return sc?.title === 'EditedFolderOne' && sc?.url === 'https://edited-folder.test';
  });

  // Folder shortcut: Delete
  await folderPanel.locator('[data-folder-shortcut-id="sc-f3"]').click({ button: 'right' });
  await contextMenu.waitFor({ state: 'visible' });
  await contextMenu.getByRole('menuitem', { name: '删除' }).click();
  await contextMenu.waitFor({ state: 'hidden' });
  t.assert(
    (await folderPanel.locator('[data-folder-shortcut-id="sc-f3"]').count()) === 0,
    '文件夹内删除快捷方式后应从面板移除',
  );
  await waitForStoredState(t.page, (state) => {
    const folder = state.pages[0].find((item) => item.i === 'folder-main');
    return folder?.data?.items?.length === 2 && !folder.data.items.some((item) => item.id === 'sc-f3');
  });

  // Close folder panel
  await folderPanel.locator('button[title="关闭文件夹"]').click();
  await folderPanel.waitFor({ state: 'hidden' });

  // 5e. Suppression on INPUT elements
  await t.page.locator('[data-search-input]').click({ button: 'right' });
  await t.page.waitForTimeout(150);
  t.assert((await contextMenu.count()) === 0, '在 INPUT 元素上右键不应打开自定义右键菜单');

  // 5f. Suppression inside [role="dialog"] (AddShortcutModal)
  await t.page.mouse.click(500, 500, { button: 'right' });
  await contextMenu.waitFor({ state: 'visible' });
  await contextMenu.getByRole('menuitem', { name: '添加网页快捷方式' }).click();
  await shortcutModal.waitFor({ state: 'visible' });
  await shortcutModal.getByText('添加网页快捷方式', { exact: true }).click({ button: 'right' });
  await t.page.waitForTimeout(150);
  t.assert((await contextMenu.count()) === 0, '在 [role="dialog"] 内右键不应打开自定义右键菜单');
  await shortcutModal.locator('button').first().click();
  await shortcutModal.waitFor({ state: 'hidden' });

  // 5g. Bottom-right viewport edge clamping
  await t.page.mouse.click(1260, 780, { button: 'right' });
  await contextMenu.waitFor({ state: 'visible' });
  await assertWithinViewport(t, contextMenu, '右下角桌面右键菜单');
  await t.shot('03-context-menu-bottom-right-clamped');
  await t.page.keyboard.press('Escape');
  await contextMenu.waitFor({ state: 'hidden' });

  t.assert(t.pageErrors.length === 0, `页面出现 pageerror: ${t.pageErrors[0]}`);
}
