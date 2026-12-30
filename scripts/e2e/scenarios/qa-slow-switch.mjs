// QA：切换来源下载中保留旧壁纸，状态行显示正在下载。
const LAYOUT_KEY = 'shining-layout-storage';
const DAYS = [{ startdate: '20261116', urlbase: '/th?id=OHR.Sw', title: '切换测试 A', copyright: '版权（Example）', copyrightlink: 'https://example.com/sw' }];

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

export default async function qaSlowSwitch(t) {
  await t.route('**/HPImageArchive.aspx*', (_route, request) => ({
    contentType: 'application/json',
    body: JSON.stringify({ images: new URL(request.url()).searchParams.get('idx') === '0' ? DAYS : [] }),
  }));
  await t.route('**/*_UHD.jpg', () => ({ path: 'scripts/e2e/fixtures/wallpaper-bing.jpg' }));
  await t.route('https://wallhaven.cc/api/v1/search*', async () => {
    await new Promise((resolve) => setTimeout(resolve, 2500));
    return {
      contentType: 'application/json',
      body: JSON.stringify({ data: [{ id: 'slow', url: 'https://wallhaven.cc/w/slow', path: 'https://w.wallhaven.cc/full/slow.jpg', dimension_x: 3840, dimension_y: 2160, file_size: 4_000_000 }], meta: { last_page: 1 } }),
    };
  });
  await t.route('https://w.wallhaven.cc/**', () => ({ path: 'scripts/e2e/fixtures/wallhaven-4k.jpg' }));

  await t.clearAll();
  await t.seedStorage({ [LAYOUT_KEY]: JSON.stringify({ state, version: 5 }) });
  await t.reload();
  await t.page.getByText('切换测试 A · Bing', { exact: true }).waitFor({ timeout: 30_000 });
  await t.page.locator('[data-testid="settings-trigger"]').click();
  await t.page.getByTestId('settings-drawer').waitFor({ state: 'visible' });
  await t.page.getByTestId('settings-tab-wallpaper').click();
  await t.page.getByTestId('wallpaper-source-wallhaven').click();
  await t.page.waitForTimeout(300);
  const during = {
    info: await t.page.getByTestId('wallpaper-info').innerText().catch(() => null),
    image: await t.page.getByTestId('wallpaper-image').count(),
    status: await t.page.getByTestId('source-status').innerText().catch(() => null),
  };
  await t.shot('O0-switch-downloading');
  await t.page.waitForTimeout(2800);
  const after = {
    info: await t.page.getByTestId('wallpaper-info').innerText().catch(() => null),
    status: await t.page.getByTestId('source-status').innerText().catch(() => null),
  };
  t.log('SLOW SWITCH', JSON.stringify({ during, after }));
  t.assert(during.info === '切换测试 A · Bing', `下载中应保留旧壁纸，实际 ${during.info}`);
  t.assert(during.image === 1, '下载中旧壁纸图片层应存在');
  t.assert(/正在下载/.test(during.status ?? ''), `下载中状态行应显示正在下载，实际 ${during.status}`);
  t.assert(after.info === '3840×2160 · Wallhaven', `下载完成后应显示新壁纸，实际 ${after.info}`);
  await t.shot('O1-switch-done');
}
