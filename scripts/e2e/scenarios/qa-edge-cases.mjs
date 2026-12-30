// QA 边界：离线首开、空图库、快速连点、下载中切来源、下一张失败、多标签 session、固定后刷新、长文本截断。
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const FIXTURES = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../fixtures');
const FILES = ['wallpaper-bing.jpg', 'bright-snow.jpg', 'white.jpg', 'black.jpg', 'test-wallpaper.png', 'wallhaven-4k.jpg'].map((name) =>
  path.join(FIXTURES, name),
);
const LAYOUT_KEY = 'shining-layout-storage';

const DAYS = ['20261116', '20261115', '20261114'].map((startdate, index) => ({
  startdate,
  urlbase: `/th?id=OHR.Edge${index}`,
  title: `边缘壁纸 ${String.fromCharCode(65 + index)}`,
  copyright: `边缘版权 ${String.fromCharCode(65 + index)}（Example）`,
  copyrightlink: `https://example.com/edge${index}`,
}));

const baseState = (wallpaper = {}, pages = [[]]) => ({
  pages,
  currentPage: 0,
  general: { searchEngine: 'google', customSearchTemplate: 'https://www.google.com/search?q=%s', openInNewTab: true },
  wallpaper: {
    source: 'bing', rotation: 'session', paused: false, bingMarket: 'zh-CN', unsplashKey: '', unsplashTopic: 'wallpapers',
    unsplashCustom: '', unsplashOrder: 'popular', wallhavenTopic: 'landscape', wallhavenCustom: '',
    wallhavenRange: '1M', colorId: 'mist', customColor: '', dim: 15, blur: 0, ...wallpaper,
  },
  appearance: { labelStyle: 'auto', showLabels: true, iconSize: 'md' },
  widgets: {
    clock: { hour24: true, showSeconds: false, showLunar: true },
    weather: { locationMode: 'city', city: null },
    search: { suggest: true },
  },
});

const openSettings = async (t, tab = 'wallpaper') => {
  await t.page.locator('[data-testid="settings-trigger"]').click();
  await t.page.getByTestId('settings-drawer').waitFor({ state: 'visible' });
  await t.page.getByTestId(`settings-tab-${tab}`).click();
};

const closeSettings = async (t) => {
  await t.page.keyboard.press('Escape');
  await t.page.getByTestId('settings-drawer').waitFor({ state: 'hidden' });
};

const seed = async (t, state) => {
  await t.clearAll();
  await t.seedStorage({ [LAYOUT_KEY]: JSON.stringify({ state, version: 5 }) });
  await t.reload();
  await t.page.waitForSelector('[data-testid="settings-trigger"]');
};

export default async function qaEdgeCases(t) {
  // ---------- 1. 离线首次打开 ----------
  await t.clearAll();
  await t.reload();
  await t.page.getByTestId('wallpaper-controls').waitFor({ state: 'visible' });
  await t.page.waitForTimeout(1500);
  const offlineText = await t.page.getByTestId('wallpaper-controls').innerText();
  t.log('OFFLINE CONTROLS', JSON.stringify(offlineText));
  const offlineColor = await t.page.getByTestId('wallpaper-color').count();
  t.log('OFFLINE COLOR LAYER', offlineColor);
  await t.shot('40-offline-first-open');
  await openSettings(t);
  await t.page.getByTestId('source-status').waitFor({ state: 'visible' });
  await t.page.waitForTimeout(1500);
  const status = await t.page.getByTestId('source-status').innerText();
  t.log('OFFLINE SOURCE STATUS', JSON.stringify(status));
  if (/Failed to fetch|NetworkError|net::/i.test(status)) t.log('ISSUE 离线错误原因未中文化（DESIGN §8.3/PRD §5）');
  await t.shot('41-offline-settings');
  await closeSettings(t);

  // ---------- 2. 空收藏 / 空本地 ----------
  await seed(t, baseState({ source: 'color', rotation: 'manual', colorId: 'midnight' }));
  await openSettings(t);
  await t.page.getByTestId('wallpaper-source-favorites').click();
  await t.page.getByText('还没有收藏。看到喜欢的壁纸，点右下角 ♡ 收藏', { exact: true }).waitFor();
  const colorStill = await t.page.getByTestId('wallpaper-color').count();
  t.log('EMPTY FAVORITES color layer', colorStill);
  t.assert(colorStill === 1, '切到空收藏来源后应保持旧壁纸（当前为纯色）');
  await t.shot('42-empty-favorites');
  await t.page.getByTestId('wallpaper-source-local').click();
  await t.page.getByText('添加几张你喜欢的图片，将按更换频率轮换', { exact: true }).waitFor();
  await t.assert((await t.page.getByTestId('local-add').count()) === 1, '空本地图库应显示添加图片入口');
  await t.shot('43-empty-local');
  await closeSettings(t);

  // ---------- 3. 本地图库 + 快速连点下一张 ----------
  await openSettings(t);
  await t.page.getByTestId('local-file-input').setInputFiles(FILES);
  await t.page.waitForFunction(() => document.querySelectorAll('[data-testid="local-tile"]').length === 6, undefined, { timeout: 60_000 });
  await t.page.getByTestId('local-tile').first().locator('button').first().click();
  await t.page.waitForSelector('[data-testid="wallpaper-controls"]', { state: 'visible', timeout: 30_000 });
  await closeSettings(t);
  const infoBeforeRapid = await t.page.getByTestId('wallpaper-info').innerText();
  const nextButton = t.page.getByTitle('下一张');
  for (let i = 0; i < 8; i += 1) {
    await nextButton.click({ noWaitAfter: true });
    await t.page.waitForTimeout(15);
  }
  await t.page.waitForTimeout(1200);
  const infoAfterRapid = await t.page.getByTestId('wallpaper-info').innerText();
  t.log('RAPID NEXT', JSON.stringify({ infoBeforeRapid, infoAfterRapid, toasts: await t.page.getByTestId('toaster').count() }));
  t.assert(infoAfterRapid.length > 0, '快速连点后信息区不应为空');
  await t.shot('44-rapid-next');

  // ---------- 4. 下载中切换来源 ----------
  let wallhavenRequests = 0;
  await t.route('https://wallhaven.cc/api/v1/search*', async () => {
    wallhavenRequests += 1;
    await new Promise((resolve) => setTimeout(resolve, 2200));
    return {
      contentType: 'application/json',
      body: JSON.stringify({
        data: [{ id: 'slow-wh', url: 'https://wallhaven.cc/w/slow', path: 'https://w.wallhaven.cc/full/slow.jpg', dimension_x: 3840, dimension_y: 2160, file_size: 4_000_000 }],
        meta: { last_page: 1 },
      }),
    };
  });
  await t.route('https://w.wallhaven.cc/**', () => ({ path: path.join(FIXTURES, 'wallhaven-4k.jpg') }));
  await t.route('**/HPImageArchive.aspx*', (_route, request) => ({
    contentType: 'application/json',
    body: JSON.stringify({ images: new URL(request.url()).searchParams.get('idx') === '0' ? DAYS : [] }),
  }));
  await t.route('**/*_UHD.jpg', () => ({ path: path.join(FIXTURES, 'wallpaper-bing.jpg') }));

  await seed(t, baseState({ source: 'bing', rotation: 'manual' }, [[{ i: 'sc-only', x: 0, y: 0, w: 1, h: 1, type: 'shortcut', pinned: false, data: { title: 'Only', url: 'https://only.example' } }]]));
  await t.page.getByText('边缘壁纸 A · Bing', { exact: true }).waitFor({ timeout: 30_000 });
  await openSettings(t);
  await t.page.getByTestId('wallpaper-source-wallhaven').click();
  await t.page.waitForTimeout(120);
  await t.page.getByTestId('wallpaper-source-bing').click();
  await t.page.waitForTimeout(3000);
  const infoAfterRace = await t.page.getByTestId('wallpaper-info').innerText();
  t.log('RACE SWITCH', JSON.stringify({ infoAfterRace, wallhavenRequests, status: await t.page.getByTestId('source-status').innerText() }));
  t.assert(infoAfterRace.includes('Bing'), `下载中切回 Bing 后不应显示 Wallhaven 图，实际 ${infoAfterRace}`);
  await t.shot('45-switch-during-download');
  await closeSettings(t);

  // ---------- 5. 下一张失败 ----------
  let unsplashRequests = 0;
  await t.route('https://api.unsplash.com/**', () => {
    unsplashRequests += 1;
    if (unsplashRequests > 1) return { status: 500, contentType: 'application/json', body: '{"errors":["boom"]}' };
    return {
      contentType: 'application/json',
      body: JSON.stringify([
        { id: 'only-photo', width: 3840, height: 2160, alt_description: 'only', description: '', user: { name: 'Solo' }, urls: { raw: 'https://images.unsplash.com/photo-only' }, links: { html: 'https://unsplash.com/p/only', download_location: 'https://api.unsplash.com/photos/only/download' } },
      ]),
    };
  });
  await t.route('https://images.unsplash.com/**', () => ({ path: path.join(FIXTURES, 'wallpaper-bing.jpg') }));
  await seed(t, baseState({ source: 'unsplash', rotation: 'manual', unsplashKey: 'qa-key-1234', unsplashTopic: 'wallpapers' }));
  await t.page.getByText('Solo · Unsplash', { exact: true }).waitFor({ timeout: 45_000 });
  const beforeFail = await t.page.getByTestId('wallpaper-info').innerText();
  await t.page.getByTitle('下一张').click();
  await t.page.waitForTimeout(1800);
  const toastText = await t.page.getByTestId('toaster').innerText().catch(() => '');
  const afterFail = await t.page.getByTestId('wallpaper-info').innerText();
  t.log('NEXT FAIL', JSON.stringify({ beforeFail, afterFail, toastText, unsplashRequests }));
  t.assert(afterFail === beforeFail, `下一张失败后壁纸不应变化: ${beforeFail} -> ${afterFail}`);
  if (!/下一张壁纸获取失败/.test(toastText)) t.log('ISSUE 下一张失败未弹出规定 toast（DESIGN §1.2）');
  if (/Failed to fetch|NetworkError|net::/i.test(toastText)) t.log('ISSUE 失败原因未中文化');
  await t.shot('46-next-failed');

  // ---------- 6. 多标签 session 不换图 ----------
  await seed(t, baseState({ source: 'local', rotation: 'session' }));
  await openSettings(t);
  await t.page.getByTestId('local-file-input').setInputFiles(FILES.slice(0, 2));
  await t.page.waitForFunction(() => document.querySelectorAll('[data-testid="local-tile"]').length === 2, undefined, { timeout: 40_000 });
  await t.page.getByTestId('local-tile').first().locator('button').first().click();
  await closeSettings(t);
  await t.page.waitForSelector('[data-testid="wallpaper-info"]', { state: 'visible', timeout: 30_000 });
  await t.page.waitForTimeout(800);
  const tab1Info = await t.page.getByTestId('wallpaper-info').innerText();
  const tab2 = await t.openTab();
  await tab2.getByTestId('wallpaper-controls').waitFor({ state: 'visible' });
  await tab2.waitForTimeout(1200);
  const tab2Info = await tab2.getByTestId('wallpaper-info').innerText();
  t.log('SESSION TABS', JSON.stringify({ tab1Info, tab2Info }));
  if (tab1Info !== tab2Info) t.log(`ISSUE(session 新标签换图，需复现): ${tab1Info} vs ${tab2Info}`);
  await tab2.close();

  // ---------- 7. 固定后刷新保持 ----------
  const pinnedInfo = await t.page.getByTestId('wallpaper-info').innerText();
  await t.page.getByTestId('wallpaper-lock').click();
  await t.page.getByText('已固定这张壁纸，不会自动更换', { exact: true }).waitFor({ timeout: 10_000 });
  await t.reload();
  await t.page.waitForSelector('[data-testid="wallpaper-info"]', { timeout: 30_000 });
  await t.page.waitForTimeout(600);
  const afterPinReload = await t.page.getByTestId('wallpaper-info').innerText();
  const pausedAfterReload = await t.evalExt(async (key) => JSON.parse((await chrome.storage.local.get(key))[key]).state.wallpaper.paused, LAYOUT_KEY);
  t.log('PIN RELOAD', JSON.stringify({ pinnedInfo, afterPinReload, pausedAfterReload }));
  t.assert(afterPinReload === pinnedInfo, `固定后刷新壁纸不应变化: ${pinnedInfo} -> ${afterPinReload}`);
  t.assert(pausedAfterReload === true, '固定状态未持久化');
  await t.shot('47-pinned-reload');

  // ---------- 8. 长文本截断 ----------
  const longTitle = '这是一个用于验证截断效果的非常非常非常非常非常非常长的快捷方式标题'.repeat(2);
  await seed(
    t,
    baseState(
      { source: 'color', rotation: 'manual', colorId: 'cream' },
      [
        [
          { i: 'long', x: 0, y: 0, w: 1, h: 1, type: 'shortcut', pinned: false, data: { title: longTitle, url: 'https://long.example' } },
          { i: 'clock', x: 2, y: 0, w: 2, h: 2, type: 'clock', pinned: true, data: { variant: 'default' } },
        ],
      ],
    ),
  );
  await t.page.waitForSelector('.shining-label');
  const labelMetrics = await t.page.locator('.shining-label').first().evaluate((el) => {
    const style = getComputedStyle(el);
    return { clientWidth: el.clientWidth, scrollWidth: el.scrollWidth, textOverflow: style.textOverflow, whiteSpace: style.whiteSpace, width: el.getBoundingClientRect().width };
  });
  t.log('LONG LABEL', JSON.stringify(labelMetrics));
  t.assert(labelMetrics.scrollWidth >= labelMetrics.clientWidth, '标签宽度异常');
  t.assert(labelMetrics.textOverflow === 'ellipsis' && labelMetrics.whiteSpace === 'nowrap', `标签应单行截断: ${JSON.stringify(labelMetrics)}`);
  t.assert(labelMetrics.width <= 156, `标签最大宽应约 S+gap=155（2560 下 S=123 gap=32），实际 ${labelMetrics.width}`);
  await t.shot('48-long-label');

  // 长壁纸标题：信息区最大 420px
  await t.route('**/HPImageArchive.aspx*', (_route, request) => ({
    contentType: 'application/json',
    body: JSON.stringify({
      images: (new URL(request.url()).searchParams.get('idx') === '0' ? [{ ...DAYS[0], title: longTitle }] : []),
    }),
  }));
  await seed(t, baseState({ source: 'bing', rotation: 'manual' }));
  await t.page.getByTestId('wallpaper-info').waitFor({ state: 'visible', timeout: 30_000 });
  await t.page.waitForTimeout(500);
  const infoMetrics = await t.page.getByTestId('wallpaper-info').evaluate((el) => {
    const style = getComputedStyle(el);
    return { width: el.getBoundingClientRect().width, scrollWidth: el.scrollWidth, clientWidth: el.clientWidth, textOverflow: style.textOverflow };
  });
  t.log('LONG INFO', JSON.stringify(infoMetrics));
  t.assert(infoMetrics.width <= 421, `信息区最大宽应为 420px，实际 ${infoMetrics.width}`);
  t.assert(infoMetrics.textOverflow === 'ellipsis', '信息区应单行截断');
  await t.shot('49-long-info');

  t.log(`pageErrors=${t.pageErrors.length} consoleErrors=${t.consoleErrors.length}`);
  for (const error of t.pageErrors) t.log('pageError:', error.message);
}
