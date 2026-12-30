// 离线 E2E：命名工作区页面、图标/Emoji 选择、切换栏位置设置、CommandPalette 群组跳转、DeletePageDialog 识别与备份往返。
import fs from 'node:fs';
import path from 'node:path';

const LAYOUT_KEY = 'shining-layout-storage';

const makeState = (pages, pageMeta, overrides = {}) => ({
  pages,
  ...(pageMeta ? { pageMeta } : {}),
  general: {
    searchEngine: 'google',
    activeCustomEngineId: null,
    customSearchEngines: [],
    openInNewTab: true,
    ...(overrides.general ?? {}),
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
    ...(overrides.wallpaper ?? {}),
  },
  appearance: {
    labelStyle: 'auto',
    showLabels: true,
    iconSize: 'md',
    pageSwitcherPosition: 'bottom',
    ...(overrides.appearance ?? {}),
  },
  widgets: {
    clock: { hour24: true, showSeconds: false, showLunar: true },
    weather: { locationMode: 'city', city: null },
    search: { suggest: false },
    showFocusGlance: false,
    ...(overrides.widgets ?? {}),
  },
  ...(overrides.productivity ? { productivity: overrides.productivity } : {}),
});

function rectsOverlap(a, b) {
  const xOverlap = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left));
  const yOverlap = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
  return xOverlap * yOverlap;
}

async function assertHeaderZeroOverlap(t, label, testIds) {
  const boxes = await t.page.evaluate((ids) => {
    const out = {};
    for (const id of ids) {
      const el = document.querySelector(`[data-testid="${id}"]`);
      if (!el) continue;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      out[id] = { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height };
    }
    return out;
  }, testIds);

  const present = Object.keys(boxes);
  for (let i = 0; i < present.length; i += 1) {
    for (let j = i + 1; j < present.length; j += 1) {
      const idA = present[i];
      const idB = present[j];
      const area = rectsOverlap(boxes[idA], boxes[idB]);
      t.assert(
        area === 0,
        `${label}: ${idA} 与 ${idB} 存在重叠 (${Math.round(area)}px²): A=${JSON.stringify(boxes[idA])}, B=${JSON.stringify(boxes[idB])}`,
      );
    }
  }
  return boxes;
}

async function assertDirectHitTest(t, testId, label) {
  const result = await t.page.evaluate((id) => {
    const el = document.querySelector(`[data-testid="${id}"]`);
    if (!el) return { found: false };
    el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const hit = document.elementFromPoint(cx, cy);
    return {
      found: true,
      direct: Boolean(hit && (hit === el || el.contains(hit))),
      hitTag: hit?.tagName ?? null,
      hitTestId: hit?.getAttribute?.('data-testid') ?? null,
      rect: { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom },
    };
  }, testId);
  t.assert(
    result.found && result.direct,
    `${label}: ${testId} 指针命中测试失败: ${JSON.stringify(result)}`,
  );
}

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

  // 8. Verify custom workspace names in AddShortcutModal and ContextMenu 移动到… submenu
  // Switch back to page 0 (主页) where sc-home lives
  await t.page.getByTestId('workspace-tab-0').click();
  await t.page.locator('[data-widget-id="sc-home"]').waitFor({ state: 'visible' });

  // Open ContextMenu on sc-home and inspect 移动到… submenu
  await t.page.locator('[data-widget-id="sc-home"]').click({ button: 'right' });
  const contextMenu = t.page.getByTestId('context-menu');
  await contextMenu.waitFor({ state: 'visible' });
  await contextMenu.getByRole('menuitem', { name: '移动到…' }).click();
  const moveSubmenu = t.page.getByTestId('context-submenu-move');
  await moveSubmenu.waitFor({ state: 'visible' });
  const moveText = (await moveSubmenu.textContent()) ?? '';
  t.assert(moveText.includes('工作') && moveText.includes('开发'), `ContextMenu 移动子菜单应显示自定义工作区名称，实际: ${moveText}`);
  t.assert(moveText.includes('工具集'), `ContextMenu 移动子菜单应包含文件夹 工具集，实际: ${moveText}`);
  t.assert(!moveText.includes('第 2 页') && !moveText.includes('第 3 页'), `ContextMenu 移动子菜单不应回退为通用页码，实际: ${moveText}`);
  await t.page.keyboard.press('Escape');
  await t.page.keyboard.press('Escape');
  await contextMenu.waitFor({ state: 'hidden' });

  // Open AddShortcutModal via right-click on sc-home -> 编辑, inspect #shortcut-destination-select
  await t.page.locator('[data-widget-id="sc-home"]').click({ button: 'right' });
  await contextMenu.waitFor({ state: 'visible' });
  await contextMenu.getByRole('menuitem', { name: '编辑' }).click();
  const destSelect = t.page.locator('#shortcut-destination-select');
  await destSelect.waitFor({ state: 'visible' });
  const optionTexts = await destSelect.locator('option').allTextContents();
  t.assert(
    optionTexts.includes('主页') &&
      optionTexts.includes('工作') &&
      optionTexts.includes('开发') &&
      optionTexts.includes('开发 · 工具集'),
    `AddShortcutModal 目标选项应显示自定义工作区名称，实际: ${JSON.stringify(optionTexts)}`,
  );
  await t.page.keyboard.press('Escape');
  await destSelect.waitFor({ state: 'hidden' });

  // 9. Single customized page outside edit mode: clear icon & name keeps popover open & focused; closing empty hides switcher
  await t.clearAll();
  await t.seedStorage({
    [LAYOUT_KEY]: JSON.stringify({
      state: makeState(
        [page0],
        [{ name: '开发空间', icon: { type: 'lucide', name: 'code' } }],
        { appearance: { pageSwitcherPosition: 'top' } },
      ),
      version: 6,
    }),
  });
  await t.reload();
  await switcher.waitFor({ state: 'visible' });
  await t.page.getByTestId('workspace-tab-0').dblclick();
  await popover.waitFor({ state: 'visible' });
  await t.page.getByTestId('workspace-clear-icon').click();
  await t.page.getByTestId('workspace-name-input').fill('');
  t.assert(await popover.isVisible(), '清空单页图标和名称后 WorkspaceMetaPopover 应保持挂载');
  const inputStillFocused = await t.page.evaluate(
    () => document.activeElement?.getAttribute('data-testid') === 'workspace-name-input',
  );
  t.assert(inputStillFocused, '清空单页名称后输入框应保持聚焦');
  await t.page.getByTestId('workspace-name-input').fill('新工作区');
  await t.page.getByTestId('workspace-name-input').press('Enter');
  await popover.waitFor({ state: 'hidden' });
  t.assert((await t.page.getByTestId('workspace-tab-0').textContent())?.includes('新工作区'), '重命名后应保留 新工作区');

  // Clear again and close empty -> switcher should hide
  await t.page.getByTestId('workspace-tab-0').dblclick();
  await popover.waitFor({ state: 'visible' });
  await t.page.getByTestId('workspace-name-input').fill('');
  await t.page.keyboard.press('Escape');
  await popover.waitFor({ state: 'hidden' });
  t.assert((await switcher.count()) === 0, '单页元数据为空且关闭弹窗后应隐藏工作区切换栏');

  // 10. Top header layout zero-overlap & direct hit-testing across 1024x700, 1280x800, 1440x900
  const fivePages = [page0, page1, page2, [], []];
  const fivePageMeta = [
    { name: '主工作区', icon: { type: 'lucide', name: 'home' } },
    { name: '工作协同', icon: { type: 'lucide', name: 'briefcase' } },
    { name: '开发空间', icon: { type: 'lucide', name: 'code' } },
    { name: '设计灵感', icon: { type: 'lucide', name: 'palette' } },
    { name: '阅读清单', icon: { type: 'lucide', name: 'book' } },
  ];

  await t.clearAll();
  await t.seedStorage({
    [LAYOUT_KEY]: JSON.stringify({
      state: makeState(fivePages, fivePageMeta, {
        appearance: { pageSwitcherPosition: 'top' },
        widgets: { showFocusGlance: true },
        productivity: {
          dailyFocus: '完成顶部工作区切换栏集成与验证',
          dailyFocusCompleted: false,
          todos: [
            { id: 't1', text: '检查 1024px 布局', completed: false, createdAt: 1 },
            { id: 't2', text: '检查编辑模式重叠', completed: false, createdAt: 2 },
          ],
          pomodoro: {
            phase: 'focus',
            status: 'running',
            remainingMs: 20 * 60_000,
            endAt: Date.now() + 20 * 60_000,
            focusLabel: '深度开发',
            completedToday: 0,
            completedDate: '',
            cycleCount: 0,
          },
        },
      }),
      version: 6,
    }),
  });
  await t.reload();

  const viewports = [
    { width: 1024, height: 700, tag: '1024x700' },
    { width: 1280, height: 800, tag: '1280x800' },
    { width: 1440, height: 900, tag: '1440x900' },
  ];

  for (const vp of viewports) {
    await t.page.setViewportSize({ width: vp.width, height: vp.height });
    await switcher.waitFor({ state: 'visible' });
    await t.page.getByTestId('focus-glance-bar').waitFor({ state: 'visible' });
    await t.page.getByTestId('pomodoro-toolbar-pill').waitFor({ state: 'visible' });
    await t.page.waitForTimeout(150);

    // Normal mode zero-overlap & hit-testing
    await assertHeaderZeroOverlap(t, `${vp.tag} 正常模式`, [
      'focus-glance-bar',
      'workspace-switcher',
      'pomodoro-toolbar-pill',
      'top-toolbar',
    ]);

    // Top page-counter must render inline inside page-indicator
    const topCounterLayout = await t.page.evaluate(() => {
      const nav = document.querySelector('[data-testid="page-indicator"]');
      const counter = document.querySelector('[data-testid="page-counter"]');
      const gridItems = Array.from(document.querySelectorAll('.react-grid-item'));
      const row0Top = gridItems.reduce((min, el) => {
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) return min;
        return Math.min(min, r.top);
      }, Infinity);
      if (!nav || !counter) return null;
      const navRect = nav.getBoundingClientRect();
      const counterRect = counter.getBoundingClientRect();
      return {
        inlineInsideNav: nav.contains(counter),
        navBottom: navRect.bottom,
        counterBottom: counterRect.bottom,
        row0Top: Number.isFinite(row0Top) ? row0Top : null,
        clearance: Number.isFinite(row0Top) ? row0Top - Math.max(navRect.bottom, counterRect.bottom) : null,
      };
    });
    t.assert(
      topCounterLayout?.inlineInsideNav === true,
      `${vp.tag}: 顶部模式下 page-counter 应内联渲染在 page-indicator 内部，实际: ${JSON.stringify(topCounterLayout)}`,
    );
    if (vp.tag === '1280x800' || vp.tag === '1440x900') {
      t.assert(
        topCounterLayout.clearance !== null && topCounterLayout.clearance >= 16,
        `${vp.tag}: 顶部切换栏与首行组件之间应保持至少 16px 垂直间距，实际: ${JSON.stringify(topCounterLayout)}`,
      );
    }

    if (vp.tag === '1024x700') {
      // Verify tab strip overflow fade mask and clickable chevron scroll buttons
      const rightScrollBtn = t.page.getByTestId('workspace-tab-scroll-right');
      const leftScrollBtn = t.page.getByTestId('workspace-tab-scroll-left');
      await rightScrollBtn.waitFor({ state: 'visible' });
      await leftScrollBtn.waitFor({ state: 'visible' });
      t.assert(
        (await leftScrollBtn.getAttribute('aria-label')) === '向左滚动工作区' &&
          (await rightScrollBtn.getAttribute('aria-label')) === '向右滚动工作区',
        '1024x700: 滚动按钮应包含规范的简体中文 aria-label',
      );
      const beforeScroll = await t.page.evaluate(() => {
        const strip = document.querySelector('[data-testid="workspace-tab-strip"]');
        if (!strip) return null;
        const style = window.getComputedStyle(strip);
        const mask = style.maskImage || style.webkitMaskImage || '';
        return {
          scrollLeft: strip.scrollLeft,
          scrollWidth: strip.scrollWidth,
          clientWidth: strip.clientWidth,
          overflowRight: strip.getAttribute('data-overflow-right'),
          mask,
        };
      });
      t.assert(
        beforeScroll &&
          beforeScroll.scrollWidth > beforeScroll.clientWidth &&
          beforeScroll.overflowRight === 'true' &&
          beforeScroll.mask.includes('linear-gradient'),
        `1024x700: 溢出时 workspace-tab-strip 应启用方向渐隐遮罩，实际: ${JSON.stringify(beforeScroll)}`,
      );
      await rightScrollBtn.click();
      await t.page.waitForTimeout(350);
      const afterScrollLeft = await t.page.evaluate(() => {
        const strip = document.querySelector('[data-testid="workspace-tab-strip"]');
        return strip ? strip.scrollLeft : 0;
      });
      t.assert(
        afterScrollLeft > beforeScroll.scrollLeft,
        `1024x700: 点击向右滚动按钮后 scrollLeft 应增大，之前=${beforeScroll.scrollLeft}，之后=${afterScrollLeft}`,
      );
    }

    await assertDirectHitTest(t, 'workspace-tab-0', `${vp.tag} 正常模式`);
    await t.page.getByTestId('workspace-tab-0').click();
    await assertDirectHitTest(t, 'workspace-tab-4', `${vp.tag} 正常模式`);
    await t.page.getByTestId('workspace-tab-4').click();
    await t.shot(`06-top-header-normal-${vp.tag}`);

    // Edit mode zero-overlap & hit-testing
    await t.page.locator('button[title="编辑布局"]').click();
    await t.page.getByTestId('edit-workspace-meta').waitFor({ state: 'visible' });
    await t.page.waitForTimeout(250);

    await assertHeaderZeroOverlap(t, `${vp.tag} 编辑模式`, [
      'workspace-switcher',
      'add-widget-button',
      'pomodoro-toolbar-pill',
      'top-toolbar',
    ]);
    await assertDirectHitTest(t, 'edit-workspace-meta', `${vp.tag} 编辑模式`);
    await assertDirectHitTest(t, 'workspace-tab-0', `${vp.tag} 编辑模式`);
    await assertDirectHitTest(t, 'workspace-tab-4', `${vp.tag} 编辑模式`);
    await t.shot(`07-top-header-edit-${vp.tag}`);

    // Verify portaled WorkspaceMetaPopover z-index (420), viewport bounds, zero overlap with page-counter, and dismissal
    await t.page.getByTestId('edit-workspace-meta').click();
    await popover.waitFor({ state: 'visible' });
    const popoverMetrics = await t.page.evaluate(() => {
      const el = document.querySelector('[data-testid="workspace-meta-popover"]');
      const counter = document.querySelector('[data-testid="page-counter"]');
      if (!el) return null;
      const rect = el.getBoundingClientRect();
      const counterRect = counter?.getBoundingClientRect() ?? null;
      const style = window.getComputedStyle(el);
      return {
        parentTag: el.parentElement?.tagName ?? null,
        zIndex: style.zIndex,
        rect: { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom },
        counterRect: counterRect
          ? {
              left: counterRect.left,
              right: counterRect.right,
              top: counterRect.top,
              bottom: counterRect.bottom,
            }
          : null,
        viewport: { width: window.innerWidth, height: window.innerHeight },
      };
    });
    t.assert(
      popoverMetrics?.parentTag === 'BODY' && popoverMetrics.zIndex === '420',
      `${vp.tag}: WorkspaceMetaPopover 应通过 Portal 挂载到 body 且 z-index 为 420，实际: ${JSON.stringify(popoverMetrics)}`,
    );
    t.assert(
      popoverMetrics.rect.left >= 0 &&
        popoverMetrics.rect.right <= popoverMetrics.viewport.width &&
        popoverMetrics.rect.top >= 0 &&
        popoverMetrics.rect.bottom <= popoverMetrics.viewport.height,
      `${vp.tag}: WorkspaceMetaPopover 应完全位于视口内，实际: ${JSON.stringify(popoverMetrics)}`,
    );
    t.assert(
      popoverMetrics.counterRect !== null &&
        rectsOverlap(popoverMetrics.rect, popoverMetrics.counterRect) === 0,
      `${vp.tag}: WorkspaceMetaPopover 与 page-counter 不应重叠，实际: ${JSON.stringify(popoverMetrics)}`,
    );
    if (vp.tag === '1024x700' || vp.tag === '1280x800') {
      await t.shot(`08-top-header-popover-${vp.tag}`);
    }
    await t.page.keyboard.press('Escape');
    await popover.waitFor({ state: 'hidden' });

    // Exit edit mode before next viewport
    await t.page.locator('button[title="完成"]').click();
  }

  t.assert(t.pageErrors.length === 0, `页面出现 pageerror: ${t.pageErrors[0]}`);
}
