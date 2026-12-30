// E2E：统一自定义搜索引擎、常用预设、EngineMenu 选择与显式 ! 快捷前缀（100% 离线）。
const LAYOUT_KEY = 'shining-layout-storage';

const initialState = {
  pages: [
    [
      { i: 'clock', x: 7, y: 0, w: 2, h: 2, type: 'clock', pinned: true, data: { variant: 'default' } },
      { i: 'search', x: 4, y: 2, w: 8, h: 1, type: 'search', pinned: true, data: { variant: 'default' } },
    ],
  ],
  currentPage: 0,
  general: {
    searchEngine: 'google',
    activeCustomEngineId: null,
    customSearchEngines: [],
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
};

export default async function searchPrefixes(t) {
  await t.page.addInitScript(() => {
    window.__openedUrls = [];
    window.open = (url) => {
      window.__openedUrls.push(String(url));
      return null;
    };
  });

  await t.clearAll();
  await t.seedStorage({ [LAYOUT_KEY]: JSON.stringify({ state: initialState, version: 6 }) });
  await t.reload();
  await t.page.setViewportSize({ width: 1280, height: 900 });
  await t.page.getByTestId('search-widget').waitFor({ state: 'visible' });

  // 1. 打开设置 -> 搜索分栏，验证 XSS 拦截，然后通过常用预设芯片一键添加 GitHub
  await t.page.locator('button[title="Settings"]').click();
  await t.page.getByTestId('settings-drawer').waitFor({ state: 'visible' });
  await t.page.getByTestId('settings-tab-search').click();
  await t.page.getByTestId('settings-panel-search').waitFor({ state: 'visible' });

  await t.page.getByTestId('custom-engine-add-button').click();
  await t.page.getByTestId('custom-engine-presets').waitFor({ state: 'visible' });
  await t.shot('00-search-tab-presets-form');

  await t.page.getByTestId('custom-engine-name-input').fill('GitHub');
  await t.page.getByTestId('custom-engine-keyword-input').fill('gh');
  await t.page.getByTestId('custom-engine-template-input').fill('javascript:alert(%s)');
  await t.page.getByTestId('custom-engine-save').click();

  const errorText = await t.page.getByTestId('custom-engine-error').textContent();
  t.assert(
    errorText?.includes('http://') && errorText?.includes('%s'),
    `预期拦截 javascript: 模板，实际提示: ${errorText}`,
  );

  // 点击 GitHub 预设芯片并保存（两步完成）
  await t.page.getByTestId('custom-engine-preset-gh').click();
  await t.page.getByTestId('custom-engine-save').click();
  await t.page.getByTestId('custom-engine-list').waitFor({ state: 'visible' });
  await t.shot('01-search-tab-custom-engines');

  // 关闭设置并刷新页面，验证持久化
  await t.page.keyboard.press('Escape');
  await t.page.getByTestId('settings-drawer').waitFor({ state: 'hidden' });
  await t.reload();
  await t.page.setViewportSize({ width: 1280, height: 900 });
  await t.page.getByTestId('search-widget').waitFor({ state: 'visible' });

  // 2. 验证 EngineMenu 列出自定义引擎 GitHub 与「管理引擎」
  await t.page.getByTestId('search-engine-button').click();
  const engineMenu = t.page.getByTestId('search-engine-menu');
  await engineMenu.waitFor({ state: 'visible' });
  const menuText = await engineMenu.innerText();
  t.assert(menuText.includes('GitHub'), `EngineMenu 应包含自定义引擎 GitHub，实际: ${menuText}`);
  t.assert(menuText.includes('管理引擎'), `EngineMenu 应包含管理引擎入口，实际: ${menuText}`);
  await t.shot('01b-engine-menu-with-custom');

  // 从 EngineMenu 选中 GitHub 作为默认引擎并搜索
  await engineMenu.getByRole('menuitemradio', { name: /GitHub/ }).click();
  const searchInput = t.page.locator('[data-search-input]');
  await searchInput.fill('zustand');
  await searchInput.press('Enter');

  // 切回 Google 默认引擎
  await t.page.getByTestId('search-engine-button').click();
  await t.page.getByTestId('search-engine-option-google').click();

  // 3. 普通查询 "b test" 不被劫持（保持在当前默认引擎 Google，不显示前缀徽章）
  await searchInput.fill('b test');
  t.assert(
    (await t.page.getByTestId('search-prefix-badge').count()) === 0,
    '普通查询 "b test" 不应触发前缀徽章',
  );
  await searchInput.press('Enter');

  // 4. SearchWidget：显式前缀 !b test 临时搜索 Bing
  await searchInput.fill('!b test');
  const bingBadge = t.page.getByTestId('search-prefix-badge');
  await bingBadge.waitFor({ state: 'visible' });
  t.assert(
    (await bingBadge.textContent())?.includes('Bing'),
    `预期显示 Bing 徽章，实际: ${await bingBadge.textContent()}`,
  );
  await searchInput.press('Enter');

  // 5. SearchWidget：输入 !gh 后按 Tab 激活可移除徽章并搜索 GitHub
  await searchInput.fill('!gh');
  await searchInput.press('Tab');
  const ghBadge = t.page.getByTestId('search-prefix-badge');
  await ghBadge.waitFor({ state: 'visible' });
  t.assert(
    (await ghBadge.textContent())?.includes('GitHub'),
    `预期 Tab 激活 GitHub 徽章，实际: ${await ghBadge.textContent()}`,
  );
  await searchInput.fill('!gh react');
  await t.shot('02-search-widget-prefix-badge');
  await searchInput.press('Enter');

  // 6. CommandPalette：显式前缀 !gh 与 !ddg，且普通查询 "g major" 不被劫持
  await t.page.keyboard.press('Control+k');
  await t.page.getByTestId('command-palette').waitFor({ state: 'visible' });
  const paletteInput = t.page.getByTestId('command-palette-input');
  await paletteInput.fill('g major');
  const bareFallbackText = await t.page.getByTestId('palette-item-web-fallback').textContent();
  t.assert(
    bareFallbackText?.includes('使用 Google 搜索「g major」'),
    `普通查询 "g major" 不应被劫持，实际: ${bareFallbackText}`,
  );

  await paletteInput.fill('!gh typescript');
  const paletteFallback = t.page.getByTestId('palette-item-web-fallback');
  await paletteFallback.waitFor({ state: 'visible' });
  const paletteText = await paletteFallback.textContent();
  t.assert(
    paletteText?.includes('使用 GitHub 搜索「typescript」'),
    `预期命令面板显示 GitHub 搜索项，实际: ${paletteText}`,
  );
  const paletteBadge = await t.page.getByTestId('palette-engine-badge').textContent();
  t.assert(paletteBadge === 'GitHub', `预期命令面板徽章为 GitHub，实际: ${paletteBadge}`);
  await t.shot('03-command-palette-prefix');
  await t.page.keyboard.press('Enter');
  await t.page.getByTestId('command-palette').waitFor({ state: 'hidden' });

  await t.page.keyboard.press('Control+k');
  await t.page.getByTestId('command-palette').waitFor({ state: 'visible' });
  await t.page.getByTestId('command-palette-input').fill('!ddg privacy');
  await t.page.getByTestId('palette-item-web-fallback').waitFor({ state: 'visible' });
  await t.page.keyboard.press('Enter');
  await t.page.getByTestId('command-palette').waitFor({ state: 'hidden' });

  // 7. 验证打开的 URL 与默认搜索引擎未被临时前缀修改
  const opened = await t.page.evaluate(() => window.__openedUrls);
  t.log('OPENED URLS', JSON.stringify(opened));
  t.assert(
    opened.includes('https://github.com/search?q=zustand'),
    `缺少 EngineMenu 选中 GitHub 的默认搜索 URL: ${JSON.stringify(opened)}`,
  );
  t.assert(
    opened.includes('https://www.google.com/search?q=b%20test'),
    `普通查询 "b test" 应在默认引擎 Google 搜索: ${JSON.stringify(opened)}`,
  );
  t.assert(
    opened.includes('https://www.bing.com/search?q=test'),
    `缺少 !b test 的 Bing 搜索 URL: ${JSON.stringify(opened)}`,
  );
  t.assert(
    opened.includes('https://github.com/search?q=react'),
    `缺少 SearchWidget GitHub 搜索 URL: ${JSON.stringify(opened)}`,
  );
  t.assert(
    opened.includes('https://github.com/search?q=typescript'),
    `缺少 CommandPalette GitHub 搜索 URL: ${JSON.stringify(opened)}`,
  );
  t.assert(
    opened.includes('https://duckduckgo.com/?q=privacy'),
    `缺少 CommandPalette DuckDuckGo 搜索 URL: ${JSON.stringify(opened)}`,
  );

  const persistedEngine = await t.page.evaluate(async () => {
    const stored = await chrome.storage.local.get('shining-layout-storage');
    const raw = stored['shining-layout-storage'];
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
    return parsed?.state?.general?.searchEngine;
  });
  t.assert(
    persistedEngine === 'google',
    `全局默认搜索引擎应保持 google，实际: ${persistedEngine}`,
  );
  t.assert(t.pageErrors.length === 0, `存在未捕获页面错误: ${t.pageErrors.length}`);
}
