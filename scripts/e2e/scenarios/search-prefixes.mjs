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

  const openSearchSettings = async () => {
    await t.page.locator('[data-testid="settings-trigger"]').click();
    await t.page.getByTestId('settings-drawer').waitFor({ state: 'visible' });
    await t.page.getByTestId('settings-tab-search').click();
    await t.page.getByTestId('settings-panel-search').waitFor({ state: 'visible' });
  };

  const closeSettings = async () => {
    await t.page.keyboard.press('Escape');
    await t.page.getByTestId('settings-drawer').waitFor({ state: 'hidden' });
  };

  const reloadApp = async () => {
    await t.reload();
    await t.page.setViewportSize({ width: 1280, height: 900 });
    await t.page.getByTestId('search-widget').waitFor({ state: 'visible' });
  };

  const readPersistedGeneral = () =>
    t.page.evaluate(async () => {
      const stored = await chrome.storage.local.get('shining-layout-storage');
      const raw = stored['shining-layout-storage'];
      const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
      return parsed?.state?.general;
    });

  // 1. 打开设置 -> 搜索分栏，验证 XSS 拦截，然后通过常用预设芯片一键添加 GitHub
  await openSearchSettings();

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

  // 1b. 验证非法前缀与大小写不敏感重复前缀校验
  await t.page.getByTestId('custom-engine-add-button').click();
  await t.page.getByTestId('custom-engine-form').waitFor({ state: 'visible' });
  await t.page.getByTestId('custom-engine-name-input').fill('Invalid Prefix Engine');
  await t.page.getByTestId('custom-engine-keyword-input').fill('bad prefix');
  await t.page.getByTestId('custom-engine-template-input').fill('https://example.com/search?q=%s');
  await t.page.getByTestId('custom-engine-save').click();

  const invalidKeywordError = await t.page.getByTestId('custom-engine-error').textContent();
  t.assert(
    invalidKeywordError?.includes('快捷前缀仅支持') && invalidKeywordError?.includes('不能包含空格'),
    `预期拦截非法前缀 bad prefix，实际提示: ${invalidKeywordError}`,
  );

  await t.page.getByTestId('custom-engine-keyword-input').fill('GH');
  await t.page.getByTestId('custom-engine-save').click();

  const duplicateKeywordError = await t.page.getByTestId('custom-engine-error').textContent();
  t.assert(
    duplicateKeywordError?.includes('「gh」已存在'),
    `预期拦截重复前缀 GH（大小写不敏感），实际提示: ${duplicateKeywordError}`,
  );

  await t.page.getByTestId('custom-engine-cancel').click();
  await t.page.getByTestId('custom-engine-form').waitFor({ state: 'hidden' });

  // 关闭设置并刷新页面，验证持久化
  await closeSettings();
  await reloadApp();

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

  const persistedBeforeEdit = await readPersistedGeneral();
  t.assert(
    persistedBeforeEdit?.searchEngine === 'google',
    `全局默认搜索引擎应保持 google，实际: ${persistedBeforeEdit?.searchEngine}`,
  );

  // 6. 编辑自定义引擎并覆盖内置前缀 !b，刷新后验证持久化与优先路由
  await openSearchSettings();
  const ghRow = t.page.locator('[data-testid^="custom-engine-item-"]', { hasText: 'GitHub' });
  await ghRow.waitFor({ state: 'visible' });
  await ghRow.locator('[data-testid^="custom-engine-edit-"]').click();
  await t.page.getByTestId('custom-engine-form').waitFor({ state: 'visible' });

  const saveButtonText = (await t.page.getByTestId('custom-engine-save').textContent())?.trim();
  t.assert(
    saveButtonText === '保存修改',
    `编辑模式下保存按钮应显示「保存修改」，实际: ${saveButtonText}`,
  );

  await t.page.getByTestId('custom-engine-name-input').fill('My Docs');
  await t.page.getByTestId('custom-engine-keyword-input').fill('b');
  await t.page
    .getByTestId('custom-engine-template-input')
    .fill('https://docs.example.com/search?q=%s');
  await t.page.getByTestId('custom-engine-save').click();
  await t.page.getByTestId('custom-engine-form').waitFor({ state: 'hidden' });

  const editedRow = t.page.locator('[data-testid^="custom-engine-item-"]', { hasText: 'My Docs' });
  await editedRow.waitFor({ state: 'visible' });
  const editedRowText = await editedRow.textContent();
  t.assert(
    editedRowText?.includes('My Docs') &&
      editedRowText?.includes('https://docs.example.com/search?q=%s'),
    `编辑后的行内容不符合预期: ${editedRowText}`,
  );
  await t.shot('04-custom-engine-edited');

  await closeSettings();
  await reloadApp();

  // 刷新后确认编辑结果在存储与设置面板中均已持久化
  const persistedAfterEdit = await readPersistedGeneral();
  t.assert(
    persistedAfterEdit?.customSearchEngines?.length === 1 &&
      persistedAfterEdit.customSearchEngines[0].name === 'My Docs' &&
      persistedAfterEdit.customSearchEngines[0].keyword === 'b' &&
      persistedAfterEdit.customSearchEngines[0].template === 'https://docs.example.com/search?q=%s',
    `刷新后自定义引擎编辑结果未持久化: ${JSON.stringify(persistedAfterEdit?.customSearchEngines)}`,
  );

  await openSearchSettings();
  await t.page
    .locator('[data-testid^="custom-engine-item-"]', { hasText: 'My Docs' })
    .waitFor({ state: 'visible' });
  await closeSettings();

  // SearchWidget：!b hello world 应路由到自定义引擎而非内置 Bing
  await searchInput.fill('!b hello world');
  const overrideBadge = t.page.getByTestId('search-prefix-badge');
  await overrideBadge.waitFor({ state: 'visible' });
  const overrideBadgeText = await overrideBadge.textContent();
  t.assert(
    overrideBadgeText?.includes('My Docs') && !overrideBadgeText?.includes('Bing'),
    `预期自定义前缀 b 覆盖内置 Bing 徽章，实际: ${overrideBadgeText}`,
  );
  await searchInput.press('Enter');

  // CommandPalette：!b hello world 同样应路由到自定义引擎
  await t.page.keyboard.press('Control+k');
  await t.page.getByTestId('command-palette').waitFor({ state: 'visible' });
  await t.page.getByTestId('command-palette-input').fill('!b hello world');
  await paletteFallback.waitFor({ state: 'visible' });
  const overridePaletteText = await paletteFallback.textContent();
  t.assert(
    overridePaletteText?.includes('使用 My Docs 搜索「hello world」'),
    `预期命令面板显示自定义引擎 My Docs，实际: ${overridePaletteText}`,
  );
  const overridePaletteBadge = await t.page.getByTestId('palette-engine-badge').textContent();
  t.assert(
    overridePaletteBadge === 'My Docs',
    `预期命令面板徽章为 My Docs，实际: ${overridePaletteBadge}`,
  );
  await t.page.keyboard.press('Enter');
  await t.page.getByTestId('command-palette').waitFor({ state: 'hidden' });

  const openedAfterOverride = await t.page.evaluate(() => window.__openedUrls);
  t.log('OPENED URLS AFTER OVERRIDE', JSON.stringify(openedAfterOverride));
  const customOverrideCount = openedAfterOverride.filter(
    (url) => url === 'https://docs.example.com/search?q=hello%20world',
  ).length;
  t.assert(
    customOverrideCount === 2,
    `预期 SearchWidget 和 CommandPalette 均打开自定义模板 URL（共 2 次），实际: ${JSON.stringify(openedAfterOverride)}`,
  );
  t.assert(
    !openedAfterOverride.includes('https://www.bing.com/search?q=hello%20world'),
    `自定义前缀 b 覆盖生效时不应路由到内置 Bing: ${JSON.stringify(openedAfterOverride)}`,
  );

  // 7. 编辑中删除自定义引擎，验证表单关闭、列表隐藏及刷新后回退内置 Bing
  await openSearchSettings();
  const docsRow = t.page.locator('[data-testid^="custom-engine-item-"]', { hasText: 'My Docs' });
  await docsRow.waitFor({ state: 'visible' });
  await docsRow.locator('[data-testid^="custom-engine-edit-"]').click();
  await t.page.getByTestId('custom-engine-form').waitFor({ state: 'visible' });

  await docsRow.locator('[data-testid^="custom-engine-delete-"]').click();
  await docsRow.waitFor({ state: 'hidden' });
  await t.page.getByTestId('custom-engine-form').waitFor({ state: 'hidden' });
  await t.page.getByTestId('custom-engine-list').waitFor({ state: 'hidden' });
  await t.shot('05-custom-engine-deleted');

  await closeSettings();
  await reloadApp();

  const persistedAfterDelete = await readPersistedGeneral();
  t.assert(
    Array.isArray(persistedAfterDelete?.customSearchEngines) &&
      persistedAfterDelete.customSearchEngines.length === 0,
    `删除并刷新后 customSearchEngines 应为空数组，实际: ${JSON.stringify(persistedAfterDelete?.customSearchEngines)}`,
  );
  t.assert(
    persistedAfterDelete?.searchEngine === 'google',
    `删除自定义引擎后默认搜索引擎仍应保持 google，实际: ${persistedAfterDelete?.searchEngine}`,
  );

  // 验证删除后 !b 恢复路由至内置 Bing
  await searchInput.fill('!b hello world');
  const restoredBingBadge = t.page.getByTestId('search-prefix-badge');
  await restoredBingBadge.waitFor({ state: 'visible' });
  t.assert(
    (await restoredBingBadge.textContent())?.includes('Bing'),
    `删除自定义前缀 b 后应恢复显示 Bing 徽章，实际: ${await restoredBingBadge.textContent()}`,
  );
  await searchInput.press('Enter');

  const openedAfterDelete = await t.page.evaluate(() => window.__openedUrls);
  t.log('OPENED URLS AFTER DELETE', JSON.stringify(openedAfterDelete));
  t.assert(
    openedAfterDelete.includes('https://www.bing.com/search?q=hello%20world'),
    `删除自定义前缀 b 后应路由回内置 Bing: ${JSON.stringify(openedAfterDelete)}`,
  );
  t.assert(
    !openedAfterDelete.includes('https://docs.example.com/search?q=hello%20world'),
    `删除自定义前缀 b 后不应再路由到已删除模板: ${JSON.stringify(openedAfterDelete)}`,
  );

  t.assert(t.pageErrors.length === 0, `存在未捕获页面错误: ${t.pageErrors.length}`);
}
