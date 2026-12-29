// B6 回归：用户主动换图库下载失败时提示保留旧壁纸；后台 refill 失败保持安静。
const LAYOUT_KEY = 'shining-layout-storage';

const DAYS = [
  {
    startdate: '20261116',
    urlbase: '/th?id=OHR.SourceFailure',
    title: '保留的壁纸',
    copyright: '保留的版权（Example）',
    copyrightlink: 'https://example.com/kept',
  },
];

const state = (overrides = {}) => ({
  pages: [[]],
  currentPage: 0,
  general: {
    searchEngine: 'google',
    customSearchTemplate: 'https://www.google.com/search?q=%s',
    openInNewTab: true,
  },
  wallpaper: {
    source: 'bing',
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
    ...overrides,
  },
  appearance: { labelStyle: 'auto', showLabels: true, iconSize: 'md' },
  widgets: {
    clock: { hour24: true, showSeconds: false, showLunar: true },
    weather: { locationMode: 'city', city: null },
    search: { suggest: true },
  },
});

export default async function regressionSourceFailure(t) {
  let bingOffline = false;
  let wallhavenOffline = true;

  await t.route('**/HPImageArchive.aspx*', async (route) => {
    if (bingOffline) {
      await route.abort('internetdisconnected');
      return null;
    }
    return { contentType: 'application/json', body: JSON.stringify({ images: DAYS }) };
  });
  await t.route('**/*_UHD.jpg', () => ({ path: 'scripts/e2e/fixtures/wallpaper-bing.jpg' }));
  await t.route('https://wallhaven.cc/api/v1/search*', async (route) => {
    if (!wallhavenOffline) return { contentType: 'application/json', body: JSON.stringify({ data: [], meta: { last_page: 1 } }) };
    await route.abort('internetdisconnected');
    return null;
  });

  await t.clearAll();
  await t.seedStorage({ [LAYOUT_KEY]: JSON.stringify({ state: state(), version: 5 }) });
  await t.reload();
  await t.page.getByTestId('wallpaper-info').waitFor({ state: 'visible', timeout: 40_000 });
  t.assert(
    (await t.page.getByTestId('wallpaper-info').innerText()).includes('保留的壁纸'),
    '首次加载应显示 Bing 壁纸',
  );

  // --- user switches library while the new source is offline ---------------
  await t.page.locator('button[title="Settings"]').click();
  await t.page.getByTestId('settings-drawer').waitFor({ state: 'visible' });
  await t.page.getByTestId('settings-tab-wallpaper').click();
  await t.page.getByTestId('wallpaper-source-wallhaven').scrollIntoViewIfNeeded();
  await t.page.getByTestId('wallpaper-source-wallhaven').click();

  await t.page
    .getByTestId('toaster')
    .getByText('新壁纸下载失败：网络不可用，已保留当前壁纸', { exact: true })
    .waitFor({ timeout: 20_000 });
  t.assert(
    (await t.page.getByTestId('wallpaper-info').innerText()).includes('保留的壁纸'),
    '换图库失败后页面控件仍应显示旧壁纸',
  );
  await t.page
    .getByTestId('source-status')
    .getByText(/网络不可用/)
    .waitFor({ timeout: 10_000 });
  t.assert(
    (await t.page.getByTestId('source-status').innerText()).includes('网络不可用'),
    '设置内状态行应显示失败原因',
  );
  await t.shot('10-source-failure-toast');

  // --- background refill failure stays silent ------------------------------
  // Reload with the Bing cache available and the network gone: init shows the cached image,
  // the idle refill fails and must not toast.
  bingOffline = true;
  wallhavenOffline = true;
  await t.page.keyboard.press('Escape').catch(() => undefined);
  await t.page.evaluate(async (key) => {
    const current = await chrome.storage.local.get(key);
    const parsed = JSON.parse(current[key]);
    parsed.state.wallpaper.source = 'bing';
    await chrome.storage.local.set({ [key]: JSON.stringify(parsed) });
  }, LAYOUT_KEY);
  await t.reload();
  await t.page.getByTestId('wallpaper-info').waitFor({ state: 'visible', timeout: 40_000 });
  await t.page.waitForTimeout(2500);
  const toastCount = await t.page.getByTestId('toaster').count();
  t.assert(toastCount === 0, `后台 refill 失败不应弹 toast，实际 ${toastCount} 个`);
  t.assert(
    (await t.page.getByTestId('wallpaper-info').innerText()).includes('保留的壁纸'),
    '缓存图应继续显示',
  );
  await t.shot('20-background-refill-silent');
}
