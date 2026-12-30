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

  // 引擎菜单显示「管理引擎」入口，点击跳转至搜索设置
  await t.page.getByTestId('search-engine-button').click();
  const menu = t.page.getByTestId('search-engine-menu');
  await menu.waitFor({ state: 'visible' });
  const menuText = await menu.innerText();
  t.log('CUSTOM MENU', JSON.stringify(menuText));
  const manageItem = menu.getByTestId('search-engine-manage');
  await manageItem.click();
  await t.page.getByTestId('settings-panel-search').waitFor({ state: 'visible' });
  await t.shot('E0-custom-goto-settings');

  // 在搜索设置中添加自定义引擎并设为默认
  const panel = t.page.getByTestId('settings-panel-search');
  await panel.getByTestId('custom-engine-add-button').click();
  await panel.getByTestId('custom-engine-name-input').fill('Kagi');
  await panel.getByTestId('custom-engine-keyword-input').fill('kagi');
  await panel.getByTestId('custom-engine-template-input').fill('https://kagi.com/search?q=%s');
  await panel.getByTestId('custom-engine-save').click();
  await panel.getByRole('button', { name: 'Kagi', exact: true }).click();

  await t.page.keyboard.press('Escape');
  await t.page.getByTestId('settings-drawer').waitFor({ state: 'hidden' });
  const input = t.page.locator('[data-search-input]');
  await input.fill('abc def');
  await input.press('Enter');
  const opened = await t.page.evaluate(() => window.__openedUrls);
  t.log('CUSTOM OPENED', JSON.stringify(opened));
  t.assert(
    opened.at(-1)?.startsWith('https://kagi.com/search?q=abc'),
    `自定义引擎默认搜索未生效: ${opened.at(-1)}`,
  );
  t.log(`pageErrors=${t.pageErrors.length} consoleErrors=${t.consoleErrors.length}`);
}
