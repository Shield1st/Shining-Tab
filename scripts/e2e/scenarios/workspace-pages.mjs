// 离线 E2E：命名工作区页面、图标/Emoji 选择、切换栏位置设置、CommandPalette 群组跳转、DeletePageDialog 识别与备份往返。
import fs from 'node:fs';
import path from 'node:path';

const LAYOUT_KEY = 'shining-layout-storage';

const makeState = (pages, pageMeta) => ({
  pages,
  ...(pageMeta ? { pageMeta } : {}),
  general: {
    searchEngine: 'google',
    activeCustomEngineId: null,
    customSearchEngines: [],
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
  appearance: {
    labelStyle: 'auto',
    showLabels: true,
    iconSize: 'md',
    pageSwitcherPosition: 'bottom',
  },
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
  throw new Error(`等待持久化状态超时，最后读取 pageMeta=${JSON.stringify(last?.state?.pageMeta ?? null)}`);
}

export default async function workspacePages(t) {
  await t.page.setViewportSize({ width: 1280, height: 800 });
  await t.page.addInitScript(() => {
    try {
      delete window.showSaveFilePicker;
    } catch {
      /* ignore */
    }
    try {
      Object.defineProperty(window, 'showSaveFilePicker', {
        value: undefined,
        configurable: true,
        writable: true,
      });
    } catch {
      /* ignore */
    }
  });

  const page0 = [
    { i: 'clock-1', x: 2, y: 0, w: 2, h: 2, type: 'clock', pinned: true, data: { variant: 'default' } },
    { i: 'search-1', x: 5, y: 0, w: 8, h: 1, type: 'search', pinned: true, data: { variant: 'default' } },
    {
      i: 'sc-home',
      x: 2,
      y: 2,
      w: 1,
      h: 1,
      type: 'shortcut',
      data: { title: 'HomeSite', url: 'https://home.test', iconMode: 'letter' },
    },
  ];

  // 1. Calm single-page default: unnamed single page outside edit mode hides switcher
  await t.clearAll();
  await t.seedStorage({
    [LAYOUT_KEY]: JSON.stringify({ state: makeState([page0]), version: 6 }),
  });
  await t.reload();
  await t.page.locator('[data-widget-id="sc-home"]').waitFor({ state: 'visible' });
  t.assert(
    (await t.page.getByTestId('workspace-switcher').count()) === 0,
    '单页未命名且非编辑模式时应隐藏工作区切换栏',
  );

  // 2. Seed 3 pages with content to test rename, icon pick, emoji pick, reload persistence
  const page1 = [
    {
      i: 'sc-work',
      x: 2,
      y: 2,
      w: 1,
      h: 1,
      type: 'shortcut',
      data: { title: 'WorkDocs', url: 'https://work.test', iconMode: 'letter' },
    },
  ];
  const page2 = [
    {
      i: 'folder-dev',
      x: 2,
      y: 2,
      w: 1,
      h: 1,
      type: 'folder',
      data: {
        title: '工具集',
        items: [
          { id: 'sc-mdn', title: 'MDN Docs', url: 'https://developer.mozilla.org', iconMode: 'letter' },
        ],
      },
    },
  ];

  await t.clearAll();
  await t.seedStorage({
    [LAYOUT_KEY]: JSON.stringify({ state: makeState([page0, page1, page2]), version: 6 }),
  });
  await t.reload();

  const switcher = t.page.getByTestId('workspace-switcher');
  await switcher.waitFor({ state: 'visible' });

  // Enter edit mode, rename page 0 to 主页 with home icon, page 1 to 工作 with briefcase icon
  await t.page.locator('button[title="编辑布局"]').click();
  await t.page.getByTestId('edit-workspace-meta').click();
  const popover = t.page.getByTestId('workspace-meta-popover');
  await popover.waitFor({ state: 'visible' });
  await t.page.getByTestId('workspace-name-input').fill('主页');
  await t.page.getByTestId('workspace-icon-lucide-home').click();

  // Escape closes popover without leaving edit mode
  await t.page.keyboard.press('Escape');
  await popover.waitFor({ state: 'hidden' });
  t.assert(await t.page.locator('button[title="完成"]').isVisible(), '按 Escape 关闭弹窗后应仍处于编辑模式');

  // Switch to page 1, open popover via edit button, set 工作 + briefcase
  await t.page.getByTestId('workspace-tab-1').click();
  await t.page.getByTestId('edit-workspace-meta').click();
  await popover.waitFor({ state: 'visible' });
  await t.page.getByTestId('workspace-name-input').fill('工作');
  await t.page.getByTestId('workspace-icon-lucide-briefcase').click();
  await t.shot('01-workspace-popover');
  await popover.getByRole('button', { name: '完成' }).click();
  await popover.waitFor({ state: 'hidden' });

  // Double-click page 2 tab to set 开发 + 💻 emoji
  await t.page.getByTestId('workspace-tab-2').dblclick();
  await popover.waitFor({ state: 'visible' });
  await t.page.getByTestId('workspace-icon-emoji-2').click();
  await t.page.getByTestId('workspace-name-input').fill('开发');
  await t.page.getByTestId('workspace-name-input').press('Enter');
  await popover.waitFor({ state: 'hidden' });

  // Exit edit mode
  await t.page.locator('button[title="完成"]').click();

  await waitForStoredState(
    t.page,
    (state) =>
      Array.isArray(state.pageMeta) &&
      state.pageMeta[0]?.name === '主页' &&
      state.pageMeta[1]?.name === '工作' &&
      state.pageMeta[1]?.icon?.type === 'lucide' &&
      state.pageMeta[2]?.name === '开发' &&
      state.pageMeta[2]?.icon?.type === 'emoji',
  );

  // Reload and verify names/icons persist
  await t.reload();
  await switcher.waitFor({ state: 'visible' });
  t.assert((await t.page.getByTestId('workspace-tab-0').textContent())?.includes('主页'), '重载后应保留 主页');
  t.assert((await t.page.getByTestId('workspace-tab-1').textContent())?.includes('工作'), '重载后应保留 工作');
  t.assert((await t.page.getByTestId('workspace-tab-2').textContent())?.includes('开发'), '重载后应保留 开发');
  await t.shot('02-workspace-switcher-bottom');

  // 3. Alt+2 / Alt+3 / Alt+1 switching
  await t.page.keyboard.press('Alt+2');
  await t.page.locator('[data-widget-id="sc-work"]').waitFor({ state: 'visible' });
  await t.page.keyboard.press('Alt+3');
  await t.page.locator('[data-widget-id="folder-dev"]').waitFor({ state: 'visible' });
  await t.page.keyboard.press('Alt+1');
  await t.page.locator('[data-widget-id="sc-home"]').waitFor({ state: 'visible' });

  // 4. Switcher placement setting in AppearanceTab (top -> bottom)
  await t.page.locator('[data-testid="settings-trigger"]').click();
  const settingsDrawer = t.page.getByTestId('settings-drawer');
  await settingsDrawer.waitFor({ state: 'visible' });
  await settingsDrawer.getByRole('tab', { name: '外观' }).click();
  await t.page.getByTestId('page-switcher-position-top').waitFor({ state: 'visible' });
  await t.page.getByTestId('page-switcher-position-top').click();
  await t.shot('03-appearance-settings-top');
  t.assert(
    (await switcher.getAttribute('data-position')) === 'top',
    '切换到顶部后 switcher 应处于 top 位置',
  );
  await t.page.getByTestId('page-switcher-position-bottom').click();
  t.assert(
    (await switcher.getAttribute('data-position')) === 'bottom',
    '切回底部后 switcher 应恢复 bottom 位置',
  );
  await t.page.keyboard.press('Escape');
  await settingsDrawer.waitFor({ state: 'hidden' });

  // 5. CommandPalette: search workspace name -> 切换到「开发」 & workspace badge
  await t.page.keyboard.press('Control+k');
  const paletteInput = t.page.getByTestId('command-palette-input');
  await paletteInput.waitFor({ state: 'visible' });
  await paletteInput.fill('开发');
  const switchDevCmd = t.page.getByTestId('palette-item-command:switch-page:2');
  await switchDevCmd.waitFor({ state: 'visible' });
  t.assert(
    (await switchDevCmd.textContent())?.includes('切换到「开发」'),
    `应显示 切换到「开发」，实际: ${await switchDevCmd.textContent()}`,
  );
  const mdnBadgeItem = t.page.getByTestId('palette-item-folder-shortcut:folder-dev:sc-mdn');
  await mdnBadgeItem.waitFor({ state: 'visible' });
  t.assert(
    (await mdnBadgeItem.textContent())?.includes('开发 · 工具集'),
    `快捷方式徽章应显示 开发 · 工具集，实际: ${await mdnBadgeItem.textContent()}`,
  );
  await t.shot('04-command-palette-workspace');
  await switchDevCmd.click();
  await t.page.locator('[data-widget-id="folder-dev"]').waitFor({ state: 'visible' });

  // 6. DeletePageDialog: displays workspace icon and name
  await t.page.getByTestId('workspace-tab-1').click();
  await t.page.locator('[data-widget-id="sc-work"]').waitFor({ state: 'visible' });
  await t.page.locator('button[title="编辑布局"]').click();
  await t.page.locator('button[title="删除当前页"]').click();
  const deleteDialog = t.page.getByRole('dialog', { name: '删除页面' });
  await deleteDialog.waitFor({ state: 'visible' });
  const dialogText = await deleteDialog.textContent();
  t.assert(
    dialogText?.includes('删除「工作」后，该页面上的所有组件都将被永久删除。'),
    `DeletePageDialog 应显示工作区名称，实际: ${dialogText}`,
  );
  t.assert(
    (await deleteDialog.getByTestId('delete-page-identity').count()) === 1,
    'DeletePageDialog 应渲染工作区图标标识',
  );
  await t.shot('05-delete-page-dialog-named');
  await deleteDialog.getByRole('button', { name: '取消' }).click();
  await deleteDialog.waitFor({ state: 'hidden' });
  await t.page.locator('button[title="完成"]').click();

  // 7. Backup export & restore roundtrip preserves workspace names and icons
  await t.page.locator('[data-testid="settings-trigger"]').click();
  await settingsDrawer.waitFor({ state: 'visible' });
  await settingsDrawer.getByRole('tab', { name: '数据' }).click();
  const downloadPromise = t.page.waitForEvent('download');
  await settingsDrawer.getByRole('button', { name: '导出备份' }).click();
  const download = await downloadPromise;
  const backupPath = path.join(t.outDir, 'workspace-backup.json');
  await download.saveAs(backupPath);
  const backupJson = JSON.parse(fs.readFileSync(backupPath, 'utf8'));
  t.assert(
    backupJson?.layoutStorage?.state?.pageMeta?.[1]?.name === '工作',
    '导出的备份应包含工作区名称',
  );

  // Overwrite storage with unnamed single page, then restore from backup file
  await t.clearAll();
  await t.seedStorage({
    [LAYOUT_KEY]: JSON.stringify({ state: makeState([page0]), version: 6 }),
  });
  await t.reload();
  await t.page.locator('[data-testid="settings-trigger"]').click();
  await settingsDrawer.waitFor({ state: 'visible' });
  await settingsDrawer.getByRole('tab', { name: '数据' }).click();
  await t.page.locator('input[type=file][accept*="json"]').setInputFiles(backupPath);
  await t.page.getByTestId('backup-preview-card').waitFor({ state: 'visible' });
  const loadPromise = t.page.waitForEvent('load', { timeout: 30_000 });
  await t.page.getByTestId('backup-preview-confirm').click();
  await loadPromise;

  // After restore triggers reload, workspace tabs and icons are back
  await switcher.waitFor({ state: 'visible', timeout: 10_000 });
  await t.page.waitForFunction(
    () => {
      const tab1 = document.querySelector('[data-testid="workspace-tab-1"]');
      const tab2 = document.querySelector('[data-testid="workspace-tab-2"]');
      return Boolean(tab1?.textContent?.includes('工作') && tab2?.textContent?.includes('开发'));
    },
    undefined,
    { timeout: 10_000 },
  );

  t.assert(t.pageErrors.length === 0, `页面出现 pageerror: ${t.pageErrors[0]}`);
}
