// QA：精选 4K 按排行顺序逐张展示（不打乱）、用完一页后请求 page=2。
const LAYOUT_KEY = 'shining-layout-storage';

const IDS = ['wh-aaa', 'wh-bbb', 'wh-ccc'];

const state = {
  pages: [],
  currentPage: 0,
  general: { searchEngine: 'google', customSearchTemplate: 'https://www.google.com/search?q=%s', openInNewTab: true },
  wallpaper: {
    source: 'wallhaven', rotation: 'manual', paused: false, bingMarket: 'zh-CN', unsplashKey: '', unsplashTopic: 'wallpapers',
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

const readCurrent = (page) =>
  page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open('shining-wallpaper');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const value = await new Promise((resolve, reject) => {
      const tx = db.transaction('state', 'readonly');
      const get = tx.objectStore('state').get('engine');
      get.onsuccess = () => resolve(get.result ?? null);
      get.onerror = () => reject(get.error);
    });
    db.close();
    return value;
  });

export default async function qaWallhavenOrder(t) {
  const pages = [];
  await t.route('https://wallhaven.cc/api/v1/search*', (_route, request) => {
    const url = new URL(request.url());
    pages.push({ page: url.searchParams.get('page'), q: url.searchParams.get('q'), range: url.searchParams.get('topRange') });
    const pageNo = Number(url.searchParams.get('page'));
    const data =
      pageNo === 1
        ? IDS.map((id) => ({
            id,
            url: `https://wallhaven.cc/w/${id}`,
            path: `https://w.wallhaven.cc/full/${id}.jpg`,
            dimension_x: 3840,
            dimension_y: 2160,
            file_size: 4_000_000,
          }))
        : [
            { id: 'wh-ddd', url: 'https://wallhaven.cc/w/wh-ddd', path: 'https://w.wallhaven.cc/full/wh-ddd.jpg', dimension_x: 3840, dimension_y: 2160, file_size: 4_000_000 },
          ];
    return { contentType: 'application/json', body: JSON.stringify({ data, meta: { last_page: 2 } }) };
  });
  await t.route('https://w.wallhaven.cc/**', () => ({ path: 'scripts/e2e/fixtures/wallhaven-4k.jpg' }));

  await t.clearAll();
  await t.seedStorage({ [LAYOUT_KEY]: JSON.stringify({ state, version: 5 }) });
  await t.reload();
  await t.page.getByText('3840×2160 · Wallhaven', { exact: true }).waitFor({ timeout: 60_000 });
  await t.page.waitForTimeout(800);
  const sequence = [ (await readCurrent(t.page))?.currentId ];
  for (let step = 0; step < 4; step += 1) {
    await t.page.getByTitle('下一张').click();
    await t.page.waitForTimeout(1200);
    sequence.push((await readCurrent(t.page))?.currentId);
  }
  t.log('WALLHAVEN SEQUENCE', JSON.stringify(sequence));
  t.log('WALLHAVEN REQUESTS', JSON.stringify(pages));
  const ids = sequence.map((id) => id?.replace(/^wh:/, ''));
  t.assert(ids[0] === IDS[0], `首张应为 ${IDS[0]}，实际 ${ids[0]}`);
  t.assert(ids[1] === IDS[1] && ids[2] === IDS[2], `同页顺序应保持 ${IDS.join(',')}，实际 ${ids.join(',')}`);
  t.assert(ids[3] === 'wh-ddd', `用完第 1 页后应取 page=2 的候选，实际 ${ids[3]}`);
  t.assert(pages.some((item) => item.page === '2'), `应请求 page=2，实际 ${JSON.stringify(pages)}`);
  await t.shot('C0-wallhaven-order');
}
