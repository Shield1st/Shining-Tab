// QA：断网后使用本地缓存显示、前后翻仍可用；不因网络失败清空壁纸。
const LAYOUT_KEY = 'shining-layout-storage';
const DAYS = ['20261116', '20261115', '20261114'].map((startdate, index) => ({
  startdate,
  urlbase: `/th?id=OHR.Cache${index}`,
  title: `缓存壁纸 ${String.fromCharCode(65 + index)}`,
  copyright: `缓存版权 ${String.fromCharCode(65 + index)}（Example）`,
  copyrightlink: `https://example.com/cache${index}`,
}));

const state = {
  pages: [],
  currentPage: 0,
  general: { searchEngine: 'google', customSearchTemplate: 'https://www.google.com/search?q=%s', openInNewTab: true },
  wallpaper: {
    source: 'bing', rotation: 'manual', paused: false, bingMarket: 'zh-CN', unsplashKey: '', unsplashTopic: 'wallpapers',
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

export default async function qaCacheOffline(t) {
  let offline = false;
  let requests = 0;
  await t.route('**/HPImageArchive.aspx*', async (route) => {
    requests += 1;
    if (offline) {
      await route.abort('internetdisconnected');
      return null;
    }
    return { contentType: 'application/json', body: JSON.stringify({ images: new URL(route.request().url()).searchParams.get('idx') === '0' ? DAYS : [] }) };
  });
  await t.route('**/*_UHD.jpg', async (route) => {
    if (offline) {
      await route.abort('internetdisconnected');
      return null;
    }
    return { path: 'scripts/e2e/fixtures/wallpaper-bing.jpg' };
  });

  await t.clearAll();
  await t.seedStorage({ [LAYOUT_KEY]: JSON.stringify({ state, version: 5 }) });
  await t.reload();
  await t.page.getByText('缓存壁纸 A · Bing', { exact: true }).waitFor({ timeout: 30_000 });
  await t.page.locator('[data-testid="settings-trigger"]').click();
  await t.page.getByTestId('cache-stats').waitFor({ state: 'visible' });
  await t.page.waitForFunction(() => /已缓存 [3-9] 张/.test(document.querySelector('[data-testid="cache-stats"]')?.textContent ?? ''), undefined, { timeout: 30_000 });
  t.log('CACHE STATS BEFORE OFFLINE', await t.page.getByTestId('cache-stats').innerText());
  await t.page.keyboard.press('Escape');
  await t.page.getByTestId('settings-drawer').waitFor({ state: 'hidden' });
  t.log('CACHE READY requests', requests);

  offline = true;
  const started = Date.now();
  await t.reload();
  await t.page.getByTestId('wallpaper-controls').waitFor({ state: 'visible' });
  let visible = false;
  try {
    await t.page.getByText('缓存壁纸 A · Bing', { exact: true }).waitFor({ timeout: 15_000 });
    visible = true;
  } catch {
    /* fallthrough */
  }
  const elapsed = Date.now() - started;
  t.log('OFFLINE RELOAD', JSON.stringify({ visible, elapsed, info: await t.page.getByTestId('wallpaper-info').innerText().catch(() => null), requestDelta: requests }));
  t.assert(visible, '断网刷新后应显示缓存壁纸 A');
  t.assert(elapsed < 10_000, `缓存壁纸显示过慢: ${elapsed}ms`);

  // 队列中仍有 B/C，可前后翻
  await t.page.getByTitle('下一张').click();
  const nextOk = await t.page.getByText('缓存壁纸 B · Bing', { exact: true }).waitFor({ timeout: 10_000 }).then(() => true).catch(() => false);
  await t.page.getByTitle('上一张').click();
  const prevOk = await t.page.getByText('缓存壁纸 A · Bing', { exact: true }).waitFor({ timeout: 10_000 }).then(() => true).catch(() => false);
  t.log('OFFLINE NAV', JSON.stringify({ nextOk, prevOk }));
  t.assert(nextOk && prevOk, `断网时上一张/下一张应使用缓存队列，实际 next=${nextOk} prev=${prevOk}`);
  await t.shot('K0-offline-cache');

  // 设置中的错误行（refill 失败）不应清空壁纸
  await t.page.locator('[data-testid="settings-trigger"]').click();
  await t.page.getByTestId('settings-tab-wallpaper').click();
  await t.page.getByTestId('source-status').waitFor({ state: 'visible' });
  await t.page.waitForTimeout(800);
  const status = await t.page.getByTestId('source-status').innerText();
  const currentInfo = await t.page.getByTestId('wallpaper-info').innerText().catch(() => null);
  t.log('OFFLINE STATUS', JSON.stringify({ status, currentInfo }));
  await t.shot('K1-offline-cache-settings');
}
