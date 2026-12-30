// 离线 E2E：编辑态快捷方式直达编辑按钮、文件夹右键重命名与标题点击重命名、新建文件夹与面板内添加快捷方式、空标题网址域名首字母预览。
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
  throw new Error(`等待持久化状态超时 (${label}): ${JSON.stringify(lastState?.pages?.[0])}`);
}

export default async function shortcutFolderControls(t) {
  await t.page.setViewportSize({ width: 1280, height: 800 });

  const initialPages = [
    [
      {
        i: 'sc-desktop',
        x: 2,
        y: 2,
        w: 1,
        h: 1,
        type: 'shortcut',
        data: { title: 'Old Desktop', url: 'https://example.com', iconMode: 'text', iconBgColor: 'indigo' },
      },
      {
        i: 'folder-existing',
        x: 4,
        y: 2,
        w: 1,
        h: 1,
        type: 'folder',
        data: {
          title: '工作资料',
          items: [
            { id: 'fsc-1', title: 'Old Inside', url: 'https://docs.example.com', iconMode: 'text', iconBgColor: 'blue' },
            { id: 'fsc-2', title: 'Vite', url: 'https://vite.dev', iconMode: 'text', iconBgColor: 'purple' },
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

  // -------------------------------------------------------------------------
  // 1. Edit Mode: desktop shortcut Edit button + 1x1 non-overlap check
  // -------------------------------------------------------------------------
  await t.page.locator('button[title="编辑布局"]').click();
  await t.page.locator('button[title="完成"]').waitFor({ state: 'visible' });

  const desktopTile = t.page.locator('[data-widget-id="sc-desktop"]');
  const editBtn = desktopTile.getByTestId('widget-edit');
  await editBtn.waitFor({ state: 'visible' });
  await t.page.waitForTimeout(250);

  // Verify Edit, Pin, Delete badges never cover the shortcut icon center
  const badgeGeometry = await t.page.evaluate(() => {
    const tile = document.querySelector('[data-widget-id="sc-desktop"]');
    const icon = tile?.querySelector('[data-shortcut-icon-root]');
    const edit = tile?.querySelector('[data-testid="widget-edit"]');
    const pin = tile?.querySelector('button[title="固定到所有页面"], button[title="取消固定"]');
    const del = tile?.querySelector('button[title="删除"]');
    if (!icon || !edit || !pin || !del) return null;
    const iconRect = icon.getBoundingClientRect();
    const cx = iconRect.left + iconRect.width / 2;
    const cy = iconRect.top + iconRect.height / 2;
    const coversCenter = (el) => {
      const r = el.getBoundingClientRect();
      return cx >= r.left && cx <= r.right && cy >= r.top && cy <= r.bottom;
    };
    return {
      editCoversCenter: coversCenter(edit),
      pinCoversCenter: coversCenter(pin),
      deleteCoversCenter: coversCenter(del),
    };
  });
  t.assert(badgeGeometry !== null, '应找到 1x1 快捷方式图标与编辑/固定/删除按钮');
  t.assert(!badgeGeometry.editCoversCenter, '编辑按钮不应遮挡 1x1 快捷方式图标中心');
  t.assert(!badgeGeometry.pinCoversCenter, '固定按钮不应遮挡 1x1 快捷方式图标中心');
  t.assert(!badgeGeometry.deleteCoversCenter, '删除按钮不应遮挡 1x1 快捷方式图标中心');
  await t.shot('01-edit-mode-desktop-shortcut');

  // Click desktop shortcut Edit button -> opens AddShortcutModal populated with that shortcut
  await editBtn.click();
  const dialog = t.page.getByRole('dialog', { name: /快捷方式/ });
  await dialog.waitFor({ state: 'visible' });
  t.assert(
    (await dialog.getByRole('heading').innerText()).includes('编辑快捷方式'),
    '点击桌面快捷方式编辑按钮应打开编辑弹窗',
  );
  const titleInput = dialog.getByPlaceholder('网站标题');
  await t.page.waitForFunction(
    () => document.querySelector('input[placeholder="网站标题"]')?.value === 'Old Desktop',
  );
  await titleInput.fill('Updated Desktop');
  await dialog.locator('button[type="submit"]').click();
  await dialog.waitFor({ state: 'hidden' });

  await waitForStored(
    t,
    (state) => state.pages[0].find((item) => item.i === 'sc-desktop')?.data?.title === 'Updated Desktop',
    '桌面快捷方式编辑保存',
  );

  // -------------------------------------------------------------------------
  // 2. Edit Mode: folder shortcut Edit button inside open folder
  // -------------------------------------------------------------------------
  await t.page.locator('[data-folder-origin-id="folder-existing"]').click();
  const folderPanel = t.page.locator('[data-folder-panel]');
  await folderPanel.waitFor({ state: 'visible' });

  const folderItemEl = folderPanel.locator('[data-folder-shortcut-id="fsc-1"]');
  const folderEditBtn = folderItemEl.getByTestId('folder-shortcut-edit');
  await folderEditBtn.waitFor({ state: 'visible' });
  await t.page.waitForTimeout(250);
  await t.shot('02-folder-panel-edit-mode');
  await folderEditBtn.click();

  await dialog.waitFor({ state: 'visible' });
  await t.page.waitForFunction(
    () => document.querySelector('input[placeholder="网站标题"]')?.value === 'Old Inside',
  );
  await dialog.getByPlaceholder('网站标题').fill('Updated Inside');
  await dialog.locator('button[type="submit"]').click();
  await dialog.waitFor({ state: 'hidden' });

  await waitForStored(
    t,
    (state) => {
      const folder = state.pages[0].find((item) => item.i === 'folder-existing');
      return folder?.data?.items?.find((item) => item.id === 'fsc-1')?.title === 'Updated Inside';
    },
    '文件夹内快捷方式编辑保存',
  );

  // Close folder and exit Edit Mode
  await folderPanel.locator('button[title="关闭文件夹"]').click();
  await folderPanel.waitFor({ state: 'hidden' });
  await t.page.locator('button[title="完成"]').click();
  await t.page.locator('button[title="编辑布局"]').waitFor({ state: 'visible' });

  // -------------------------------------------------------------------------
  // 3. Folder context menu 重命名 & click-to-rename header outside Edit Mode
  // -------------------------------------------------------------------------
  await t.page.locator('[data-widget-id="folder-existing"]').click({ button: 'right' });
  const contextMenu = t.page.getByTestId('context-menu');
  await contextMenu.waitFor({ state: 'visible' });
  await contextMenu.getByRole('menuitem', { name: '重命名' }).click();

  await folderPanel.waitFor({ state: 'visible' });
  const folderTitleInput = folderPanel.getByTestId('folder-title-input');
  await folderTitleInput.waitFor({ state: 'visible' });
  const isFocusedAndSelected = await t.page.evaluate(() => {
    const el = document.querySelector('[data-testid="folder-title-input"]');
    return (
      el instanceof HTMLInputElement &&
      document.activeElement === el &&
      el.selectionStart === 0 &&
      el.selectionEnd === el.value.length
    );
  });
  t.assert(isFocusedAndSelected, '右键重命名打开文件夹后应立即聚焦并全选标题输入框');

  await folderTitleInput.fill('研发工具');
  await folderTitleInput.press('Enter');

  await waitForStored(
    t,
    (state) => state.pages[0].find((item) => item.i === 'folder-existing')?.data?.title === '研发工具',
    '右键重命名保存',
  );

  // Click open folder title header outside Edit Mode to rename again
  const titleBtn = folderPanel.getByTestId('folder-title-button');
  await titleBtn.waitFor({ state: 'visible' });
  await titleBtn.click();
  const titleInput2 = folderPanel.getByTestId('folder-title-input');
  await titleInput2.waitFor({ state: 'visible' });
  await titleInput2.fill('核心工作区');
  await titleInput2.press('Enter');

  await waitForStored(
    t,
    (state) => state.pages[0].find((item) => item.i === 'folder-existing')?.data?.title === '核心工作区',
    '点击标题直接重命名保存',
  );

  // Stub window.open to verify folder batch open offline
  await t.page.evaluate(() => {
    window.__e2eOpened = [];
    window.open = (url, target) => {
      window.__e2eOpened.push({ url: String(url), target: String(target ?? '') });
      return null;
    };
  });

  // Verify 全部打开 button in open folder header
  const openAllBtn = folderPanel.getByTestId('folder-open-all');
  await openAllBtn.waitFor({ state: 'visible' });
  await t.shot('03-folder-panel-open-all');
  await openAllBtn.click();
  const openedFromHeader = await t.page.evaluate(() => window.__e2eOpened);
  t.assert(
    openedFromHeader.length === 2 &&
      openedFromHeader.every((entry) => entry.target === '_blank'),
    `预期点击文件夹头部「全部打开」打开 2 个链接，实际: ${JSON.stringify(openedFromHeader)}`,
  );
  await folderPanel.locator('button[title="关闭文件夹"]').click();
  await folderPanel.waitFor({ state: 'hidden' });

  // Verify 全部打开 in folder context menu
  await t.page.evaluate(() => {
    window.__e2eOpened = [];
  });
  await t.page.locator('[data-widget-id="folder-existing"]').click({ button: 'right' });
  await contextMenu.waitFor({ state: 'visible' });
  await contextMenu.getByRole('menuitem', { name: '全部打开' }).click();
  const openedFromMenu = await t.page.evaluate(() => window.__e2eOpened);
  t.assert(
    openedFromMenu.length === 2 &&
      openedFromMenu.every((entry) => entry.target === '_blank'),
    `预期右键菜单「全部打开」打开 2 个链接，实际: ${JSON.stringify(openedFromMenu)}`,
  );

  // -------------------------------------------------------------------------
  // 4. AddWidgetMenu 新建文件夹 + in-folder + 添加快捷方式 + monogram preview
  // -------------------------------------------------------------------------
  await t.page.locator('button[title="编辑布局"]').click();
  await t.page.getByRole('button', { name: '添加', exact: true }).click();
  const addMenu = t.page.getByTestId('add-widget-menu');
  await addMenu.waitFor({ state: 'visible' });
  await addMenu.getByTestId('add-folder-button').click();

  // New folder opens immediately with title input focused
  await folderPanel.waitFor({ state: 'visible' });
  const newFolderInput = folderPanel.getByTestId('folder-title-input');
  await newFolderInput.waitFor({ state: 'visible' });
  await newFolderInput.fill('新建工作集');
  await newFolderInput.press('Enter');

  const storedAfterCreate = await waitForStored(
    t,
    (state) => state.pages[0].some((item) => item.type === 'folder' && item.data?.title === '新建工作集'),
    'AddWidgetMenu 新建文件夹并重命名',
  );
  const createdFolder = storedAfterCreate.pages[0].find(
    (item) => item.type === 'folder' && item.data?.title === '新建工作集',
  );
  t.assert(Boolean(createdFolder), '应在当前页创建新文件夹');

  // Click + 添加快捷方式 inside the open folder
  await folderPanel.getByTestId('folder-add-shortcut').click();
  await dialog.waitFor({ state: 'visible' });

  // Destination should be pre-selected to folder:<createdFolder.i>
  await t.page.waitForFunction(
    (expected) => document.querySelector('[role="dialog"]:not([data-folder-panel]) select')?.value === expected,
    `folder:${createdFolder.i}`,
  );

  // Switch to 文字徽标 mode and verify hostname initial preview G and B
  await dialog.getByRole('tab', { name: '文字徽标' }).click();
  const urlInput = dialog.getByPlaceholder('例如: bilibili.com');
  await urlInput.fill('https://github.com');
  const previewGithub = (await dialog.locator('[data-icon-mode="text"]').innerText()).trim();
  t.assert(previewGithub === 'G', `空标题输入 https://github.com 应预览 G，实际 ${previewGithub}`);
  await t.shot('03-add-shortcut-monogram-preview');

  await urlInput.fill('https://www.bilibili.com');
  const previewBili = (await dialog.locator('[data-icon-mode="text"]').innerText()).trim();
  t.assert(previewBili === 'B', `空标题输入 https://www.bilibili.com 应预览 B，实际 ${previewBili}`);

  // Save shortcut directly into the new folder
  await dialog.locator('button[type="submit"]').click();
  await dialog.waitFor({ state: 'hidden' });

  await waitForStored(
    t,
    (state) => {
      const folder = state.pages[0].find((item) => item.i === createdFolder.i);
      return folder?.data?.items?.some((item) => item.url === 'https://www.bilibili.com');
    },
    '文件夹内添加快捷方式保存',
  );

  // -------------------------------------------------------------------------
  // 5. Guarded batch open (> 8 valid links shows confirmation toast)
  // -------------------------------------------------------------------------
  const largeFolderItems = [
    ...Array.from({ length: 9 }, (_, i) => ({
      id: `bulk-${i + 1}`,
      title: `研发站点 ${i + 1}`,
      url: `https://bulk-${i + 1}.example.com`,
      iconMode: 'text',
      iconBgColor: 'indigo',
    })),
    {
      id: 'bulk-invalid',
      title: '无效链接',
      url: 'javascript:alert(1)',
      iconMode: 'text',
      iconBgColor: 'slate',
    },
  ];
  await t.clearAll();
  await t.seedStorage({
    [LAYOUT_KEY]: JSON.stringify({
      state: makeState([
        [
          {
            i: 'folder-large',
            x: 4,
            y: 2,
            w: 1,
            h: 1,
            type: 'folder',
            data: { title: '大型工作集', items: largeFolderItems },
          },
        ],
      ]),
      version: 5,
    }),
  });
  await t.reload();
  await t.page.waitForSelector('.layout', { state: 'visible' });
  await t.page.evaluate(() => {
    window.__e2eOpened = [];
    window.open = (url, target) => {
      window.__e2eOpened.push({ url: String(url), target: String(target ?? '') });
      return null;
    };
  });

  await t.page.locator('[data-folder-origin-id="folder-large"]').click();
  await folderPanel.waitFor({ state: 'visible' });
  await folderPanel.getByTestId('folder-open-all').click();

  // Nothing should open before confirming the > 8 link toast
  const openedBeforeConfirm = await t.page.evaluate(() => window.__e2eOpened);
  t.assert(
    openedBeforeConfirm.length === 0,
    `超过 8 个链接确认前不应直接打开标签页，实际打开: ${openedBeforeConfirm.length}`,
  );
  const toaster = t.page.getByTestId('toaster');
  await toaster.waitFor({ state: 'visible' });
  const guardToastText = await toaster.textContent();
  t.assert(
    guardToastText?.includes('该文件夹包含 9 个链接，确认全部打开？'),
    `预期显示 9 个链接确认提示，实际: ${guardToastText}`,
  );
  const confirmAction = toaster.getByTestId('toast-action');
  await confirmAction.waitFor({ state: 'visible' });
  t.assert((await confirmAction.textContent())?.trim() === '确认打开', '确认按钮文案应为「确认打开」');
  await t.shot('05-folder-batch-confirm-toast');

  await confirmAction.click();
  const openedAfterConfirm = await t.page.evaluate(() => window.__e2eOpened);
  t.assert(
    openedAfterConfirm.length === 9 &&
      openedAfterConfirm.every((entry) => entry.url.startsWith('https://bulk-') && entry.target === '_blank'),
    `确认后应打开全部 9 个合法链接并过滤无效链接，实际: ${JSON.stringify(openedAfterConfirm)}`,
  );

  await t.shot('shortcut-folder-controls-final');
}
