// QA：精选 4K / Unsplash 自定义关键词与关键词排序。
const LAYOUT_KEY = 'shining-layout-storage';

const photo = (id, author, likes) => ({
  id,
  width: 3840,
  height: 2160,
  likes,
  alt_description: id,
  description: '',
  user: { name: author },
  urls: { raw: `https://images.unsplash.com/photo-${id}` },
  links: { html: `https://unsplash.com/p/${id}`, download_location: `https://api.unsplash.com/photos/${id}/download` },
});

export default async function qaCustomTopics(t) {
  const requests = [];
  await t.route('https://wallhaven.cc/api/v1/search*', (_route, request) => {
    const url = new URL(request.url());
    requests.push({ wh: url.href, q: url.searchParams.get('q') });
    return {
      contentType: 'application/json',
      body: JSON.stringify({ data: [{ id: `wh-${encodeURIComponent(url.searchParams.get('q'))}`, url: 'https://wallhaven.cc/w/qa', path: 'https://w.wallhaven.cc/full/qa.jpg', dimension_x: 3840, dimension_y: 2160, file_size: 4_000_000 }], meta: { last_page: 1 } }),
    };
  });
  await t.route('https://w.wallhaven.cc/**', () => ({ path: 'scripts/e2e/fixtures/wallhaven-4k.jpg' }));

  await t.route('https://api.unsplash.com/**', (_route, request) => {
    const url = new URL(request.url());
    requests.push({ us: url.href });
    if (url.pathname.endsWith('/download')) return { contentType: 'application/json', body: '{"url":"x"}' };
    if (url.pathname === '/search/photos') {
      return {
        contentType: 'application/json',
        body: JSON.stringify({ results: [photo('low', 'Low', 5), photo('high', 'High', 300), photo('mid', 'Mid', 40)], total_pages: 1 }),
      };
    }
    return { contentType: 'application/json', body: JSON.stringify([photo('topic', 'Topic', 100)]) };
  });
  await t.route('https://images.unsplash.com/**', () => ({ path: 'scripts/e2e/fixtures/wallpaper-bing.jpg' }));

  const state = {
    pages: [],
    currentPage: 0,
    general: { searchEngine: 'google', customSearchTemplate: 'https://www.google.com/search?q=%s', openInNewTab: true },
    wallpaper: {
      source: 'wallhaven', rotation: 'manual', paused: false, bingMarket: 'zh-CN', unsplashKey: 'qa-key-5678', unsplashTopic: 'wallpapers',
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

  await t.clearAll();
  await t.seedStorage({ [LAYOUT_KEY]: JSON.stringify({ state, version: 5 }) });
  await t.reload();
  await t.page.getByTestId('wallpaper-controls').waitFor({ state: 'visible' });
  await t.page.locator('[data-testid="settings-trigger"]').click();
  await t.page.getByTestId('settings-drawer').waitFor({ state: 'visible' });
  await t.page.getByTestId('settings-tab-wallpaper').click();

  // Wallhaven 自定义关键词
  await t.page.getByTestId('wallhaven-topic-custom').click();
  const whInput = t.page.locator('[data-testid="wallpaper-section-options"] input[type="text"]').first();
  t.log('WH CUSTOM INPUT', JSON.stringify(await whInput.evaluate((el) => ({ placeholder: el.placeholder, value: el.value }))));
  await whInput.fill('mountain lake');
  await whInput.press('Enter');
  await t.page.waitForTimeout(1000);
  const whReq = requests.filter((r) => r.wh).at(-1);
  t.log('WH CUSTOM REQUEST', JSON.stringify(whReq));
  t.assert(whReq.q === 'mountain lake', `Wallhaven 自定义关键词请求异常: ${whReq.q}`);
  await t.shot('H0-wallhaven-custom');

  // Unsplash 关键词
  await t.page.getByTestId('wallpaper-source-unsplash').click();
  await t.page.getByTestId('unsplash-topic-custom').click();
  const usInput = t.page.locator('[data-testid="wallpaper-section-options"] input[type="text"]').last();
  t.log('US CUSTOM INPUT', JSON.stringify(await usInput.evaluate((el) => ({ placeholder: el.placeholder, value: el.value }))));
  await usInput.fill('mountain lake');
  await usInput.press('Enter');
  await t.page.waitForTimeout(1200);
  const usReq = requests.filter((r) => r.us && r.us.includes('/search/photos')).at(-1);
  t.log('US SEARCH REQUEST', JSON.stringify(usReq));
  t.assert(usReq?.us.includes('query=mountain%20lake'), `Unsplash 关键词 query 异常: ${usReq?.us}`);
  t.assert(usReq?.us.includes('order_by=relevant'), `Unsplash 关键词应 order_by=relevant: ${usReq?.us}`);
  const info = await t.page.getByTestId('wallpaper-info').innerText().catch(() => null);
  t.log('US KEYWORD INFO', info);
  t.assert(info === 'High · Unsplash', `关键词结果应按点赞降序且丢弃 likes<20，实际 ${info}`);
  const subtitle = await t.page.getByTestId('source-status').innerText();
  t.log('US STATUS', subtitle);
  await t.shot('H1-unsplash-keyword');
}
