// E2E：快捷前缀搜索与多自定义搜索引擎管理（100% 离线）。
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
    customSearchTemplate: 'https://www.google.com/search?q=%s',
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
  await t.seedStorage({ [LAYOUT_KEY]: JSON.stringify({ state: initialState, version: 5 }) });
  await t.reload();
  await t.page.setViewportSize({ width: 1280, height: 900 });
  await t.page.getByTestId('search-widget').waitFor({ state: 'visible' });

  // 1. 打开设置 -> 搜索分栏，添加自定义引擎并验证 XSS 拦截
  await t.page.locator('button[title="Settings"]').click();
  await t.page.getByTestId('settings-drawer').waitFor({ state: 'visible' });
  await t.page.getByTestId('settings-tab-search').click();
  await t.page.getByTestId('settings-panel-search').waitFor({ state: 'visible' });

  await t.page.getByTestId('custom-engine-add-button').click();
  await t.page.getByTestId('custom-engine-name-input').fill('GitHub');
  await t.page.getByTestId('custom-engine-keyword-input').fill('gh');
  await t.page.getByTestId('custom-engine-template-input').fill('javascript:alert(%s)');
  await t.page.getByTestId('custom-engine-save').click();

  const errorText = await t.page.getByTestId('custom-engine-error').textContent();
  t.assert(
    errorText?.includes('http://') && errorText?.includes('%s'),
    `预期拦截 javascript: 模板，实际提示: ${errorText}`,
  );

  // 填入合法模板并保存
  await t.page.getByTestId('custom-engine-template-input').fill('https://github.com/search?q=%s');
  await t.page.getByTestId('custom-engine-save').click();
  await t.page.getByTestId('custom-engine-list').waitFor({ state: 'visible' });
  await t.shot('01-search-tab-custom-engines');

  // 关闭设置并刷新页面，验证持久化
  await t.page.keyboard.press('Escape');
  await t.page.getByTestId('settings-drawer').waitFor({ state: 'hidden' });
  await t.reload();
  await t.page.setViewportSize({ width: 1280, height: 900 });
  await t.page.getByTestId('search-widget').waitFor({ state: 'visible' });

  // 2. SearchWidget：内置前缀 !b 临时搜索 Bing
  const searchInput = t.page.locator('[data-search-input]');
  await searchInput.fill('!b hello world');
  const bingBadge = t.page.getByTestId('search-prefix-badge');
  await bingBadge.waitFor({ state: 'visible' });
  t.assert(
    (await bingBadge.textContent())?.includes('Bing'),
    `预期显示 Bing 徽章，实际: ${await bingBadge.textContent()}`,
  );
  await searchInput.press('Enter');

  // 3. SearchWidget：自定义前缀 gh 搜索 GitHub
  await searchInput.fill('gh react');
  const ghBadge = t.page.getByTestId('search-prefix-badge');
  await ghBadge.waitFor({ state: 'visible' });
  t.assert(
    (await ghBadge.textContent())?.includes('GitHub'),
    `预期显示 GitHub 徽章，实际: ${await ghBadge.textContent()}`,
  );
  await t.shot('02-search-widget-prefix-badge');
  await searchInput.press('Enter');

  // 4. CommandPalette：自定义前缀 gh 与内置前缀 !ddg
  await t.page.keyboard.press('Control+k');
  await t.page.getByTestId('command-palette').waitFor({ state: 'visible' });
  const paletteInput = t.page.getByTestId('command-palette-input');
  await paletteInput.fill('gh typescript');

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

  // 5. 验证打开的 URL 与默认搜索引擎未被修改
  const opened = await t.page.evaluate(() => window.__openedUrls);
  t.log('OPENED URLS', JSON.stringify(opened));
  t.assert(
    opened.includes('https://www.bing.com/search?q=hello%20world'),
    `缺少 Bing 搜索 URL: ${JSON.stringify(opened)}`,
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
