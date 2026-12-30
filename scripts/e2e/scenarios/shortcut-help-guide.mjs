// 离线 E2E：快捷键指南弹窗（? 快捷键、Escape/背景关闭与焦点恢复、输入框防误触、工具栏/工作区提示、自定义搜索前缀、命令面板与设置抽屉入口）。
const LAYOUT_KEY = 'shining-layout-storage';

export default async function shortcutHelpGuide(t) {
  // 1. Clean initial canvas: no onboarding modal, no shortcut help modal, no extra top-bar icon
  await t.reload();
  await t.page.getByTestId('top-toolbar').waitFor({ state: 'visible' });
  t.assert(
    (await t.page.getByTestId('shortcut-help-modal').count()) === 0,
    '默认新标签页不应自动弹出快捷键指南',
  );
  const toolbarButtonCount = await t.page.locator('[data-testid="top-toolbar"] button').count();
  t.assert(
    toolbarButtonCount === 5,
    `顶部工具栏应保持 5 个既有图标，不新增额外按钮，实测: ${toolbarButtonCount}`,
  );

  // 2. Seed multi-page workspace + custom search engine + offline color wallpaper
  await t.page.evaluate(async (storageKey) => {
    const stored = await chrome.storage.local.get(storageKey);
    const raw = stored[storageKey];
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (!parsed?.state) return;

    const page0 = Array.isArray(parsed.state.pages?.[0]) ? parsed.state.pages[0] : [];
    parsed.state.pages = [
      page0,
      [
        {
          i: 'sc-github',
          x: 2,
          y: 2,
          w: 1,
          h: 1,
          type: 'shortcut',
          data: { title: 'GitHub', url: 'https://github.com', iconMode: 'letter' },
        },
      ],
    ];
    parsed.state.pageMeta = [{ name: '主页' }, { name: '开发' }];
    parsed.state.wallpaper = {
      ...parsed.state.wallpaper,
      source: 'color',
      colorId: 'mist',
      rotation: 'manual',
      paused: true,
    };
    parsed.state.general = {
      ...parsed.state.general,
      customSearchEngines: [
        {
          id: 'engine-gh',
          name: 'GitHub',
          keyword: 'gh',
          template: 'https://github.com/search?q=%s',
        },
      ],
    };

    await chrome.storage.local.set({
      [storageKey]: typeof raw === 'string' ? JSON.stringify(parsed) : parsed,
    });
  }, LAYOUT_KEY);

  t.consoleErrors.length = 0;
  await t.reload();
  await t.page.getByTestId('top-toolbar').waitFor({ state: 'visible' });
  await t.page.getByTestId('workspace-tab-0').waitFor({ state: 'visible' });

  // 3. Verify platform-aware tooltips & aria-labels on toolbar triggers and workspace tabs
  const checkHint = async (testId, expectedOptions, label) => {
    const el = t.page.getByTestId(testId);
    const title = await el.getAttribute('title');
    const ariaLabel = await el.getAttribute('aria-label');
    t.assert(
      expectedOptions.includes(title),
      `${label} title 不符合预期，实测: ${title}`,
    );
    t.assert(
      ariaLabel && expectedOptions.some((opt) => ariaLabel.includes(opt)),
      `${label} aria-label 不符合预期，实测: ${ariaLabel}`,
    );
  };

  await checkHint('command-palette-trigger', ['命令面板 (⌘K)', '命令面板 (Ctrl+K)'], '命令面板按钮');
  await checkHint('zen-mode-trigger', ['纯净壁纸 (⌥Z)', '纯净壁纸 (Alt+Z)'], '纯净壁纸按钮');
  await checkHint('productivity-trigger', ['效率面板 (⌥P)', '效率面板 (Alt+P)'], '效率面板按钮');
  await checkHint('settings-trigger', ['设置 (⌘,)', '设置 (Ctrl+,)'], '设置按钮');
  await checkHint('workspace-tab-0', ['主页 (⌥1)', '主页 (Alt+1)'], '工作区页签 1');
  await checkHint('workspace-tab-1', ['开发 (⌥2)', '开发 (Alt+2)'], '工作区页签 2');

  // 4. Focus a button, press ? to open modal, verify groups, custom prefix, and focus trap
  const settingsTrigger = t.page.getByTestId('settings-trigger');
  await settingsTrigger.focus();
  await t.page.keyboard.press('Shift+Slash');

  const modal = t.page.getByTestId('shortcut-help-modal');
  await modal.waitFor({ state: 'visible' });

  const modalInfo = await t.page.evaluate(() => {
    const dialog = document.querySelector('[data-testid="shortcut-help-modal"]');
    const active = document.activeElement;
    return {
      role: dialog?.getAttribute('role'),
      ariaModal: dialog?.getAttribute('aria-modal'),
      ariaLabelledBy: dialog?.getAttribute('aria-labelledby'),
      activeInsideDialog: Boolean(dialog && active && dialog.contains(active)),
      text: dialog?.textContent ?? '',
    };
  });
  t.assert(modalInfo.role === 'dialog', `role 应为 dialog，实测: ${modalInfo.role}`);
  t.assert(modalInfo.ariaModal === 'true', `aria-modal 应为 true，实测: ${modalInfo.ariaModal}`);
  t.assert(Boolean(modalInfo.ariaLabelledBy), 'aria-labelledby 应存在');
  t.assert(modalInfo.activeInsideDialog, '打开快捷键指南后焦点应落在弹窗内');
  for (const expectedText of [
    '全局控制',
    '工作区导航',
    '命令面板语法',
    'todo 事项',
    '待办 事项',
    'focus 目标',
    '专注 目标',
    '!g',
    '!ddg',
    '!gh',
    'GitHub',
  ]) {
    t.assert(
      modalInfo.text.includes(expectedText),
      `快捷键指南缺少预期内容「${expectedText}」`,
    );
  }
  await t.shot('01-shortcut-help-light');

  // 5. Escape closes modal and restores focus to settings-trigger
  await t.page.keyboard.press('Escape');
  await modal.waitFor({ state: 'hidden' });
  const focusRestored = await t.page.evaluate(() => {
    const trigger = document.querySelector('[data-testid="settings-trigger"]');
    return Boolean(trigger && document.activeElement === trigger);
  });
  t.assert(focusRestored, '按 Escape 关闭快捷键指南后焦点应恢复到原聚焦元素');

  // 6. Pressing ? opens and pressing ? again toggles it closed
  await t.page.keyboard.press('Shift+Slash');
  await modal.waitFor({ state: 'visible' });
  await t.page.keyboard.press('Shift+Slash');
  await modal.waitFor({ state: 'hidden' });

  // 7. Typing ? inside search input inserts '?' and does NOT open modal
  const searchInput = t.page.locator('[data-search-input]');
  await searchInput.waitFor({ state: 'visible' });
  await searchInput.click();
  await t.page.keyboard.type('why?');
  t.assert(
    (await searchInput.inputValue()) === 'why?',
    `搜索框应正常输入问号，实测: ${await searchInput.inputValue()}`,
  );
  t.assert(
    (await modal.count()) === 0,
    '搜索框聚焦时输入 ? 不应打开快捷键指南',
  );
  await searchInput.fill('');
  await t.page.evaluate(() => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  });

  // 8. Launch from CommandPalette search ('快捷键')
  await t.page.keyboard.press('Control+k');
  const palette = t.page.getByTestId('command-palette');
  await palette.waitFor({ state: 'visible' });
  await t.shot('02-command-palette-footer');
  await t.page.getByTestId('command-palette-input').fill('快捷键');
  await t.page.getByTestId('palette-item-command:open-shortcut-help').waitFor({ state: 'visible' });
  await t.page.keyboard.press('Enter');
  await palette.waitFor({ state: 'hidden' });
  await modal.waitFor({ state: 'visible' });
  await t.page.keyboard.press('Escape');
  await modal.waitFor({ state: 'hidden' });

  // 9. Launch from CommandPalette footer cue
  await t.page.keyboard.press('Control+k');
  await palette.waitFor({ state: 'visible' });
  await t.page.getByTestId('palette-shortcut-help-trigger').click();
  await palette.waitFor({ state: 'hidden' });
  await modal.waitFor({ state: 'visible' });
  await t.page.keyboard.press('Escape');
  await modal.waitFor({ state: 'hidden' });

  // 10. Launch from SettingsPanel footer trigger
  await settingsTrigger.click();
  const settingsDrawer = t.page.getByTestId('settings-drawer');
  await settingsDrawer.waitFor({ state: 'visible' });
  await t.shot('03-settings-footer');
  await t.page.getByTestId('settings-shortcut-help-trigger').click();
  await settingsDrawer.waitFor({ state: 'hidden' });
  await modal.waitFor({ state: 'visible' });

  // 11. Switch to real dark theme (midnight color wallpaper) and verify contrast + scrolled syntax section
  await t.page.keyboard.press('Escape');
  await modal.waitFor({ state: 'hidden' });

  await t.page.evaluate(async (storageKey) => {
    const stored = await chrome.storage.local.get(storageKey);
    const raw = stored[storageKey];
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (!parsed?.state) return;
    parsed.state.wallpaper = {
      ...parsed.state.wallpaper,
      source: 'color',
      colorId: 'midnight',
    };
    await chrome.storage.local.set({
      [storageKey]: typeof raw === 'string' ? JSON.stringify(parsed) : parsed,
    });
  }, LAYOUT_KEY);
  await t.reload();
  await t.page.getByTestId('top-toolbar').waitFor({ state: 'visible' });
  await t.page.keyboard.press('Shift+Slash');
  await modal.waitFor({ state: 'visible' });
  await t.page.evaluate(() => {
    const body = document.querySelector('[data-testid="shortcut-help-body"]');
    if (body) body.scrollTop = body.scrollHeight;
  });
  await t.page.waitForTimeout(100);
  await t.shot('04-shortcut-help-dark-syntax');
  await t.page.keyboard.press('Escape');
  await modal.waitFor({ state: 'hidden' });

  t.assert(t.pageErrors.length === 0, `页面出现 pageerror: ${t.pageErrors[0]}`);
  t.assert(t.consoleErrors.length === 0, `控制台出现 error: ${t.consoleErrors[0]}`);
  t.log('shortcut-help-guide OK');
}
