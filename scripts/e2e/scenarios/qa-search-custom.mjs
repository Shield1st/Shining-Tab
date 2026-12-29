// QA：自定义搜索引擎的未配置引导与模板生效。
const LAYOUT_KEY = 'shining-layout-storage';

const state = {
  pages: [[{ i: 'search', x: 0, y: 0, w: 6, h: 1, type: 'search', pinned: true }]],
  currentPage: 0,
  general: { searchEngine: 'custom', customSearchTemplate: '', openInNewTab: true },
  wallpaper: {
    source: 'color', rotation: 'manual', bingMarket: 'zh-CN', unsplashKey: '', unsplashTopic: 'wallpapers',
    unsplashCustom: '', unsplashOrder: 'popular', wallhavenTopic: 'landscape', wallhavenCustom: '',
    wallhavenRange: '1M', colorId: 'mist', customColor: '', dim: 15, blur: 0,
  },
  appearance: { labelStyle: 'auto', showLabels: true, iconSize: 'md' },
  widgets: {
    clock: { hour24: true, showSeconds: false, showLunar: true },
    weather: { locationMode: 'city', city: null },
    search: { suggest: true },
  },
};

export default async function qaSearchCustom(t) {
  await t.page.addInitScript(() => {
    window.__openedUrls = [];
    window.open = (url) => {
      window.__openedUrls.push(String(url));
      return null;
    };
  });
  await t.clearAll();
  await t.seedStorage({ [LAYOUT_KEY]: JSON.stringify({ state, version: 5 }) });
  await t.reload();
  await t.page.getByTestId('search-widget').waitFor({ state: 'visible' });

  // 未配置自定义 URL：引擎菜单显示 去设置
  await t.page.getByTestId('search-engine-button').click();
  const menu = t.page.getByTestId('search-engine-menu');
  await menu.waitFor({ state: 'visible' });
  const menuText = await menu.innerText();
  t.log('CUSTOM MENU', JSON.stringify(menuText));
  const customItem = menu.getByText(/自定义|去设置/).last();
  t.log('CUSTOM ITEM TEXT', JSON.stringify(await customItem.innerText()));
  await customItem.click();
  await t.page.waitForTimeout(500);
  const settingsVisible = await t.page.getByTestId('settings-drawer').isVisible().catch(() => false);
  const searchPanel = await t.page.getByTestId('settings-panel-search').isVisible().catch(() => false);
  t.log('AFTER CUSTOM CLICK', JSON.stringify({ settingsVisible, searchPanel }));
  await t.shot('E0-custom-goto-settings');

  if (settingsVisible) {
    const panel = t.page.getByTestId('settings-panel-search');
    const inputs = await panel.locator('input[type="text"], input:not([type])').evaluateAll((els) =>
      els.map((el) => ({ placeholder: el.placeholder, value: el.value })),
    );
    t.log('SEARCH PANEL INPUTS', JSON.stringify(inputs));
    if (settingsVisible && inputs.length) {
      const templateInput = panel.locator('input[type="text"], input:not([type])').last();
      await templateInput.fill('https://duckduckgo.com/?q=%s');
      await panel.getByTestId('search-engine-chip-custom').click();
      await t.page.keyboard.press('Escape');
      await t.page.getByTestId('settings-drawer').waitFor({ state: 'hidden' });
      const input = t.page.locator('[data-search-input]');
      await input.fill('abc def');
      await input.press('Enter');
      const opened = await t.page.evaluate(() => window.__openedUrls);
      t.log('CUSTOM OPENED', JSON.stringify(opened));
      t.assert(opened.at(-1)?.startsWith('https://duckduckgo.com/?q=abc'), `自定义模板未生效: ${opened.at(-1)}`);
    }
  }
  t.log(`pageErrors=${t.pageErrors.length} consoleErrors=${t.consoleErrors.length}`);
}
