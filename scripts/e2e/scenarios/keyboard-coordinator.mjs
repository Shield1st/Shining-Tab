// 离线 E2E：全局键盘导航（ArrowLeft/Right、Alt+1..5、Ctrl+,）、分层 Escape 协调器、文件夹重命名 Escape、组件外观弹窗与滚轮防误翻页。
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

export default async function keyboardCoordinator(t) {
  await t.page.setViewportSize({ width: 1280, height: 800 });

  const page0 = [
    { i: 'clock-1', x: 0, y: 0, w: 2, h: 2, type: 'clock', pinned: true, data: { variant: 'default' } },
    { i: 'search-1', x: 4, y: 0, w: 8, h: 1, type: 'search', pinned: true, data: { variant: 'default' } },
    {
      i: 'folder-1',
      x: 2,
      y: 2,
      w: 1,
      h: 1,
      type: 'folder',
      data: {
        title: '工作区',
        items: [
          { id: 'sc-1', title: 'GitHub', url: 'https://github.com', iconMode: 'letter' },
          { id: 'sc-2', title: 'Linear', url: 'https://linear.app', iconMode: 'letter' },
        ],
      },
    },
  ];
  const page1 = [
    {
      i: 'sc-p2',
      x: 2,
      y: 2,
      w: 1,
      h: 1,
      type: 'shortcut',
      data: { title: 'Page2Item', url: 'https://p2.test', iconMode: 'letter' },
    },
  ];
  const page2 = [
    {
      i: 'sc-p3',
      x: 2,
      y: 2,
      w: 1,
      h: 1,
      type: 'shortcut',
      data: { title: 'Page3Item', url: 'https://p3.test', iconMode: 'letter' },
    },
  ];

  await t.clearAll();
  await t.seedStorage({
    [LAYOUT_KEY]: JSON.stringify({ state: makeState([page0, page1, page2], 0), version: 5 }),
  });
  await t.reload();

  const pageIndicator = t.page.locator('.fixed.bottom-8');
  await pageIndicator.getByText('1 / 3').waitFor({ state: 'visible' });

  // 1. ArrowRight / ArrowLeft / Alt+1..3 navigation
  await t.page.keyboard.press('ArrowRight');
  await pageIndicator.getByText('2 / 3').waitFor({ state: 'visible' });

  await t.page.keyboard.press('Alt+3');
  await pageIndicator.getByText('3 / 3').waitFor({ state: 'visible' });

  await t.page.keyboard.press('Alt+1');
  await pageIndicator.getByText('1 / 3').waitFor({ state: 'visible' });

  // 2. Ctrl+, toggles SettingsPanel; wheel inside SettingsPanel never flips background page
  await t.page.keyboard.press('Control+,');
  const settingsDrawer = t.page.getByTestId('settings-drawer');
  await settingsDrawer.waitFor({ state: 'visible' });
  await t.shot('01-settings-opened-via-shortcut');

  const settingsBox = await settingsDrawer.boundingBox();
  t.assert(settingsBox !== null, '设置抽屉应可见');
  await t.page.mouse.move(settingsBox.x + settingsBox.width / 2, settingsBox.y + settingsBox.height / 2);
  await t.page.mouse.wheel(0, 240);
  await t.page.waitForTimeout(150);
  await pageIndicator.getByText('1 / 3').waitFor({ state: 'visible' });

  // ArrowRight while SettingsPanel is open must not flip page
  await t.page.keyboard.press('ArrowRight');
  await t.page.waitForTimeout(100);
  await pageIndicator.getByText('1 / 3').waitFor({ state: 'visible' });

  // Escape closes SettingsPanel
  await t.page.keyboard.press('Escape');
  await settingsDrawer.waitFor({ state: 'hidden' });

  // 2b. Dual-drawer switching (SettingsPanel <-> ProductivityDrawer) & self-toggle
  const productivityDrawer = t.page.getByTestId('productivity-drawer');
  await t.page.keyboard.press('Control+,');
  await settingsDrawer.waitFor({ state: 'visible' });

  await t.page.keyboard.press('Alt+p');
  await settingsDrawer.waitFor({ state: 'hidden' });
  await productivityDrawer.waitFor({ state: 'visible' });

  await t.page.keyboard.press('Control+,');
  await productivityDrawer.waitFor({ state: 'hidden' });
  await settingsDrawer.waitFor({ state: 'visible' });

  // Self-toggle closes SettingsPanel
  await t.page.keyboard.press('Control+,');
  await settingsDrawer.waitFor({ state: 'hidden' });

  // Self-toggle opens and closes ProductivityDrawer
  await t.page.keyboard.press('Alt+p');
  await productivityDrawer.waitFor({ state: 'visible' });
  await t.page.keyboard.press('Alt+p');
  await productivityDrawer.waitFor({ state: 'hidden' });

  // 3. Edit mode: WidgetContainer appearance popover outside-click & Escape, AddWidgetMenu Escape, Escape exits edit mode
  await t.page.locator('button[title="编辑布局"]').click();
  await t.page.locator('button[title="完成"]').waitFor({ state: 'visible' });

  const clockWidget = t.page.locator('[data-widget-id="clock-1"]');
  await clockWidget.getByTestId('widget-appearance').click();
  const appearanceMenu = t.page.getByTestId('widget-appearance-menu');
  await appearanceMenu.waitFor({ state: 'visible' });
  await t.shot('02-widget-appearance-popover');

  // Outside click closes popover
  await t.page.mouse.click(640, 700);
  await appearanceMenu.waitFor({ state: 'hidden' });

  // Reopen popover -> Escape closes popover without leaving edit mode
  await clockWidget.getByTestId('widget-appearance').click();
  await appearanceMenu.waitFor({ state: 'visible' });
  await t.page.keyboard.press('Escape');
  await appearanceMenu.waitFor({ state: 'hidden' });
  await t.page.locator('button[title="完成"]').waitFor({ state: 'visible' });

  // AddWidgetMenu closes on Escape without leaving edit mode
  await t.page.getByRole('button', { name: '添加', exact: true }).click();
  const addMenu = t.page.getByTestId('add-widget-menu');
  await addMenu.waitFor({ state: 'visible' });
  await t.page.keyboard.press('Escape');
  await addMenu.waitFor({ state: 'hidden' });
  await t.page.locator('button[title="完成"]').waitFor({ state: 'visible' });

  // 4. ShortcutFolderPanel rename Escape reverts/blurs without closing folder; 2nd Escape closes folder; 3rd exits edit mode
  await t.page.locator('[data-widget-id="folder-1"]').click();
  const folderPanel = t.page.locator('[data-folder-panel]');
  await folderPanel.waitFor({ state: 'visible' });

  // Global drawer/palette shortcuts must be blocked while ShortcutFolderPanel is open
  const commandPalette = t.page.getByTestId('command-palette');
  await t.page.keyboard.press('Alt+p');
  await t.page.keyboard.press('Control+,');
  await t.page.keyboard.press('Control+k');
  await t.page.keyboard.press('Control+Space');
  await t.page.waitForTimeout(100);
  t.assert((await productivityDrawer.count()) === 0, '文件夹面板打开时 Alt+P 不应打开效率面板');
  t.assert((await settingsDrawer.count()) === 0, '文件夹面板打开时 Ctrl+, 不应打开设置面板');
  t.assert((await commandPalette.count()) === 0, '文件夹面板打开时 Ctrl+K / Ctrl+Space 不应打开命令面板');
  t.assert(await folderPanel.isVisible(), '被拦截的快捷键不应关闭文件夹面板');

  // Wheel inside ShortcutFolderPanel never flips background page
  const folderBox = await folderPanel.boundingBox();
  t.assert(folderBox !== null, '文件夹面板应可见');
  await t.page.mouse.move(folderBox.x + folderBox.width / 2, folderBox.y + folderBox.height / 2);
  await t.page.mouse.wheel(0, 240);
  await t.page.waitForTimeout(150);
  await pageIndicator.getByText('1 / 3').waitFor({ state: 'visible' });

  const folderInput = folderPanel.locator('input');
  await folderInput.click();
  await folderInput.fill('临时标题');
  await t.page.keyboard.press('Escape');
  t.assert(await folderPanel.isVisible(), '重命名按 Escape 不应关闭整个文件夹');
  t.assert((await folderInput.inputValue()) === '工作区', `重命名按 Escape 应恢复原标题，实际: ${await folderInput.inputValue()}`);
  await t.shot('03-folder-rename-escaped');

  // 2nd Escape closes folder panel, keeping edit mode active
  await t.page.keyboard.press('Escape');
  await folderPanel.waitFor({ state: 'hidden' });
  await t.page.locator('button[title="完成"]').waitFor({ state: 'visible' });

  // 3rd Escape exits edit mode
  await t.page.keyboard.press('Escape');
  await t.page.locator('button[title="编辑布局"]').waitFor({ state: 'visible' });

  // 5. ShortcutHelpModal blocks Alt+P, Ctrl+,, Ctrl+K, Ctrl+Space and self-toggles on ?
  await t.page.keyboard.press('?');
  const shortcutHelpModal = t.page.getByTestId('shortcut-help-modal');
  await shortcutHelpModal.waitFor({ state: 'visible' });
  await t.page.keyboard.press('Alt+p');
  await t.page.keyboard.press('Control+,');
  await t.page.keyboard.press('Control+k');
  await t.page.keyboard.press('Control+Space');
  await t.page.waitForTimeout(100);
  t.assert((await productivityDrawer.count()) === 0, '快捷键说明打开时 Alt+P 不应打开效率面板');
  t.assert((await settingsDrawer.count()) === 0, '快捷键说明打开时 Ctrl+, 不应打开设置面板');
  t.assert((await commandPalette.count()) === 0, '快捷键说明打开时 Ctrl+K / Ctrl+Space 不应打开命令面板');
  await t.shot('04-shortcut-help-blocks-leaks');
  await t.page.keyboard.press('?');
  await shortcutHelpModal.waitFor({ state: 'hidden' });

  // 6. AddShortcutModal blocks Alt+P, Ctrl+,, Ctrl+K, Ctrl+Space
  await t.page.keyboard.press('Control+k');
  await commandPalette.waitFor({ state: 'visible' });
  await t.page.getByTestId('command-palette-input').fill('添加快捷方式');
  await t.page.keyboard.press('Enter');
  await commandPalette.waitFor({ state: 'hidden' });
  const addShortcutDialog = t.page.locator('[role="dialog"][aria-modal="true"]').filter({ hasText: '添加网页快捷方式' });
  await addShortcutDialog.waitFor({ state: 'visible' });

  await t.page.keyboard.press('Alt+p');
  await t.page.keyboard.press('Control+,');
  await t.page.keyboard.press('Control+k');
  await t.page.keyboard.press('Control+Space');
  await t.page.waitForTimeout(100);
  t.assert((await productivityDrawer.count()) === 0, '添加快捷方式弹窗打开时 Alt+P 不应打开效率面板');
  t.assert((await settingsDrawer.count()) === 0, '添加快捷方式弹窗打开时 Ctrl+, 不应打开设置面板');
  t.assert((await commandPalette.count()) === 0, '添加快捷方式弹窗打开时 Ctrl+K / Ctrl+Space 不应打开命令面板');
  await t.page.keyboard.press('Escape');
  await addShortcutDialog.waitFor({ state: 'hidden' });

  // 7. CommandPalette blocks Alt+P and Ctrl+, even when focus is on a palette button, and self-toggles on Ctrl+K
  await t.page.keyboard.press('Control+k');
  await commandPalette.waitFor({ state: 'visible' });
  const paletteButton = commandPalette.locator('button').first();
  if ((await paletteButton.count()) > 0) {
    await paletteButton.focus();
  }
  await t.page.keyboard.press('Alt+p');
  await t.page.keyboard.press('Control+,');
  await t.page.waitForTimeout(100);
  t.assert((await productivityDrawer.count()) === 0, '命令面板按钮聚焦时 Alt+P 不应打开效率面板');
  t.assert((await settingsDrawer.count()) === 0, '命令面板打开时 Ctrl+, 不应打开设置面板');
  t.assert(await commandPalette.isVisible(), '命令面板应保持打开状态');
  await t.page.keyboard.press('Control+k');
  await commandPalette.waitFor({ state: 'hidden' });

  // 8. Zen mode blocks Alt+P, Ctrl+,, Ctrl+K, Ctrl+Space and exits cleanly on Alt+Z
  await t.page.keyboard.press('Alt+z');
  const zenHeroClock = t.page.getByTestId('zen-hero-clock');
  await zenHeroClock.waitFor({ state: 'visible' });
  await t.page.keyboard.press('Alt+p');
  await t.page.keyboard.press('Control+,');
  await t.page.keyboard.press('Control+k');
  await t.page.keyboard.press('Control+Space');
  await t.page.waitForTimeout(100);
  t.assert((await productivityDrawer.count()) === 0, '纯净壁纸模式下 Alt+P 不应打开效率面板');
  t.assert((await settingsDrawer.count()) === 0, '纯净壁纸模式下 Ctrl+, 不应打开设置面板');
  t.assert((await commandPalette.count()) === 0, '纯净壁纸模式下 Ctrl+K / Ctrl+Space 不应打开命令面板');
  await t.shot('05-zen-mode-blocks-shortcuts');
  await t.page.keyboard.press('Alt+z');
  await zenHeroClock.waitFor({ state: 'hidden' });

  t.assert(t.pageErrors.length === 0, `页面出现 pageerror: ${t.pageErrors[0]}`);
}
