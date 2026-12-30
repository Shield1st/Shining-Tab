// 离线 E2E：效率面板（ProductivityDrawer）与文件夹面板（ShortcutFolderPanel）的模态对话框 ARIA、
// 初始焦点、Tab/Shift+Tab 焦点陷阱、嵌套弹窗暂停（CommandPalette / AddShortcutModal）及关闭后焦点恢复。
const LAYOUT_KEY = 'shining-layout-storage';

const makeState = () => ({
  pages: [
    [
      { i: 'clock-1', x: 0, y: 0, w: 2, h: 2, type: 'clock', pinned: true, data: { variant: 'default' } },
      { i: 'search-1', x: 4, y: 0, w: 8, h: 1, type: 'search', pinned: true, data: { variant: 'default' } },
      {
        i: 'folder-1',
        x: 4,
        y: 2,
        w: 1,
        h: 1,
        type: 'folder',
        data: {
          title: '研发工具',
          items: [
            { id: 'sc-1', title: 'GitHub', url: 'https://github.com', iconMode: 'text', iconBgColor: 'indigo' },
            { id: 'sc-2', title: 'MDN', url: 'https://developer.mozilla.org', iconMode: 'text', iconBgColor: 'blue' },
            { id: 'sc-3', title: 'Vite', url: 'https://vite.dev', iconMode: 'text', iconBgColor: 'purple' },
          ],
        },
      },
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
    paused: true,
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

async function inspectContainerFocus(page, containerSelector) {
  return page.evaluate((selectorStr) => {
    const container = document.querySelector(selectorStr);
    if (!container) return { exists: false };

    const focusableSelector = [
      'a[href]',
      'area[href]',
      'button:not([disabled])',
      'input:not([disabled]):not([type="hidden"])',
      'select:not([disabled])',
      'textarea:not([disabled])',
      '[tabindex]:not([tabindex="-1"])',
    ].join(', ');

    const isVisible = (element) => {
      let current = element;
      while (current && current !== container) {
        if (
          current.hidden ||
          current.getAttribute('aria-hidden') === 'true' ||
          current.hasAttribute('inert') ||
          current.classList.contains('hidden')
        ) {
          return false;
        }
        const style = window.getComputedStyle(current);
        if (style.display === 'none' || style.visibility === 'hidden') {
          return false;
        }
        current = current.parentElement;
      }
      return true;
    };

    const focusables = Array.from(container.querySelectorAll(focusableSelector)).filter(
      (element) => element.tabIndex >= 0 && isVisible(element),
    );
    const active = document.activeElement;
    const first = focusables[0] ?? null;
    const last = focusables[focusables.length - 1] ?? null;

    const describe = (element) => {
      if (!element) return null;
      return {
        tag: element.tagName.toLowerCase(),
        id: element.id || null,
        testId: element.getAttribute('data-testid'),
        ariaLabel: element.getAttribute('aria-label'),
        title: element.getAttribute('title'),
      };
    };

    return {
      exists: true,
      focusableCount: focusables.length,
      activeInside: Boolean(active && container.contains(active)),
      activeIsFirst: Boolean(first && active === first),
      activeIsLast: Boolean(last && active === last),
      active: describe(active),
      first: describe(first),
      last: describe(last),
    };
  }, containerSelector);
}

export default async function overlayFocusTrap(t) {
  await t.page.setViewportSize({ width: 1280, height: 800 });

  await t.clearAll();
  await t.seedStorage({
    [LAYOUT_KEY]: JSON.stringify({ state: makeState(), version: 5 }),
  });
  await t.reload();
  await t.page.getByTestId('wallpaper-color').waitFor({ state: 'visible' });

  // =========================================================================
  // Part 1: ProductivityDrawer ARIA, Tab/Shift+Tab trap, nested CommandPalette,
  //         and focus restoration to productivity-trigger
  // =========================================================================
  const productivityTrigger = t.page.getByTestId('productivity-trigger');
  const productivityDrawer = t.page.getByTestId('productivity-drawer');

  await productivityTrigger.click();
  await productivityDrawer.waitFor({ state: 'visible' });

  const drawerAttrs = await t.page.evaluate(() => {
    const drawer = document.querySelector('[data-testid="productivity-drawer"]');
    const title = drawer?.querySelector('#productivity-drawer-title');
    return {
      role: drawer?.getAttribute('role') ?? null,
      ariaModal: drawer?.getAttribute('aria-modal') ?? null,
      ariaLabelledBy: drawer?.getAttribute('aria-labelledby') ?? null,
      tabIndex: drawer?.getAttribute('tabindex') ?? null,
      titleText: title?.textContent?.trim() ?? null,
    };
  });
  t.assert(drawerAttrs.role === 'dialog', `productivity-drawer role 应为 dialog，实际: ${drawerAttrs.role}`);
  t.assert(drawerAttrs.ariaModal === 'true', `productivity-drawer aria-modal 应为 true，实际: ${drawerAttrs.ariaModal}`);
  t.assert(
    drawerAttrs.ariaLabelledBy === 'productivity-drawer-title',
    `productivity-drawer aria-labelledby 应为 productivity-drawer-title，实际: ${drawerAttrs.ariaLabelledBy}`,
  );
  t.assert(drawerAttrs.tabIndex === '-1', `productivity-drawer tabindex 应为 -1，实际: ${drawerAttrs.tabIndex}`);
  t.assert(drawerAttrs.titleText === '效率面板', `productivity-drawer-title 文案异常: ${drawerAttrs.titleText}`);

  const drawerInitial = await inspectContainerFocus(t.page, '[data-testid="productivity-drawer"]');
  t.assert(drawerInitial.activeInside, `打开效率面板后焦点应在抽屉内部，实际: ${JSON.stringify(drawerInitial.active)}`);
  t.assert(
    drawerInitial.activeIsFirst && drawerInitial.active?.ariaLabel === '关闭效率面板',
    `效率面板初始焦点应落在关闭按钮，实际: ${JSON.stringify(drawerInitial.active)}`,
  );

  // Shift+Tab wraps from first to last
  await t.page.keyboard.press('Shift+Tab');
  const drawerShiftWrapped = await inspectContainerFocus(t.page, '[data-testid="productivity-drawer"]');
  t.assert(drawerShiftWrapped.activeInside, '效率面板 Shift+Tab 回绕后焦点不得离开抽屉');
  t.assert(
    drawerShiftWrapped.activeIsLast,
    `效率面板 Shift+Tab 应回绕至最后一个控件，实际: ${JSON.stringify(drawerShiftWrapped.active)}，期望: ${JSON.stringify(drawerShiftWrapped.last)}`,
  );

  // Tab wraps from last back to first
  await t.page.keyboard.press('Tab');
  const drawerTabWrapped = await inspectContainerFocus(t.page, '[data-testid="productivity-drawer"]');
  t.assert(drawerTabWrapped.activeInside, '效率面板 Tab 回绕后焦点不得离开抽屉');
  t.assert(
    drawerTabWrapped.activeIsFirst && drawerTabWrapped.active?.ariaLabel === '关闭效率面板',
    `效率面板 Tab 应回绕至首个控件，实际: ${JSON.stringify(drawerTabWrapped.active)}`,
  );

  await t.shot('01-productivity-drawer-focus-trap');

  // Open CommandPalette over ProductivityDrawer -> drawer trap pauses without stealing focus
  await t.page.keyboard.press('Control+k');
  const commandPalette = t.page.getByTestId('command-palette');
  await commandPalette.waitFor({ state: 'visible' });
  const paletteFocused = await t.page.evaluate(
    () => document.activeElement?.getAttribute('data-testid') === 'command-palette-input',
  );
  t.assert(paletteFocused, '在效率面板之上打开命令面板后焦点应落在命令输入框');

  // Escape closes CommandPalette while keeping ProductivityDrawer open
  await t.page.keyboard.press('Escape');
  await commandPalette.waitFor({ state: 'hidden' });
  await productivityDrawer.waitFor({ state: 'visible' });
  const drawerResumed = await inspectContainerFocus(t.page, '[data-testid="productivity-drawer"]');
  t.assert(
    drawerResumed.activeInside,
    `关闭命令面板后焦点应回到效率面板内部，实际: ${JSON.stringify(drawerResumed.active)}`,
  );

  // Escape closes ProductivityDrawer and restores focus to productivity-trigger
  await t.page.keyboard.press('Escape');
  await productivityDrawer.waitFor({ state: 'hidden' });
  const restoredToProductivityTrigger = await t.page.evaluate(
    () => document.activeElement?.getAttribute('data-testid') === 'productivity-trigger',
  );
  t.assert(restoredToProductivityTrigger, '按 Escape 关闭效率面板后焦点应恢复到 productivity-trigger');

  // =========================================================================
  // Part 2: ShortcutFolderPanel ARIA (normal & rename modes), Tab/Shift+Tab trap,
  //         nested AddShortcutModal pause, and focus restoration to folder trigger
  // =========================================================================
  const folderTrigger = t.page.locator('[data-folder-origin-id="folder-1"]');
  const folderPanel = t.page.locator('[data-folder-panel]');

  await folderTrigger.click();
  await folderPanel.waitFor({ state: 'visible' });

  const folderAttrs = await t.page.evaluate(() => {
    const panel = document.querySelector('[data-folder-panel]');
    const title = panel?.querySelector('#shortcut-folder-panel-title');
    const closeBtn = panel?.querySelector('button[aria-label="关闭文件夹"]');
    return {
      role: panel?.getAttribute('role') ?? null,
      ariaModal: panel?.getAttribute('aria-modal') ?? null,
      ariaLabelledBy: panel?.getAttribute('aria-labelledby') ?? null,
      tabIndex: panel?.getAttribute('tabindex') ?? null,
      titleText: title?.textContent?.trim() ?? null,
      hasCloseAriaLabel: Boolean(closeBtn),
    };
  });
  t.assert(folderAttrs.role === 'dialog', `folder panel role 应为 dialog，实际: ${folderAttrs.role}`);
  t.assert(folderAttrs.ariaModal === 'true', `folder panel aria-modal 应为 true，实际: ${folderAttrs.ariaModal}`);
  t.assert(
    folderAttrs.ariaLabelledBy === 'shortcut-folder-panel-title',
    `folder panel aria-labelledby 应为 shortcut-folder-panel-title，实际: ${folderAttrs.ariaLabelledBy}`,
  );
  t.assert(folderAttrs.tabIndex === '-1', `folder panel tabindex 应为 -1，实际: ${folderAttrs.tabIndex}`);
  t.assert(folderAttrs.titleText === '研发工具', `folder panel 标题文本应为 研发工具，实际: ${folderAttrs.titleText}`);
  t.assert(folderAttrs.hasCloseAriaLabel, '文件夹关闭按钮应声明 aria-label="关闭文件夹"');

  const folderInitial = await inspectContainerFocus(t.page, '[data-folder-panel]');
  t.assert(folderInitial.activeInside, `打开文件夹后焦点应在面板内部，实际: ${JSON.stringify(folderInitial.active)}`);
  t.assert(
    folderInitial.activeIsFirst && folderInitial.active?.ariaLabel === '关闭文件夹',
    `文件夹初始焦点应落在关闭按钮，实际: ${JSON.stringify(folderInitial.active)}`,
  );

  // Shift+Tab wraps from first to last inside folder panel
  await t.page.keyboard.press('Shift+Tab');
  const folderShiftWrapped = await inspectContainerFocus(t.page, '[data-folder-panel]');
  t.assert(folderShiftWrapped.activeInside, '文件夹 Shift+Tab 回绕后焦点不得离开面板');
  t.assert(
    folderShiftWrapped.activeIsLast,
    `文件夹 Shift+Tab 应回绕至最后一个控件，实际: ${JSON.stringify(folderShiftWrapped.active)}，期望: ${JSON.stringify(folderShiftWrapped.last)}`,
  );

  // Tab wraps from last back to first inside folder panel
  await t.page.keyboard.press('Tab');
  const folderTabWrapped = await inspectContainerFocus(t.page, '[data-folder-panel]');
  t.assert(folderTabWrapped.activeInside, '文件夹 Tab 回绕后焦点不得离开面板');
  t.assert(
    folderTabWrapped.activeIsFirst && folderTabWrapped.active?.ariaLabel === '关闭文件夹',
    `文件夹 Tab 应回绕至首个控件，实际: ${JSON.stringify(folderTabWrapped.active)}`,
  );

  await t.shot('02-shortcut-folder-focus-trap');

  // Inline rename mode preserves auto-focus AND keeps #shortcut-folder-panel-title populated
  await folderPanel.getByTestId('folder-title-button').click();
  await folderPanel.getByTestId('folder-title-input').waitFor({ state: 'visible' });
  const renameCheck = await t.page.evaluate(() => {
    const input = document.querySelector('[data-testid="folder-title-input"]');
    const title = document.querySelector('#shortcut-folder-panel-title');
    return {
      inputFocused: document.activeElement === input,
      titleText: title?.textContent?.trim() ?? null,
    };
  });
  t.assert(renameCheck.inputFocused, '点击文件夹标题重命名后应自动聚焦标题输入框');
  t.assert(renameCheck.titleText === '研发工具', `重命名态仍应保留非空标题文本，实际: ${renameCheck.titleText}`);

  // Escape cancels rename without closing folder
  await t.page.keyboard.press('Escape');
  await folderPanel.getByTestId('folder-title-button').waitFor({ state: 'visible' });

  // Open nested AddShortcutModal from inside folder panel -> folder trap pauses
  await folderPanel.getByTestId('folder-add-shortcut').click();
  const addModal = t.page.locator('[role="dialog"]:not([data-folder-panel])');
  await addModal.waitFor({ state: 'visible' });

  const urlInput = addModal.getByPlaceholder('例如: bilibili.com');
  await urlInput.focus();
  await t.page.keyboard.press('Tab');
  const focusStayedInAddModal = await t.page.evaluate(() => {
    const modal = document.querySelector('[role="dialog"]:not([data-folder-panel])');
    const folder = document.querySelector('[data-folder-panel]');
    const active = document.activeElement;
    return {
      inModal: Boolean(modal && active && modal.contains(active)),
      inFolder: Boolean(folder && active && folder.contains(active)),
    };
  });
  t.assert(
    focusStayedInAddModal.inModal && !focusStayedInAddModal.inFolder,
    `嵌套打开 AddShortcutModal 时 Tab 不应被文件夹面板劫持，实际: ${JSON.stringify(focusStayedInAddModal)}`,
  );

  // Escape closes AddShortcutModal while keeping folder open and returning focus to folder
  await t.page.keyboard.press('Escape');
  await addModal.waitFor({ state: 'hidden' });
  await folderPanel.waitFor({ state: 'visible' });
  const folderAfterAddModal = await inspectContainerFocus(t.page, '[data-folder-panel]');
  t.assert(
    folderAfterAddModal.activeInside,
    `关闭 AddShortcutModal 后焦点应回到文件夹面板内部，实际: ${JSON.stringify(folderAfterAddModal.active)}`,
  );

  // Escape closes folder panel and restores focus to [data-folder-origin-id="folder-1"]
  await t.page.keyboard.press('Escape');
  await folderPanel.waitFor({ state: 'hidden' });
  const restoredToFolderTrigger = await t.page.evaluate(() => {
    const trigger = document.querySelector('[data-folder-origin-id="folder-1"]');
    return {
      matchesTrigger: Boolean(trigger && document.activeElement === trigger),
      activeTag: document.activeElement?.tagName?.toLowerCase() ?? null,
      activeOriginId: document.activeElement?.getAttribute('data-folder-origin-id') ?? null,
    };
  });
  t.assert(
    restoredToFolderTrigger.matchesTrigger,
    `按 Escape 关闭文件夹后焦点应恢复到 [data-folder-origin-id="folder-1"]，实际: ${JSON.stringify(restoredToFolderTrigger)}`,
  );

  t.assert(t.pageErrors.length === 0, `页面出现 pageerror: ${t.pageErrors[0]}`);
  t.assert(t.consoleErrors.length === 0, `控制台出现 error: ${t.consoleErrors[0]}`);
  t.log('overlay-focus-trap OK: ProductivityDrawer & ShortcutFolderPanel ARIA, Tab wrap, nested modal pause, focus restoration');
}
