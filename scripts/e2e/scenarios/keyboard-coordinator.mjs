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

  // 3. Edit mode: WidgetContainer appearance popover outside-click & Escape, AddWidgetMenu Escape, Escape exits edit mode
  await t.page.locator('button[title="Edit Layout"]').click();
  await t.page.locator('button[title="Done"]').waitFor({ state: 'visible' });

  const clockWidget = t.page.locator('[data-widget-id="clock-1"]');
  await clockWidget.getByTestId('widget-appearance').click();
  const appearanceMenu = clockWidget.getByTestId('widget-appearance-menu');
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
  await t.page.locator('button[title="Done"]').waitFor({ state: 'visible' });

  // AddWidgetMenu closes on Escape without leaving edit mode
  await t.page.getByRole('button', { name: '添加', exact: true }).click();
  const addMenu = t.page.getByTestId('add-widget-menu');
  await addMenu.waitFor({ state: 'visible' });
  await t.page.keyboard.press('Escape');
  await addMenu.waitFor({ state: 'hidden' });
  await t.page.locator('button[title="Done"]').waitFor({ state: 'visible' });

  // 4. ShortcutFolderPanel rename Escape reverts/blurs without closing folder; 2nd Escape closes folder; 3rd exits edit mode
  await t.page.locator('[data-widget-id="folder-1"]').click();
  const folderPanel = t.page.locator('[data-folder-panel]');
  await folderPanel.waitFor({ state: 'visible' });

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
  await t.page.locator('button[title="Done"]').waitFor({ state: 'visible' });

  // 3rd Escape exits edit mode
  await t.page.keyboard.press('Escape');
  await t.page.locator('button[title="Edit Layout"]').waitFor({ state: 'visible' });

  t.assert(t.pageErrors.length === 0, `页面出现 pageerror: ${t.pageErrors[0]}`);
}
