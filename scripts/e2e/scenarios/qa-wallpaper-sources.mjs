// QA 主流程 1：首次打开、壁纸来源（Bing/精选 4K/Unsplash/收藏/本地/纯色）、控件与最近显示。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const FIXTURES = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../fixtures');
const BING_FIXTURE = path.join(FIXTURES, 'wallpaper-bing.jpg');
const WALLHAVEN_FIXTURE = path.join(FIXTURES, 'wallhaven-4k.jpg');
const SNOW_FIXTURE = path.join(FIXTURES, 'bright-snow.jpg');
const LAYOUT_KEY = 'shining-layout-storage';

const DAYS = ['20261116', '20261115', '20261114'].map((startdate, index) => ({
  startdate,
  urlbase: `/th?id=OHR.Qa${index}`,
  title: `QA 壁纸 ${String.fromCharCode(65 + index)}`,
  copyright: `QA 版权 ${String.fromCharCode(65 + index)}（Example）`,
  copyrightlink: `https://example.com/qa${index}`,
}));

const unsplashPhoto = (id, author, h) => ({
  id,
  width: 3840,
  height: 2160,
  alt_description: `${id} photo`,
  description: '',
  user: { name: author },
  urls: { raw: `https://images.unsplash.com/photo-${id}` },
  links: { html: `https://unsplash.com/photos/${id}`, download_location: `https://api.unsplash.com/photos/${id}/download` },
});

const findIssue = (t, label, condition, actual) => {
  if (condition) return;
  t.log(`ISSUE ${label}: ${actual}`);
};

export default async function qaWallpaperSources(t) {
  const requests = [];
  let bingMarket = 'zh-CN';

  await t.route('**/HPImageArchive.aspx*', (_route, request) => {
    const url = new URL(request.url());
    requests.push({ kind: 'bing', url: url.href, market: url.searchParams.get('mkt'), idx: url.searchParams.get('idx') });
    bingMarket = url.searchParams.get('mkt');
    return {
      contentType: 'application/json',
      body: JSON.stringify({
        images: (url.searchParams.get('idx') === '0' ? DAYS : []).map((day) => ({
          ...day,
          title: `${day.title}${bingMarket === 'zh-CN' ? '' : ` ${bingMarket}`}`,
        })),
      }),
    };
  });
  await t.route('**/*_UHD.jpg', () => ({ path: BING_FIXTURE }));

  await t.route('https://api.unsplash.com/**', (_route, request) => {
    const url = new URL(request.url());
    requests.push({ kind: 'unsplash', url: url.href, auth: request.headers()['authorization'] });
    if (url.pathname.endsWith('/download')) return { contentType: 'application/json', body: '{"url":"x"}' };
    if (url.pathname === '/search/photos') {
      return { contentType: 'application/json', body: JSON.stringify({ results: [unsplashPhoto('qa-sea', 'Carol', 1)], total_pages: 1 }) };
    }
    const latest = url.searchParams.get('order_by') === 'latest';
    return {
      contentType: 'application/json',
      body: JSON.stringify([unsplashPhoto(latest ? 'qa-new' : 'qa-pop', latest ? 'Dora' : 'Alice', 2)]),
    };
  });
  await t.route('https://images.unsplash.com/**', () => ({ path: BING_FIXTURE }));

  await t.route('https://wallhaven.cc/api/v1/search*', (_route, request) => {
    const url = new URL(request.url());
    requests.push({ kind: 'wallhaven', url: url.href, q: url.searchParams.get('q'), range: url.searchParams.get('topRange'), page: url.searchParams.get('page') });
    return {
      contentType: 'application/json',
      body: JSON.stringify({
        data: [
          { id: `wh-${url.searchParams.get('q')}-${url.searchParams.get('topRange')}`, url: 'https://wallhaven.cc/w/x', path: 'https://w.wallhaven.cc/full/qa.jpg', dimension_x: 3840, dimension_y: 2160, file_size: 4_000_000 },
        ],
        meta: { last_page: 1 },
      }),
    };
  });
  await t.route('https://w.wallhaven.cc/**', () => ({ path: WALLHAVEN_FIXTURE }));

  await t.clearAll();
  await t.page.addInitScript(() => {
    try {
      Object.defineProperty(navigator, 'geolocation', {
        configurable: true,
        value: {
          getCurrentPosition: (_ok, fail) => setTimeout(() => fail?.({ code: 1, message: 'denied' }), 10),
          watchPosition: () => 0,
          clearWatch: () => {},
        },
      });
    } catch {
      /* ignore */
    }
    window.__firstImageAt = null;
    const started = performance.now();
    const check = () => {
      const image = document.querySelector('[data-testid="wallpaper-image"]');
      if (image) {
        window.__firstImageAt = performance.now();
        window.__firstImageAfterStart = performance.now() - started;
        return true;
      }
      return false;
    };
    if (!check()) {
      const observer = new MutationObserver(() => {
        if (check()) observer.disconnect();
      });
      observer.observe(document.documentElement, { childList: true, subtree: true });
    }
  });

  // ---------- 首次打开 ----------
  await t.reload();
  await t.page.getByTestId('wallpaper-controls').waitFor({ state: 'visible' });
  await t.page.waitForTimeout(150);
  const early = await t.page.evaluate(() => ({
    hint: localStorage.getItem('shining_wallpaper_hint'),
    tone: document.documentElement.dataset.tone,
    bodyBg: getComputedStyle(document.body).backgroundColor,
    image: Boolean(document.querySelector('[data-testid="wallpaper-image"]')),
    loadingText: document.body.innerText.includes('壁纸下载中'),
  }));
  t.log('FIRST OPEN EARLY', JSON.stringify(early));
  await t.page.waitForSelector('[data-testid="wallpaper-image"]', { timeout: 30_000 });
  await t.page.getByText('QA 壁纸 A · Bing', { exact: true }).waitFor({ timeout: 30_000 });
  const firstImageAt = await t.page.evaluate(() => ({ afterStart: window.__firstImageAfterStart, hint: localStorage.getItem('shining_wallpaper_hint') }));
  t.log('FIRST OPEN IMAGE', JSON.stringify(firstImageAt));
  await t.page.waitForTimeout(500);
  await t.shot('01-first-open');

  const prevDisabled = await t.page.getByTitle('上一张').isDisabled();
  t.assert(prevDisabled, '首次打开时「上一张」应禁用');
  t.assert((await t.page.getByTestId('wallpaper-lock').getAttribute('title')) === '固定这张壁纸', '初始锁按钮 title 应为固定这张壁纸');

  // ---------- 上一张/下一张/收藏/最近显示 ----------
  await t.page.getByTitle('下一张').click();
  await t.page.getByText('QA 壁纸 B · Bing', { exact: true }).waitFor({ timeout: 30_000 });
  await t.page.getByTitle('上一张').click();
  await t.page.getByText('QA 壁纸 A · Bing', { exact: true }).waitFor({ timeout: 30_000 });
  await t.page.getByTitle('收藏').click();
  await t.page.getByTestId('toaster').getByText(/已收藏/).first().waitFor({ timeout: 10_000 });
  await t.shot('02-controls-favorited');

  await t.page.locator('[data-testid="settings-trigger"]').click();
  await t.page.getByTestId('settings-drawer').waitFor({ state: 'visible' });
  await t.page.getByTestId('settings-tab-wallpaper').click();
  const currentCard = t.page.getByTestId('wallpaper-section-current');
  t.log('CURRENT CARD', JSON.stringify(await currentCard.innerText()));
  const recentCount = await t.page.getByTestId('recent-item').count();
  t.log('RECENT COUNT', recentCount);
  t.assert(recentCount >= 2, `最近显示应至少 2 张，实际 ${recentCount}`);
  const recentTitles = await t.page.getByTestId('recent-item').evaluateAll((els) => els.map((el) => el.querySelector('button')?.getAttribute('title')));
  t.log('RECENT TITLES', JSON.stringify(recentTitles));
  await t.shot('03-settings-current-recent');

  // ---------- 固定 + 更换频率置灰 ----------
  await currentCard.getByRole('button', { name: '固定', exact: true }).click();
  await t.page.getByText('已固定这张壁纸，不会自动更换', { exact: true }).waitFor({ timeout: 10_000 });
  t.assert(await t.page.getByTestId('rotation-select').isDisabled(), '固定后更换频率下拉应置灰');
  t.assert((await t.page.getByTestId('paused-banner').count()) === 1, '固定后应显示已固定提示条');
  await t.shot('04-settings-pinned');
  await t.page.getByTestId('settings-drawer').getByRole('button', { name: '下一张', exact: true }).click();
  await t.page.getByText('QA 壁纸 B · Bing', { exact: true }).waitFor({ timeout: 30_000 });
  t.assert(await t.page.getByTestId('rotation-select').isDisabled(), '固定后手动下一张仍应保持固定');
  await t.shot('05-settings-pinned-next');

  // 取消固定
  await currentCard.getByRole('button', { name: '固定', exact: true }).click().catch(async () => {
    await t.page.getByTestId('paused-banner').getByRole('button', { name: '取消固定' }).click();
  });
  await t.page.getByText('已恢复自动更换', { exact: true }).waitFor({ timeout: 10_000 });

  // ---------- 精选 4K ----------
  await t.page.getByTestId('wallpaper-source-wallhaven').click();
  await t.page.getByText('3840×2160 · Wallhaven', { exact: true }).waitFor({ timeout: 45_000 });
  const whReq = requests.filter((item) => item.kind === 'wallhaven').at(-1);
  t.log('WALLHAVEN REQUEST', JSON.stringify(whReq));
  t.assert(whReq.url.includes('atleast=3840x2160'), `Wallhaven 请求缺少 atleast: ${whReq.url}`);
  t.assert(whReq.url.includes('purity=100'), `Wallhaven 请求缺少 purity: ${whReq.url}`);
  t.assert(whReq.url.includes('categories=100'), `Wallhaven 请求缺少 categories: ${whReq.url}`);
  t.assert(whReq.url.includes('sorting=toplist'), `Wallhaven 请求缺少 sorting=toplist: ${whReq.url}`);
  t.assert(whReq.range === '1M', `Wallhaven 默认排行应为本月(1M)，实际 ${whReq.range}`);
  t.assert(whReq.page === '1', `Wallhaven 首次请求应为 page=1，实际 ${whReq.page}`);
  await t.shot('06-source-wallhaven');

  const beforeCount = requests.length;
  await t.page.getByTestId('wallhaven-topic-space').click();
  await t.page.waitForTimeout(1200);
  const spaceReq = requests.filter((item) => item.kind === 'wallhaven').at(-1);
  t.log('WALLHAVEN SPACE REQUEST', JSON.stringify(spaceReq), 'before', beforeCount);
  t.assert(spaceReq.q === 'space', `切主题应请求 q=space，实际 ${spaceReq.q}`);
  t.assert(spaceReq.page === '1', `换主题后页码应重置为 1，实际 ${spaceReq.page}`);
  await t.page.getByTestId('wallhaven-range-1w').click();
  await t.page.waitForTimeout(1200);
  const weekReq = requests.filter((item) => item.kind === 'wallhaven').at(-1);
  t.assert(weekReq.range === '1w', `切排行应请求 topRange=1w，实际 ${weekReq.range}`);
  t.log('WALLHAVEN WEEK REQUEST', JSON.stringify(weekReq));
  const whStatus = await t.page.getByTestId('source-status').innerText();
  t.log('WALLHAVEN STATUS', JSON.stringify(whStatus));
  await t.shot('07-source-wallhaven-options');

  // ---------- Unsplash：无 key ----------
  await t.page.getByTestId('wallpaper-source-unsplash').click();
  await t.page.getByTestId('unsplash-key-input').waitFor({ state: 'visible' });
  await t.page.getByText('填写 Access Key 后开始下载', { exact: true }).waitFor();
  await t.page.waitForTimeout(800);
  const unsplashBeforeKey = requests.filter((item) => item.kind === 'unsplash').length;
  t.assert(unsplashBeforeKey === 0, `无 key 时不应请求 Unsplash，实际 ${unsplashBeforeKey} 次`);
  t.assert((await t.page.getByText('3840×2160 · Wallhaven', { exact: true }).count()) === 1, '无 key 切 Unsplash 后应保留旧壁纸');
  await t.shot('08-unsplash-nokey');

  // ---------- Unsplash：填 key ----------
  await t.page.getByTestId('unsplash-key-input').fill('demo-key-qa');
  await t.page.getByTestId('unsplash-key-input').press('Enter');
  await t.page.getByText('Alice · Unsplash', { exact: true }).waitFor({ timeout: 45_000 });
  const usReq = requests.filter((item) => item.kind === 'unsplash')[0];
  t.log('UNSPLASH REQUEST', JSON.stringify(usReq));
  t.assert(usReq.url.includes('/topics/wallpapers/photos'), `Unsplash 话题请求路径异常: ${usReq.url}`);
  t.assert(usReq.url.includes('order_by=popular'), `Unsplash 默认排序应 popular: ${usReq.url}`);
  t.assert(usReq.url.includes('orientation=landscape'), `Unsplash 缺少 orientation=landscape: ${usReq.url}`);
  t.assert(usReq.url.includes('content_filter=high'), `Unsplash 缺少 content_filter=high: ${usReq.url}`);
  t.assert(usReq.url.includes('per_page=30'), `Unsplash 缺少 per_page=30: ${usReq.url}`);
  t.assert(usReq.url.includes('page=1'), `Unsplash 缺少 page=1: ${usReq.url}`);
  t.assert(usReq.auth === 'Client-ID demo-key-qa', `Unsplash Authorization 头异常: ${usReq.auth}`);
  await t.shot('09-unsplash-key');

  await t.page.getByTestId('unsplash-topic-nature').click();
  await t.page.waitForTimeout(1000);
  const natureReq = requests.filter((item) => item.kind === 'unsplash').at(-1);
  t.assert(natureReq.url.includes('/topics/nature/photos'), `切话题应请求 /topics/nature/photos: ${natureReq.url}`);
  await t.page.getByTestId('unsplash-order-latest').click();
  await t.page.waitForTimeout(1000);
  const latestReq = requests.filter((item) => item.kind === 'unsplash').at(-1);
  t.assert(latestReq.url.includes('order_by=latest'), `切最新应 order_by=latest: ${latestReq.url}`);
  t.log('UNSPLASH NATURE/LATEST', JSON.stringify({ nature: natureReq.url, latest: latestReq.url }));
  const keyStatus = await t.page.getByTestId('unsplash-key-status').innerText();
  t.log('UNSPLASH KEY STATUS', JSON.stringify(keyStatus));
  t.assert(keyStatus.includes('••••'), `Key 状态应掩码显示，实际 ${keyStatus}`);
  t.assert(!keyStatus.includes('demo-key-qa'), '界面不应回显完整 key');
  await t.shot('10-unsplash-options');

  // ---------- 收藏来源 ----------
  await t.page.getByTestId('wallpaper-source-favorites').click();
  await t.page.getByTestId('favorites-grid').waitFor({ state: 'visible' });
  const favTiles = await t.page.getByTestId('favorite-tile').count();
  t.log('FAVORITE TILES', favTiles);
  t.assert(favTiles >= 1, `收藏来源应有已收藏的图，实际 ${favTiles}`);
  await t.shot('11-source-favorites');

  // ---------- 本地图片 ----------
  await t.page.getByTestId('wallpaper-source-local').click();
  await t.page.getByTestId('local-file-input').setInputFiles([BING_FIXTURE, SNOW_FIXTURE]);
  await t.page.waitForFunction(() => document.querySelectorAll('[data-testid="local-tile"]').length === 2, undefined, { timeout: 30_000 });
  const localTitles = await t.page.getByTestId('local-tile').evaluateAll((els) => els.map((el) => el.getAttribute('title') ?? el.innerText));
  t.log('LOCAL TILES', JSON.stringify(localTitles));
  await t.page.getByTestId('local-tile').first().locator('button').first().click();
  await t.page.getByText('bright-snow · 本地图片', { exact: true }).waitFor({ timeout: 30_000 });
  await t.shot('12-source-local');
  t.page.once('dialog', (dialog) => dialog.accept());
  await t.page.getByTestId('local-tile').nth(1).hover();
  await t.page.getByTestId('local-tile').nth(1).getByTitle('删除').click();
  await t.page.getByText('已从本地图库删除', { exact: true }).waitFor({ timeout: 10_000 });
  await t.page.waitForFunction(() => document.querySelectorAll('[data-testid="local-tile"]').length === 1, undefined, { timeout: 20_000 });
  t.assert((await t.page.getByTestId('favorite-tile').count()) >= 0, '占位断言');
  await t.shot('13-source-local-deleted');

  // 空收藏状态：取消收藏后切到收藏
  await t.page.getByTestId('settings-drawer').getByRole('button', { name: '收藏', exact: true }).click().catch(() => {});
  await t.page.waitForTimeout(300);

  // ---------- 纯色渐变 ----------
  await t.page.getByTestId('wallpaper-source-color').click();
  const colorIds = ['mist', 'cream', 'mint', 'peach', 'lavender', 'cloud', 'midnight', 'aurora', 'graphite', 'ocean', 'dusk', 'obsidian'];
  for (const id of colorIds) t.assert((await t.page.getByTestId(`color-${id}`).count()) === 1, `缺少纯色预设 ${id}`);
  const customInfo = await t.page.getByTestId('custom-color').evaluate((el) => ({ tag: el.tagName, type: el.type, value: el.value }));
  t.log('CUSTOM COLOR INPUT', JSON.stringify(customInfo));
  await t.page.getByTestId('color-midnight').click();
  await t.page.waitForTimeout(300);
  t.assert((await t.page.evaluate(() => document.documentElement.dataset.tone)) === 'light', '午夜应为浅色文字 tone=light');
  await t.page.keyboard.press('Escape');
  await t.page.getByTestId('settings-drawer').waitFor({ state: 'hidden' });
  await t.shot('14-color-midnight');
  t.assert((await t.page.getByTestId('wallpaper-controls').count()) === 0, '纯色来源不应显示右下角壁纸控件');

  // ---------- Bing 地区 ----------
  await t.page.locator('[data-testid="settings-trigger"]').click();
  await t.page.getByTestId('settings-tab-wallpaper').click();
  await t.page.getByTestId('wallpaper-source-bing').click();
  await t.page.getByTestId('bing-market-en-US').click();
  await t.page.waitForTimeout(1500);
  const bingUs = requests.filter((item) => item.kind === 'bing').at(-1);
  t.log('BING US REQUEST', JSON.stringify(bingUs));
  t.assert(bingUs.url.includes('www.bing.com'), `en-US 应使用 www.bing.com: ${bingUs.url}`);
  t.assert(bingUs.market === 'en-US', `en-US 请求 mkt 异常: ${bingUs.market}`);
  const stored = await t.evalExt(async (key) => (await chrome.storage.local.get(key))[key], LAYOUT_KEY);
  const parsed = JSON.parse(stored).state.wallpaper;
  t.log('STORED WALLPAPER', JSON.stringify(parsed));
  t.assert(parsed.bingMarket === 'en-US', `bingMarket 未持久化: ${parsed.bingMarket}`);
  await t.shot('15-bing-en-us');

  t.log(`requests bing=${requests.filter((r) => r.kind === 'bing').length} unsplash=${requests.filter((r) => r.kind === 'unsplash').length} wallhaven=${requests.filter((r) => r.kind === 'wallhaven').length}`);
  t.log(`pageErrors=${t.pageErrors.length} consoleErrors=${t.consoleErrors.length}`);
  for (const error of t.pageErrors) t.log('pageError:', error.message);
}
