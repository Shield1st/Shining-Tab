// 离线 E2E：文件夹完整生命周期（打开/关闭面板、长按进入编辑态、内联重命名、面板内排序与编辑/删除、拖出到网格、满格提示、自动解散、合并第 3 个快捷方式、跨固定态拦截、角标溢出数量）。
const LAYOUT_KEY = 'shining-layout-storage';

const makeShortcutData = (title, url) => ({
  title,
  url,
  iconMode: 'letter',
});

const makeFolderItem = (id, title, url) => ({
  id,
  title,
  url,
  iconMode: 'letter',
});

const makeState = (pages, overrides = {}) => ({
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
  ...overrides,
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

async function seedAndReload(t, pages) {
  await t.clearAll();
  await t.seedStorage({ [LAYOUT_KEY]: JSON.stringify({ state: makeState(pages), version: 5 }) });
  await t.reload();
  await t.page.waitForSelector('.layout', { state: 'visible' });
}

async function openFolder(t, folderId) {
  const origin = t.page.locator(`[data-folder-origin-id="${folderId}"]`);
  await origin.waitFor({ state: 'visible' });
  await origin.click();
  const panel = t.page.locator('[data-folder-panel]');
  await panel.waitFor({ state: 'visible' });
  // Wait for framer-motion spring entrance to settle so bounding boxes are stable.
  await panel.locator('button[title="关闭文件夹"]').hover();
  return panel;
}

async function waitPanelHidden(t) {
  await t.page.locator('[data-folder-panel]').waitFor({ state: 'hidden' });
}

async function enterEditMode(t) {
  const editBtn = t.page.locator('button[title="编辑布局"]');
  if (await editBtn.isVisible()) {
    await editBtn.click();
    await t.page.locator('button[title="完成"]').waitFor({ state: 'visible' });
  }
}

async function dragWidgetOntoWidget(t, sourceId, targetId) {
  const source = t.page.locator(`[data-widget-id="${sourceId}"]`);
  const target = t.page.locator(`[data-widget-id="${targetId}"]`);
  const a = await source.boundingBox();
  const b = await target.boundingBox();
  t.assert(a && b, `拖拽元素不可见: source=${sourceId}, target=${targetId}`);
  await t.page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await t.page.mouse.down();
  await t.page.mouse.move(a.x + a.width / 2 + 8, a.y + a.height / 2, { steps: 4 });
  await t.page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 12 });
  await t.page.mouse.up();
}

async function dispatchHtml5DragAndDrop(t, sourceSelector, targetSelector, targetPoint) {
  await t.page.evaluate(
    async ({ srcSel, dstSel, point }) => {
      const waitFrame = () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const source = document.querySelector(srcSel);
      const target = document.querySelector(dstSel);
      if (!source || !target) {
        throw new Error(`HTML5 DnD 目标不存在: src=${srcSel} (${Boolean(source)}), dst=${dstSel} (${Boolean(target)})`);
      }
      const dataTransfer = new DataTransfer();
      const srcRect = source.getBoundingClientRect();
      const dstRect = target.getBoundingClientRect();
      const clientX = point?.x ?? dstRect.left + dstRect.width / 2;
      const clientY = point?.y ?? dstRect.top + dstRect.height / 2;

      source.dispatchEvent(
        new DragEvent('dragstart', {
          bubbles: true,
          cancelable: true,
          dataTransfer,
          clientX: srcRect.left + srcRect.width / 2,
          clientY: srcRect.top + srcRect.height / 2,
        }),
      );
      await waitFrame();
      target.dispatchEvent(
        new DragEvent('dragover', {
          bubbles: true,
          cancelable: true,
          dataTransfer,
          clientX,
          clientY,
        }),
      );
      await waitFrame();
      target.dispatchEvent(
        new DragEvent('drop', {
          bubbles: true,
          cancelable: true,
          dataTransfer,
          clientX,
          clientY,
        }),
      );
      await waitFrame();
      source.dispatchEvent(
        new DragEvent('dragend', {
          bubbles: true,
          cancelable: true,
          dataTransfer,
          clientX,
          clientY,
        }),
      );
    },
    { srcSel: sourceSelector, dstSel: targetSelector, point: targetPoint },
  );
}

function buildFullGridPages() {
  const page0 = [
    {
      i: 'folder-full',
      x: 0,
      y: 0,
      w: 1,
      h: 1,
      type: 'folder',
      pinned: false,
      data: {
        title: '满格分组',
        items: [
          makeFolderItem('full-1', 'Alpha', 'https://alpha.example'),
          makeFolderItem('full-2', 'Beta', 'https://beta.example'),
          makeFolderItem('full-3', 'Gamma', 'https://gamma.example'),
        ],
      },
    },
    { i: 'fill-1-0', x: 1, y: 0, w: 1, h: 1, type: 'shortcut', pinned: false, data: makeShortcutData('F1', 'https://f1.example') },
    { i: 'fill-0-1', x: 0, y: 1, w: 1, h: 1, type: 'shortcut', pinned: false, data: makeShortcutData('F2', 'https://f2.example') },
    { i: 'fill-1-1', x: 1, y: 1, w: 1, h: 1, type: 'shortcut', pinned: false, data: makeShortcutData('F3', 'https://f3.example') },
  ];

  // Fill remaining 124 cells of the 16x8 grid with 31 lightweight 2x2 clock widgets.
  for (let y = 0; y < 8; y += 2) {
    for (let x = 0; x < 16; x += 2) {
      if (x === 0 && y === 0) continue;
      page0.push({
        i: `blk-${x}-${y}`,
        x,
        y,
        w: 2,
        h: 2,
        type: 'clock',
        pinned: false,
        data: { variant: 'default' },
      });
    }
  }
  return [page0];
}

export default async function folderLifecycle(t) {
  await t.page.addInitScript(() => {
    window.__openedUrls = [];
    window.open = (url) => {
      window.__openedUrls.push(String(url));
      return null;
    };
  });

  // =========================================================================
  // Phase 1: Open from [data-folder-origin-id] and close via Escape / backdrop / 关闭文件夹
  // =========================================================================
  const mainFolderItems = [
    makeFolderItem('s1', 'Alpha', 'https://alpha.example'),
    makeFolderItem('s2', 'Beta', 'https://beta.example'),
    makeFolderItem('s3', 'Gamma', 'https://gamma.example'),
    makeFolderItem('s4', 'Delta', 'https://delta.example'),
  ];
  await seedAndReload(t, [
    [
      {
        i: 'folder-main',
        x: 0,
        y: 0,
        w: 1,
        h: 1,
        type: 'folder',
        pinned: false,
        data: { title: '开发工具', items: mainFolderItems },
      },
    ],
  ]);
  const consoleErrorBaseline = t.consoleErrors.length;

  let panel = await openFolder(t, 'folder-main');
  t.assert((await panel.locator('h3').innerText()).trim() === '开发工具', '打开面板后标题应为 开发工具');
  t.assert((await panel.locator('[data-folder-shortcut-id]').count()) === 4, '面板内应渲染 4 个快捷方式');
  await t.shot('01-folder-panel-open');

  // Close via Escape
  await t.page.keyboard.press('Escape');
  await waitPanelHidden(t);
  t.log('Phase 1a: Escape 关闭文件夹面板通过');

  // Close via backdrop click
  await openFolder(t, 'folder-main');
  await t.page.mouse.click(24, 24);
  await waitPanelHidden(t);
  t.log('Phase 1b: 点击遮罩关闭文件夹面板通过');

  // Close via 关闭文件夹 button
  panel = await openFolder(t, 'folder-main');
  await panel.locator('button[title="关闭文件夹"]').click();
  await waitPanelHidden(t);
  t.log('Phase 1c: 点击关闭按钮关闭文件夹面板通过');

  // =========================================================================
  // Phase 2: 800ms long-press enters edit mode + inline rename (Enter / blur / Escape / empty / reload)
  // =========================================================================
  panel = await openFolder(t, 'folder-main');
  t.assert(await t.page.locator('button[title="编辑布局"]').isVisible(), '长按前应处于非编辑模式');

  const firstShortcutBtn = panel.locator('[data-folder-shortcut-id="s1"] > button');
  const firstBox = await firstShortcutBtn.boundingBox();
  t.assert(firstBox !== null, '首个文件夹快捷方式按钮应可见');
  await t.page.mouse.move(firstBox.x + firstBox.width / 2, firstBox.y + firstBox.height / 2);
  await t.page.mouse.down();
  await t.page.waitForTimeout(950);
  await t.page.mouse.up();

  await t.page.locator('button[title="完成"]').waitFor({ state: 'visible' });
  const titleInput = panel.locator('input[placeholder="文件夹"]');
  await titleInput.waitFor({ state: 'visible' });
  const openedAfterLongPress = await t.page.evaluate(() => window.__openedUrls.length);
  t.assert(openedAfterLongPress === 0, `长按进入编辑态不应触发打开链接，实际打开了 ${openedAfterLongPress} 次`);
  t.log('Phase 2a: 800ms 长按进入编辑模式通过');

  // Rename with Enter
  await titleInput.fill('常用站点');
  await titleInput.press('Enter');
  await waitForStored(
    t,
    (s) => s.pages[0].find((i) => i.i === 'folder-main')?.data?.title === '常用站点',
    'Enter 重命名为 常用站点',
  );
  t.assert((await panel.locator('input[placeholder="文件夹"]').inputValue()) === '常用站点', 'Enter 提交后输入框应显示 常用站点');

  // Rename with blur
  const inputAfterEnter = panel.locator('input[placeholder="文件夹"]');
  await inputAfterEnter.fill('工作台');
  await inputAfterEnter.blur();
  await waitForStored(
    t,
    (s) => s.pages[0].find((i) => i.i === 'folder-main')?.data?.title === '工作台',
    'Blur 重命名为 工作台',
  );

  // Escape revert: first Escape reverts & blurs without closing the panel; second Escape closes the panel
  const inputBeforeEsc = panel.locator('input[placeholder="文件夹"]');
  await inputBeforeEsc.fill('临时未提交标题');
  await inputBeforeEsc.press('Escape');
  t.assert(await panel.isVisible(), '重命名按 Escape 应保持文件夹面板打开');
  t.assert((await inputBeforeEsc.inputValue()) === '工作台', 'Escape 应将输入框恢复为 工作台');
  const afterEsc = await readStored(t);
  t.assert(
    afterEsc.pages[0].find((i) => i.i === 'folder-main')?.data?.title === '工作台',
    `Escape 应撤销未提交重命名，实际为 ${afterEsc.pages[0].find((i) => i.i === 'folder-main')?.data?.title}`,
  );
  await t.page.keyboard.press('Escape');
  await waitPanelHidden(t);

  // Reopen & test empty-string fallback to 文件夹
  panel = await openFolder(t, 'folder-main');
  const inputForEmpty = panel.locator('input[placeholder="文件夹"]');
  await inputForEmpty.fill('   ');
  await inputForEmpty.press('Enter');
  await waitForStored(
    t,
    (s) => s.pages[0].find((i) => i.i === 'folder-main')?.data?.title === '文件夹',
    '空标题回退为 文件夹',
  );
  t.assert((await panel.locator('input[placeholder="文件夹"]').inputValue()) === '文件夹', '空标题应回退为 文件夹');

  // Rename and verify persistence across reload
  const inputForPersist = panel.locator('input[placeholder="文件夹"]');
  await inputForPersist.fill('持久化分组');
  await inputForPersist.press('Enter');
  await waitForStored(
    t,
    (s) => s.pages[0].find((i) => i.i === 'folder-main')?.data?.title === '持久化分组',
    '重命名为 持久化分组',
  );

  await t.reload();
  await t.page.waitForSelector('.layout', { state: 'visible' });
  const originLabel = await t.page.locator('[data-folder-origin-id="folder-main"] [data-shortcut-label]').innerText();
  t.assert(originLabel.trim() === '持久化分组', `刷新后桌面文件夹标签应为 持久化分组，实际 ${originLabel}`);
  panel = await openFolder(t, 'folder-main');
  t.assert((await panel.locator('h3').innerText()).trim() === '持久化分组', '刷新后打开面板标题应为 持久化分组');
  t.log('Phase 2b: 内联重命名与刷新持久化通过');

  // =========================================================================
  // Phase 3: Panel HTML5 drag reorder, context menu edit & delete, edit-mode delete button
  // =========================================================================
  await panel.locator('button[title="关闭文件夹"]').click();
  await waitPanelHidden(t);
  await enterEditMode(t);
  panel = await openFolder(t, 'folder-main');

  // Reorder s1 after s3: [s1, s2, s3, s4] -> [s2, s3, s1, s4]
  const s3Btn = panel.locator('[data-folder-shortcut-id="s3"] > button[draggable="true"]');
  const s3Box = await s3Btn.boundingBox();
  t.assert(s3Box !== null, 's3 按钮应可见');
  await dispatchHtml5DragAndDrop(
    t,
    '[data-folder-panel] [data-folder-shortcut-id="s1"] > button[draggable="true"]',
    '[data-folder-panel] [data-folder-shortcut-id="s3"] > button[draggable="true"]',
    { x: s3Box.x + s3Box.width * 0.85, y: s3Box.y + s3Box.height / 2 },
  );

  await waitForStored(
    t,
    (s) => {
      const ids = s.pages[0].find((i) => i.i === 'folder-main')?.data?.items?.map((x) => x.id);
      return JSON.stringify(ids) === JSON.stringify(['s2', 's3', 's1', 's4']);
    },
    '面板内拖拽重排 s1 到 s3 后',
  );
  const domOrder = await panel
    .locator('[data-folder-shortcut-id]')
    .evaluateAll((els) => els.map((el) => el.getAttribute('data-folder-shortcut-id')));
  t.assert(
    JSON.stringify(domOrder) === JSON.stringify(['s2', 's3', 's1', 's4']),
    `面板内 DOM 顺序应为 [s2, s3, s1, s4]，实际 ${JSON.stringify(domOrder)}`,
  );
  t.log('Phase 3a: 面板内 HTML5 拖拽排序通过');

  // Right-click context menu edit on s2
  await panel.locator('[data-folder-shortcut-id="s2"]').click({ button: 'right' });
  const ctxMenu = t.page.getByTestId('context-menu');
  await ctxMenu.waitFor({ state: 'visible' });
  await ctxMenu.getByRole('menuitem', { name: '编辑' }).click();

  const editDialog = t.page.locator('[role="dialog"]:not([data-folder-panel])');
  await editDialog.waitFor({ state: 'visible' });
  const inputs = editDialog.locator('input[type="text"]');
  await inputs.nth(0).fill('https://beta-updated.example');
  await inputs.nth(1).fill('Beta Pro');
  await editDialog.getByRole('button', { name: '保存修改' }).click();
  await editDialog.waitFor({ state: 'hidden' });

  await waitForStored(
    t,
    (s) => {
      const item = s.pages[0].find((i) => i.i === 'folder-main')?.data?.items?.find((x) => x.id === 's2');
      return item?.title === 'Beta Pro' && item?.url === 'https://beta-updated.example';
    },
    '右键编辑文件夹内快捷方式',
  );
  t.assert(
    (await panel.locator('[data-folder-shortcut-id="s2"]').innerText()).includes('Beta Pro'),
    '面板内应显示编辑后的标题 Beta Pro',
  );
  t.log('Phase 3b: 右键菜单编辑文件夹内快捷方式通过');

  // Right-click context menu delete on s4
  await panel.locator('[data-folder-shortcut-id="s4"]').click({ button: 'right' });
  await ctxMenu.waitFor({ state: 'visible' });
  await ctxMenu.getByRole('menuitem', { name: '删除' }).click();

  await waitForStored(
    t,
    (s) => {
      const items = s.pages[0].find((i) => i.i === 'folder-main')?.data?.items ?? [];
      return items.length === 3 && !items.some((x) => x.id === 's4');
    },
    '右键删除文件夹内快捷方式 s4',
  );
  t.assert((await panel.locator('[data-folder-shortcut-id="s4"]').count()) === 0, 's4 应从面板移除');
  t.log('Phase 3c: 右键菜单删除文件夹内快捷方式通过');

  // Edit-mode delete button on s1
  const deleteBtnS1 = panel.locator('[data-folder-shortcut-id="s1"] button[title="删除快捷方式"]');
  await deleteBtnS1.waitFor({ state: 'visible' });
  await deleteBtnS1.click();

  await waitForStored(
    t,
    (s) => {
      const items = s.pages[0].find((i) => i.i === 'folder-main')?.data?.items ?? [];
      return items.length === 2 && !items.some((x) => x.id === 's1');
    },
    '编辑态删除按钮移除 s1',
  );
  t.assert((await panel.locator('[data-folder-shortcut-id]').count()) === 2, '删除 s1 后面板应剩余 2 项');
  t.log('Phase 3d: 编辑态删除按钮移除快捷方式通过');

  // =========================================================================
  // Phase 4: Drag-out extraction to empty grid cell + auto-dissolve at 1 remaining item
  // =========================================================================
  await seedAndReload(t, [
    [
      {
        i: 'folder-extract',
        x: 0,
        y: 0,
        w: 1,
        h: 1,
        type: 'folder',
        pinned: false,
        data: {
          title: '拖出测试',
          items: [
            makeFolderItem('ex-1', 'One', 'https://one.example'),
            makeFolderItem('ex-2', 'Two', 'https://two.example'),
            makeFolderItem('ex-3', 'Three', 'https://three.example'),
          ],
        },
      },
    ],
  ]);

  await enterEditMode(t);
  panel = await openFolder(t, 'folder-extract');

  const mainBox = await t.page.locator('main > div').boundingBox();
  t.assert(mainBox !== null, '主网格容器应可见');
  // Drop far to the right inside main > div (outside centered folder panel, on empty cell)
  const dropPoint1 = { x: mainBox.x + mainBox.width - 60, y: mainBox.y + 120 };
  await dispatchHtml5DragAndDrop(
    t,
    '[data-folder-panel] [data-folder-shortcut-id="ex-3"] > button',
    'main > div',
    dropPoint1,
  );

  await waitForStored(
    t,
    (s) => {
      const folder = s.pages[0].find((i) => i.i === 'folder-extract');
      const extracted = s.pages[0].find((i) => i.type === 'shortcut' && i.data?.title === 'Three');
      return folder?.data?.items?.length === 2 && Boolean(extracted);
    },
    '拖出 ex-3 到空白网格',
  );
  t.assert((await t.page.locator('[data-widget-type="shortcut"]').count()) === 1, '拖出后网格应出现 1 个独立快捷方式');
  t.assert(await panel.isVisible(), '剩余 2 项时文件夹面板应保持打开');
  t.log('Phase 4a: 拖出快捷方式到空白网格通过');

  // Drag out ex-2 -> only ex-1 remains -> folder auto-dissolves into standalone shortcut at (0, 0)
  const dropPoint2 = { x: mainBox.x + mainBox.width - 60, y: mainBox.y + 280 };
  await dispatchHtml5DragAndDrop(
    t,
    '[data-folder-panel] [data-folder-shortcut-id="ex-2"] > button',
    'main > div',
    dropPoint2,
  );

  await waitPanelHidden(t);
  const afterDissolve = await waitForStored(
    t,
    (s) => !s.pages[0].some((i) => i.type === 'folder') && s.pages[0].filter((i) => i.type === 'shortcut').length === 3,
    '剩 1 项自动解散为独立快捷方式',
  );
  const dissolvedOne = afterDissolve.pages[0].find((i) => i.type === 'shortcut' && i.data?.title === 'One');
  t.assert(
    dissolvedOne && dissolvedOne.x === 0 && dissolvedOne.y === 0,
    `解散后剩余快捷方式应留在原文件夹位置 (0,0)，实际 ${JSON.stringify(dissolvedOne)}`,
  );
  t.assert((await t.page.locator('[data-widget-type="folder"]').count()) === 0, '解散后不应再有文件夹组件');
  t.assert((await t.page.locator('[data-widget-type="shortcut"]').count()) === 3, '解散后应有 3 个独立快捷方式');
  t.log('Phase 4b: 文件夹自动解散通过');

  // =========================================================================
  // Phase 5: Full-grid extraction failure shows '这里放不下' toast
  // =========================================================================
  await seedAndReload(t, buildFullGridPages());
  await enterEditMode(t);
  await openFolder(t, 'folder-full');

  // Compute a point inside main > div that is NOT over any .react-grid-item (gap between (0,0) and (1,0))
  const fullGapPoint = await t.page.evaluate(() => {
    const a = document.querySelector('[data-widget-id="folder-full"]')?.getBoundingClientRect();
    const b = document.querySelector('[data-widget-id="fill-1-0"]')?.getBoundingClientRect();
    if (!a || !b) return null;
    return { x: (a.right + b.left) / 2, y: a.top + a.height / 2 };
  });
  t.assert(fullGapPoint !== null, '应能计算出满格相邻组件间隙坐标');

  await dispatchHtml5DragAndDrop(
    t,
    '[data-folder-panel] [data-folder-shortcut-id="full-3"] > button',
    'main > div',
    fullGapPoint,
  );

  const toaster = t.page.getByTestId('toaster');
  await toaster.waitFor({ state: 'visible' });
  const toastText = (await toaster.innerText()).trim();
  t.assert(toastText.includes('这里放不下'), `满格拖出应提示 这里放不下，实际 ${toastText}`);
  await t.shot('02-folder-full-grid-toast');

  const afterFullFail = await readStored(t);
  const fullFolder = afterFullFail.pages[0].find((i) => i.i === 'folder-full');
  t.assert(fullFolder?.data?.items?.length === 3, `满格拖出失败后文件夹应仍保留 3 项，实际 ${fullFolder?.data?.items?.length}`);
  t.log('Phase 5: 满格拖出提示 这里放不下 通过');

  // =========================================================================
  // Phase 6: 3rd-shortcut merge, cross-pin merge guard, and overflow count badge (>4 vs <=4)
  // =========================================================================
  await seedAndReload(t, [
    [
      {
        i: 'folder-merge',
        x: 0,
        y: 2,
        w: 1,
        h: 1,
        type: 'folder',
        pinned: false,
        data: {
          title: '合并目标',
          items: [
            makeFolderItem('m1', 'M1', 'https://m1.example'),
            makeFolderItem('m2', 'M2', 'https://m2.example'),
          ],
        },
      },
      {
        i: 'sc-third',
        x: 2,
        y: 2,
        w: 1,
        h: 1,
        type: 'shortcut',
        pinned: false,
        data: makeShortcutData('Third', 'https://third.example'),
      },
      {
        i: 'sc-pinned',
        x: 4,
        y: 2,
        w: 1,
        h: 1,
        type: 'shortcut',
        pinned: true,
        data: makeShortcutData('PinnedSC', 'https://pinned.example'),
      },
      {
        i: 'folder-badge',
        x: 6,
        y: 2,
        w: 1,
        h: 1,
        type: 'folder',
        pinned: false,
        data: {
          title: '多项目分组',
          items: [
            makeFolderItem('b1', 'B1', 'https://b1.example'),
            makeFolderItem('b2', 'B2', 'https://b2.example'),
            makeFolderItem('b3', 'B3', 'https://b3.example'),
            makeFolderItem('b4', 'B4', 'https://b4.example'),
            makeFolderItem('b5', 'B5', 'https://b5.example'),
          ],
        },
      },
    ],
  ]);

  // Verify overflow count badge on 5-item folder
  const badgeOrigin = t.page.locator('[data-folder-origin-id="folder-badge"]');
  const badgeEl = badgeOrigin.locator('[data-shortcut-merge-anchor] > div').filter({ hasText: /^5$/ });
  await badgeEl.waitFor({ state: 'visible' });
  t.assert((await badgeEl.count()) === 1, '5 项文件夹应显示数量角标 5');
  await t.shot('03-folder-overflow-badge');
  t.log('Phase 6a: 5 项文件夹角标 5 可见通过');

  await enterEditMode(t);

  // Merge 3rd unpinned shortcut into existing unpinned folder
  await dragWidgetOntoWidget(t, 'sc-third', 'folder-merge');
  await waitForStored(
    t,
    (s) => {
      const f = s.pages[0].find((i) => i.i === 'folder-merge');
      return f?.data?.items?.length === 3 && !s.pages[0].some((i) => i.i === 'sc-third');
    },
    '合并第 3 个快捷方式到现有文件夹',
  );
  t.log('Phase 6b: 合并第 3 个快捷方式通过');

  // Cross-pin merge guard: dragging pinned shortcut onto unpinned folder must NOT merge
  await dragWidgetOntoWidget(t, 'sc-pinned', 'folder-merge');
  await t.page.waitForTimeout(500);
  const afterCrossPin = await readStored(t);
  const mergeFolderAfterCross = afterCrossPin.pages[0].find((i) => i.i === 'folder-merge');
  const pinnedStillExists = afterCrossPin.pages[0].find((i) => i.i === 'sc-pinned');
  t.assert(
    mergeFolderAfterCross?.data?.items?.length === 3 && Boolean(pinnedStillExists?.pinned),
    `跨固定态不应合并: folderItems=${mergeFolderAfterCross?.data?.items?.length}, pinned=${JSON.stringify(pinnedStillExists)}`,
  );
  t.log('Phase 6c: 跨固定态合并拦截通过');

  // Reduce 5-item folder to 4 items -> overflow badge disappears
  panel = await openFolder(t, 'folder-badge');
  await panel.locator('[data-folder-shortcut-id="b5"] button[title="删除快捷方式"]').click();
  await waitForStored(
    t,
    (s) => s.pages[0].find((i) => i.i === 'folder-badge')?.data?.items?.length === 4,
    '删除第 5 项后剩余 4 项',
  );
  await panel.locator('button[title="关闭文件夹"]').click();
  await waitPanelHidden(t);
  t.assert(
    (await badgeOrigin.locator('[data-shortcut-merge-anchor] > div').filter({ hasText: /^\d+\+?$/ }).count()) === 0,
    '4 项及以下文件夹不应显示数量角标',
  );
  t.log('Phase 6d: 降至 4 项后数量角标消失通过');

  // =========================================================================
  // Final error checks
  // =========================================================================
  const scenarioConsoleErrors = t.consoleErrors.slice(consoleErrorBaseline);
  t.assert(t.pageErrors.length === 0, `存在 pageErrors: ${t.pageErrors.map(String).join('; ')}`);
  t.assert(scenarioConsoleErrors.length === 0, `存在 consoleErrors: ${scenarioConsoleErrors.join('; ')}`);
}
