// QA 迁移：v3→v4 设置映射与布局修复（W-18/G-06 的用户侧验证）。
const KEY = 'shining-layout-storage';

const basePages = [
  [
    { i: 'clock', x: 0, y: 0, w: 2, h: 2, type: 'clock', pinned: true },
    { i: 'search', x: 3, y: 0, w: 6, h: 1, type: 'search', pinned: true },
  ],
];

const general = { searchEngine: 'google', customSearchTemplate: 'https://www.google.com/search?q=%s', openInNewTab: true };

const cases = [
  { name: 'unsplash', wallpaper: { mode: 'unsplash', unsplashId: 'abc' }, expect: { source: 'wallhaven', wallhavenTopic: 'landscape' } },
  { name: 'preset-purple', wallpaper: { mode: 'preset', presetId: 'gradient-purple' }, expect: { source: 'color', colorId: 'aurora' } },
  { name: 'preset-mesh-dark', wallpaper: { mode: 'preset', presetId: 'mesh-dark' }, expect: { source: 'color', colorId: 'midnight' } },
  { name: 'local', wallpaper: { mode: 'local', localTimestamp: 123 }, expect: { source: 'local' } },
  { name: 'bing', wallpaper: { mode: 'bing', bingIndex: 2 }, expect: { source: 'bing' } },
];

export default async function qaMigrate(t) {
  for (const item of cases) {
    await t.clearAll();
    const v3 = {
      pages: basePages,
      currentPage: 0,
      general,
      wallpaper: { ...item.wallpaper, dim: 20, blur: 4 },
      bingCache: [{ url: 'x' }],
      unsplashCache: [{ id: 'x' }],
      unsplashHistory: ['x'],
    };
    await t.seedStorage({ [KEY]: JSON.stringify({ state: v3, version: 3 }) });
    await t.reload();
    await t.page.waitForSelector('[data-testid="settings-trigger"]');
    await t.page.waitForTimeout(400);
    const stored = await t.evalExt(async (key) => JSON.parse((await chrome.storage.local.get(key))[key]), KEY);
    const wallpaper = stored.state.wallpaper;
    t.log(`MIGRATE ${item.name}`, JSON.stringify({
      version: stored.version,
      source: wallpaper.source,
      rotation: wallpaper.rotation,
      topic: wallpaper.wallhavenTopic,
      colorId: wallpaper.colorId,
      dim: wallpaper.dim,
      blur: wallpaper.blur,
      keys: Object.keys(wallpaper),
      oldFields: ['bingCache', 'unsplashCache', 'unsplashHistory', 'mode', 'presetId', 'bingIndex', 'unsplashId', 'localTimestamp'].filter(
        (key) => key in wallpaper || key in stored.state,
      ),
      widgets: stored.state.widgets,
      appearance: stored.state.appearance,
      pages: stored.state.pages.map((page) => page.map((entry) => ({ i: entry.i, x: entry.x, y: entry.y, w: entry.w, h: entry.h }))),
    }));
    t.assert(stored.version === 6, `${item.name}: version 应为 6，实际 ${stored.version}`);
    t.assert(wallpaper.source === item.expect.source, `${item.name}: source 应为 ${item.expect.source}，实际 ${wallpaper.source}`);
    if (item.expect.wallhavenTopic) t.assert(wallpaper.wallhavenTopic === item.expect.wallhavenTopic, `${item.name}: 话题映射错误`);
    if (item.expect.colorId) t.assert(wallpaper.colorId === item.expect.colorId, `${item.name}: 配色映射错误`);
    t.assert(wallpaper.rotation === 'session', `${item.name}: 默认 rotation 应为 session，实际 ${wallpaper.rotation}`);
    // DESIGN §8.4 规定迁移默认 dim=15、blur=0；旧值不保留
    t.assert(wallpaper.dim === 15 && wallpaper.blur === 0, `${item.name}: 迁移默认 dim/blur 应为 15/0，实际 ${wallpaper.dim}/${wallpaper.blur}`);
    for (const field of ['bingCache', 'unsplashCache', 'unsplashHistory']) {
      t.assert(!(field in stored.state), `${item.name}: 旧字段 ${field} 未删除`);
    }
    t.assert(stored.state.widgets?.clock && stored.state.widgets?.weather && stored.state.widgets?.search, `${item.name}: widgets 默认值缺失`);
    t.assert(stored.state.widgets.weather.locationMode === 'city' && !('style' in stored.state.widgets.weather), `${item.name}: 天气设置迁移异常`);
    const search = stored.state.pages[0].find((entry) => entry.i === 'search');
    t.assert(search?.x === 5 && search?.data?.variant === 'short', `${item.name}: v5 布局迁移异常 ${JSON.stringify(search)}`);
    t.assert(stored.state.appearance?.labelStyle === 'auto', `${item.name}: appearance 默认值异常`);
  }

  // 布局修复：重叠、越界、缺尺寸
  await t.clearAll();
  const brokenPages = [
    [
      { i: 'a', x: 0, y: 0, w: 2, h: 2, type: 'clock', pinned: true },
      { i: 'b', x: 0, y: 0, w: 2, h: 2, type: 'weather', pinned: false },
      { i: 'c', x: 11, y: 0, w: 4, h: 1, type: 'shortcut', pinned: false, data: { title: 'C', url: 'https://c.example' } },
      { i: 'd', x: 5, y: 5, type: 'shortcut', pinned: false, data: { title: 'D', url: 'https://d.example' } },
    ],
  ];
  await t.seedStorage({
    [KEY]: JSON.stringify({
      state: { pages: brokenPages, currentPage: 0, general, wallpaper: { mode: 'bing', bingIndex: 0, dim: 15, blur: 0 } },
      version: 3,
    }),
  });
  await t.reload();
  await t.page.waitForSelector('[data-testid="settings-trigger"]');
  await t.page.waitForTimeout(500);
  const fixed = await t.evalExt(async (key) => JSON.parse((await chrome.storage.local.get(key))[key]).state.pages, KEY);
  t.log('REPAIRED PAGES', JSON.stringify(fixed));
  const flat = fixed[0];
  for (const entry of flat) {
    t.assert(Number.isInteger(entry.x) && Number.isInteger(entry.y) && Number.isInteger(entry.w) && Number.isInteger(entry.h), `布局项缺尺寸: ${JSON.stringify(entry)}`);
    t.assert(entry.x >= 0 && entry.y >= 0 && entry.x + entry.w <= 16, `布局项越界: ${JSON.stringify(entry)}`);
  }
  for (let i = 0; i < flat.length; i += 1) {
    for (let j = i + 1; j < flat.length; j += 1) {
      const a = flat[i];
      const b = flat[j];
      const overlap = a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
      t.assert(!overlap, `布局修复后仍重叠: ${JSON.stringify({ a, b })}`);
    }
  }
  t.assert(flat.find((entry) => entry.i === 'd')?.w === 1, '缺尺寸的快捷方式应补默认 w=1');
  await t.shot('B0-migrated-layout');
}
