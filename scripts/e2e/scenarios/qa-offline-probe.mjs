// QA 探针：壁纸加载中提示、离线首开、Wallhaven 离线错误文案。
const LAYOUT_KEY = 'shining-layout-storage';
const DAYS = ['20261116'].map((startdate) => ({
  startdate,
  urlbase: '/th?id=OHR.Offline',
  title: '离线测试壁纸',
  copyright: '离线测试版权（Example）',
  copyrightlink: 'https://example.com/offline',
}));

const state = (source) => ({
  pages: [],
  currentPage: 0,
  general: { searchEngine: 'google', customSearchTemplate: 'https://www.google.com/search?q=%s', openInNewTab: true },
  wallpaper: {
    source, rotation: 'manual', paused: false, bingMarket: 'zh-CN', unsplashKey: '', unsplashTopic: 'wallpapers',
    unsplashCustom: '', unsplashOrder: 'popular', wallhavenTopic: 'landscape', wallhavenCustom: '',
    wallhavenRange: '1M', colorId: 'mist', customColor: '', dim: 15, blur: 0,
  },
  appearance: { labelStyle: 'auto', showLabels: true, iconSize: 'md' },
  widgets: {
    clock: { hour24: true, showSeconds: false, showLunar: true },
    weather: { locationMode: 'city', city: null },
    search: { suggest: true },
  },
});

const snapshot = (page) =>
  page.evaluate(() => ({
    info: document.querySelector('[data-testid="wallpaper-info"]')?.textContent ?? null,
    controls: document.querySelector('[data-testid="wallpaper-controls"]')?.innerText ?? null,
    toast: document.querySelector('[data-testid="toaster"]')?.innerText ?? null,
    color: Boolean(document.querySelector('[data-testid="wallpaper-color"]')),
    image: Boolean(document.querySelector('[data-testid="wallpaper-image"]')),
    bodyHasHint: document.body.innerText.includes('壁纸下载中'),
    bodyText: document.body.innerText.replace(/\n+/g, ' | ').slice(0, 300),
  }));

export default async function qaOfflineProbe(t) {
  let slow = true;
  await t.route('**/HPImageArchive.aspx*', async (route) => {
    if (!slow) {
      await route.abort('internetdisconnected');
      return null;
    }
    await new Promise((resolve) => setTimeout(resolve, 2500));
    return { contentType: 'application/json', body: JSON.stringify({ images: DAYS }) };
  });
  await t.route('**/*_UHD.jpg', () => ({ path: 'scripts/e2e/fixtures/wallpaper-bing.jpg' }));

  // 1. 慢网络首开
  await t.clearAll();
  await t.reload();
  await t.page.getByTestId('wallpaper-controls').waitFor({ state: 'visible' });
  for (const delay of [200, 300, 800]) {
    await t.page.waitForTimeout(delay === 200 ? 200 : delay - 200);
    const slowSnapshot = await snapshot(t.page);
    t.log(`SLOW +${delay}ms`, JSON.stringify(slowSnapshot));
    t.assert(
      slowSnapshot.controls?.includes('壁纸下载中…') === true,
      `慢网络加载中控件应显示 壁纸下载中…，实际 ${JSON.stringify(slowSnapshot.controls)}`,
    );
  }
  await t.shot('80-slow-loading');
  await t.page.getByText('离线测试壁纸 · Bing', { exact: true }).waitFor({ timeout: 20_000 });
  t.log('SLOW LOADED', JSON.stringify(await snapshot(t.page)));

  // 2. 离线首开
  slow = false;
  await t.clearAll();
  await t.reload();
  await t.page.getByTestId('wallpaper-controls').waitFor({ state: 'visible' });
  for (const delay of [100, 400, 1200]) {
    await t.page.waitForTimeout(delay === 100 ? 100 : delay - 100);
    t.log(`OFFLINE +${delay}ms`, JSON.stringify(await snapshot(t.page)));
  }
  await t.page.waitForFunction(
    () => document.querySelector('[data-testid="wallpaper-controls"]')?.textContent?.includes('壁纸获取失败'),
    undefined,
    { timeout: 20_000 },
  );
  const offline = await snapshot(t.page);
  t.log('OFFLINE FAILED STATE', JSON.stringify(offline));
  t.assert(offline.controls?.includes('重试') === true, `离线失败后应显示 重试，实际 ${offline.controls}`);
  await t.shot('81-offline-loading');

  // 3. Wallhaven 离线错误
  await t.clearAll();
  await t.seedStorage({ [LAYOUT_KEY]: JSON.stringify({ state: state('wallhaven'), version: 5 }) });
  await t.route('https://wallhaven.cc/api/v1/search*', async (route) => {
    await route.abort('internetdisconnected');
    return null;
  });
  await t.reload();
  await t.page.getByTestId('wallpaper-controls').waitFor({ state: 'visible' });
  await t.page.locator('[data-testid="settings-trigger"]').click();
  await t.page.getByTestId('settings-drawer').waitFor({ state: 'visible' });
  await t.page.getByTestId('settings-tab-wallpaper').click();
  await t.page.getByTestId('source-status').waitFor({ state: 'visible' });
  await t.page.waitForTimeout(1500);
  const whStatus = await t.page.getByTestId('source-status').innerText();
  t.log('WALLHAVEN OFFLINE STATUS', JSON.stringify(whStatus));
  t.assert(!/Failed to fetch|NetworkError|net::/i.test(whStatus), `Wallhaven 离线错误未中文化: ${whStatus}`);
  t.assert(whStatus.includes('网络不可用'), `Wallhaven 离线错误应为 网络不可用，实际 ${whStatus}`);
  await t.shot('82-wallhaven-offline');

  // 4. Unsplash 离线错误
  await t.page.getByTestId('wallpaper-source-unsplash').click();
  await t.page.getByTestId('unsplash-key-input').fill('offline-key-9999');
  await t.page.getByTestId('unsplash-key-input').press('Enter');
  await t.page.waitForTimeout(1500);
  const usStatus = await t.page.getByTestId('source-status').innerText();
  t.log('UNSPLASH OFFLINE STATUS', JSON.stringify(usStatus));
  t.assert(!/Failed to fetch|NetworkError|net::/i.test(usStatus), `Unsplash 离线错误未中文化: ${usStatus}`);
  t.assert(usStatus.includes('网络不可用'), `Unsplash 离线错误应为 网络不可用，实际 ${usStatus}`);
  await t.shot('83-unsplash-offline');
}
