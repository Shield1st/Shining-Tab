// 离线 E2E：编辑模式删除按钮 tooltip + 删除组件/文件夹后通过 Toast「撤销」恢复（含嵌套快捷方式与固定状态）。
const LAYOUT_KEY = 'shining-layout-storage';

const makeState = (pages, currentPage = 0) => ({
  pages,
  currentPage,
  general: {
    searchEngine: 'baidu',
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
  throw new Error(`等待持久化状态超时，最后读取: ${JSON.stringify(last?.state?.pages ?? null)}`);
}

export default async function undoDeleteToast(t) {
  await t.page.setViewportSize({ width: 1280, height: 800 });

  const page0 = [
    {
      i: 'clock-pin',
      x: 2,
      y: 0,
      w: 2,
      h: 2,
      type: 'clock',
      pinned: true,
      data: { variant: 'default' },
    },
    {
      i: 'folder-work',
      x: 6,
      y: 2,
      w: 1,
      h: 1,
      type: 'folder',
      pinned: false,
      data: {
        title: '工作常用',
        items: [
          { id: 'sc-gh', title: 'GitHub', url: 'https://github.com', iconMode: 'letter' },
          { id: 'sc-mdn', title: 'MDN', url: 'https://developer.mozilla.org', iconMode: 'letter' },
        ],
      },
    },
    {
      i: 'sc-blog',
      x: 8,
      y: 2,
      w: 1,
      h: 1,
      type: 'shortcut',
      pinned: false,
      data: { title: '博客', url: 'https://blog.example.com', iconMode: 'letter' },
    },
  ];

  await t.clearAll();
  await t.seedStorage({
    [LAYOUT_KEY]: JSON.stringify({ state: makeState([page0, []], 0), version: 5 }),
  });
  await t.reload();

  // 1. Edit mode: verify delete button has title="删除", delete multi-shortcut folder, then undo
  await t.page.locator('button[title="Edit Layout"]').click();
  await t.page.locator('button[title="Done"]').waitFor({ state: 'visible' });

  const folderWidget = t.page.locator('[data-widget-id="folder-work"]');
  await folderWidget.waitFor({ state: 'visible' });
  const deleteButton = folderWidget.locator('button[title="删除"]');
  await deleteButton.waitFor({ state: 'visible' });
  await deleteButton.click();

  await folderWidget.waitFor({ state: 'hidden' });

  const toaster = t.page.getByTestId('toaster');
  await toaster.waitFor({ state: 'visible' });
  const toastText = await toaster.textContent();
  t.assert(toastText?.includes('已删除「工作常用」'), `Toast 应显示已删除文件夹名称，实际: ${toastText}`);

  const overlapCheck = await t.page.evaluate(() => {
    const toastEl = document.querySelector('[data-testid="toaster"]');
    const indicatorEl = document.querySelector('.fixed.bottom-8');
    if (!toastEl || !indicatorEl) return null;
    const tr = toastEl.getBoundingClientRect();
    const ir = indicatorEl.getBoundingClientRect();
    const intersects = !(
      tr.right <= ir.left ||
      tr.left >= ir.right ||
      tr.bottom <= ir.top ||
      tr.top >= ir.bottom
    );
    return { intersects, tr: { top: tr.top, bottom: tr.bottom }, ir: { top: ir.top, bottom: ir.bottom } };
  });
  t.assert(overlapCheck !== null, 'Toaster 和 PageIndicator 均应可见');
  t.assert(
    !overlapCheck.intersects,
    `Toaster 不应与 PageIndicator 重叠: ${JSON.stringify(overlapCheck)}`,
  );
  await t.shot('01-undo-toast-after-folder-delete');

  const undoButton = toaster.getByTestId('toast-action');
  t.assert((await undoButton.textContent())?.trim() === '撤销', 'Toast 按钮文案应为「撤销」');
  await undoButton.click();

  await folderWidget.waitFor({ state: 'visible' });
  await toaster.waitFor({ state: 'hidden' });

  const restoredFolderState = await waitForStoredState(t.page, (state) => {
    const folder = state.pages[0].find((item) => item.i === 'folder-work');
    return folder?.data?.items?.length === 2;
  });
  const restoredFolder = restoredFolderState.state.pages[0].find((item) => item.i === 'folder-work');
  t.assert(
    restoredFolder.x === 6 &&
      restoredFolder.y === 2 &&
      restoredFolder.data.items.map((item) => item.id).join(',') === 'sc-gh,sc-mdn',
    `撤销后文件夹坐标与嵌套快捷方式应完整保留，实际: ${JSON.stringify(restoredFolder)}`,
  );

  // 2. Exit edit mode, delete pinned clock via context menu, then undo and verify pinned state persists across pages
  await t.page.locator('button[title="Done"]').click();
  await t.page.locator('button[title="Edit Layout"]').waitFor({ state: 'visible' });

  const clockPin = t.page.locator('[data-widget-id="clock-pin"]');
  await clockPin.click({ button: 'right' });
  const ctxMenu = t.page.getByTestId('context-menu');
  await ctxMenu.waitFor({ state: 'visible' });
  await ctxMenu.getByRole('menuitem', { name: '删除' }).click();

  await clockPin.waitFor({ state: 'hidden' });
  await toaster.waitFor({ state: 'visible' });
  t.assert((await toaster.textContent())?.includes('已删除「时钟」'), 'Toast 应显示已删除「时钟」');

  await toaster.getByTestId('toast-action').click();
  await clockPin.waitFor({ state: 'visible' });

  await waitForStoredState(t.page, (state) => {
    const clock = state.pages[0].find((item) => item.i === 'clock-pin');
    return clock?.pinned === true && clock.x === 2 && clock.y === 0;
  });

  // Switch to page 2 and verify pinned clock is visible there too
  const pageIndicator = t.page.locator('.fixed.bottom-8');
  const pageDots = pageIndicator.locator('[data-workspace-tab]');
  await pageDots.nth(1).click();
  await pageIndicator.getByText('2 / 2').waitFor({ state: 'visible' });
  await t.page.locator('[data-widget-id="clock-pin"]').waitFor({ state: 'visible' });
  await t.shot('02-pinned-clock-restored-on-page-2');

  t.assert(t.pageErrors.length === 0, `页面出现 pageerror: ${t.pageErrors[0]}`);
}
