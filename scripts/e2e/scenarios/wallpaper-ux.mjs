import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DIR = path.dirname(fileURLToPath(import.meta.url));
const FIXTURES = path.resolve(DIR, '../fixtures');
const BING_FIXTURE = path.join(FIXTURES, 'wallpaper-bing.jpg');
const WALLHAVEN_FIXTURE = path.join(FIXTURES, 'wallhaven-4k.jpg');
const SNOW_FIXTURE = path.join(FIXTURES, 'bright-snow.jpg');
const LAYOUT_KEY = 'shining-layout-storage';

const DAYS = ['20261116', '20261115', '20261114'].map((startdate, index) => ({
  startdate,
  urlbase: `/th?id=OHR.Ux${index}`,
  title: `测试壁纸 ${String.fromCharCode(65 + index)}`,
  copyright: `测试版权 ${String.fromCharCode(65 + index)}（Example）`,
  copyrightlink: `https://example.com/ux${index}`,
}));

const photo = (variant) => {
  const latest = variant === 'latest';
  const id = latest ? 'p2' : 'p1';
  return {
    id,
    width: 3840,
    height: 2160,
    alt_description: latest ? 'night sky' : 'mountain lake',
    description: '',
    user: { name: latest ? 'Bob' : 'Alice' },
    urls: { raw: `https://images.unsplash.com/photo-${id}` },
    links: {
      html: `https://unsplash.com/photos/${id}`,
      download_location: `https://api.unsplash.com/photos/${id}/download`,
    },
  };
};

const defaultWallpaper = {
  source: 'bing',
  rotation: 'session',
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
};

const seed = async (t, wallpaper = {}) => {
  await t.clearAll();
  const state = {
    pages: [[]],
    currentPage: 0,
    general: {
      searchEngine: 'google',
      customSearchTemplate: 'https://www.google.com/search?q=%s',
      openInNewTab: true,
    },
    wallpaper: { ...defaultWallpaper, ...wallpaper },
    appearance: { labelStyle: 'auto', showLabels: true, iconSize: 'md' },
    widgets: {
      clock: { hour24: true, showSeconds: false, showLunar: true },
      weather: { locationMode: 'city', city: null },
      search: { suggest: true },
    },
  };
  await t.seedStorage({ [LAYOUT_KEY]: JSON.stringify({ state, version: 5 }) });
  await t.reload();
};

const info = async (t, expected, timeout = 45_000) => {
  await t.page.waitForFunction(
    (value) => document.querySelector('[data-testid="wallpaper-info"]')?.textContent?.includes(value),
    expected,
    { timeout },
  );
  const tag = await t.page.getByTestId('wallpaper-info').evaluate((element) => element.tagName);
  t.assert(tag === 'SPAN', `控件信息不应是链接，实际 ${tag}`);
};

const waitPaused = (t, paused) =>
  t.page.waitForFunction(
    async ({ key, value }) => {
      const raw = (await chrome.storage.local.get(key))[key];
      if (!raw) return false;
      return JSON.parse(raw).state.wallpaper.paused === value;
    },
    { key: LAYOUT_KEY, value: paused },
    { timeout: 10_000 },
  );

const openSettings = async (t) => {
  await t.page.locator('[data-testid="settings-trigger"]').click();
  await t.page.getByTestId('settings-drawer').waitFor({ state: 'visible' });
  await t.page.getByTestId('settings-tab-wallpaper').click();
};

const clearToasts = async (t) => {
  for (let attempt = 0; attempt < 40; attempt += 1) {
    if ((await t.page.getByTestId('toaster').count()) === 0) return;
    await t.page.waitForTimeout(150);
  }
};

const toast = (t, text) => t.page.getByTestId('toaster').getByText(text, { exact: true });

const closeSettings = async (t) => {
  await t.page.keyboard.press('Escape');
  await t.page.getByTestId('settings-drawer').waitFor({ state: 'hidden' });
};

const scrollTo = async (t, testId) => {
  await t.page.getByTestId(testId).scrollIntoViewIfNeeded();
  await t.page.waitForTimeout(150);
};

const sectionOrder = (t) =>
  t.page.$$eval('[data-testid^="wallpaper-section-"]', (elements) =>
    elements.map((element) => element.getAttribute('data-testid')),
  );

const closeMenu = async (t) => {
  await t.page.mouse.click(12, 12);
  await t.page.waitForTimeout(100);
};


export default async function wallpaperUx(t) {
  let unsplashApiRequests = 0;
  const reportUrls = [];

  await t.route('**/HPImageArchive.aspx*', (_route, request) => {
    const idx = new URL(request.url()).searchParams.get('idx');
    return {
      contentType: 'application/json',
      body: JSON.stringify({ images: idx === '0' ? DAYS : [] }),
    };
  });
  await t.route('**/*_UHD.jpg', () => ({ path: BING_FIXTURE }));

  await t.route('https://api.unsplash.com/**', (_route, request) => {
    const url = new URL(request.url());
    if (url.pathname.endsWith('/download')) {
      reportUrls.push(url.href);
      return {
        contentType: 'application/json',
        body: JSON.stringify({ url: 'https://images.unsplash.com/photo-p1' }),
      };
    }
    unsplashApiRequests += 1;
    if (url.pathname === '/search/photos') {
      return {
        contentType: 'application/json',
        body: JSON.stringify({ results: [photo('popular')], total_pages: 1 }),
      };
    }
    const latest = url.searchParams.get('order_by') === 'latest';
    return {
      contentType: 'application/json',
      body: JSON.stringify([photo(latest ? 'latest' : 'popular')]),
    };
  });
  await t.route('https://images.unsplash.com/**', () => ({ path: BING_FIXTURE }));

  await t.route('https://wallhaven.cc/api/v1/search*', () => ({
    contentType: 'application/json',
    body: JSON.stringify({
      data: [
        {
          id: 'uxwh',
          url: 'https://wallhaven.cc/w/uxwh',
          path: 'https://w.wallhaven.cc/full/uxwh.jpg',
          dimension_x: 3840,
          dimension_y: 2160,
          file_size: 4_000_000,
        },
      ],
      meta: { last_page: 1 },
    }),
  }));
  await t.route('https://w.wallhaven.cc/**', () => ({ path: WALLHAVEN_FIXTURE }));

  await seed(t);

  // --- X-08 idle opacity + unfixed control snapshot ------------------------
  await info(t, '测试壁纸 A · Bing');
  await t.page.mouse.move(4, 4);
  await t.page.waitForTimeout(3200);
  const idleLock = await t.page.getByTestId('wallpaper-lock').evaluate((el) => getComputedStyle(el).opacity);
  const idleHeart = await t.page.getByTitle('收藏').evaluate((el) => getComputedStyle(el).opacity);
  t.assert(idleLock === '0.6', `未固定时 🔒 空闲不透明度应为 0.6，实际 ${idleLock}`);
  t.assert(idleHeart === '0.6', `收藏按钮空闲不透明度应为 0.6，实际 ${idleHeart}`);
  await clearToasts(t);
  await t.shot('controls-unfixed');

  // --- K-10 first favorite hint ------------------------------------------
  await t.page.getByTitle('收藏').click();
  await toast(t, '已收藏，可在 设置 → 壁纸 → 我的收藏 中查看').waitFor();
  await t.page.getByTitle('取消收藏').click();
  await toast(t, '已取消收藏').waitFor();
  await t.page.getByTitle('收藏').click();
  await toast(t, '已收藏').waitFor();

  // --- K-06 fixed + manual next keeps paused ------------------------------
  await t.page.getByTestId('wallpaper-lock').click();
  await toast(t, '已固定这张壁纸，不会自动更换').waitFor();
  await waitPaused(t, true);
  await t.page.getByTitle('下一张').click();
  await info(t, '测试壁纸 B · Bing');
  await waitPaused(t, true);
  t.assert(
    (await t.page.getByTestId('wallpaper-lock').getAttribute('title')) === '取消固定',
    '固定后锁按钮 title 应为取消固定',
  );

  // --- X-08 fixed lock stays lit -----------------------------------------
  await t.page.mouse.move(4, 4);
  await t.page.waitForTimeout(3200);
  const fixedLock = await t.page.getByTestId('wallpaper-lock').evaluate((el) => getComputedStyle(el).opacity);
  const fixedHeart = await t.page.getByTitle('收藏').evaluate((el) => getComputedStyle(el).opacity);
  t.assert(fixedLock === '1', `已固定时 🔒 不透明度应为 1，实际 ${fixedLock}`);
  t.assert(fixedHeart === '0.6', `已固定时其它按钮应回到 0.6，实际 ${fixedHeart}`);
  await clearToasts(t);
  await t.shot('controls-fixed');

  // Unfix, then build A→B→C history for K-08.
  await t.page.getByTestId('wallpaper-lock').click();
  await toast(t, '已恢复自动更换').waitFor();
  await waitPaused(t, false);
  await t.page.getByTitle('下一张').click();
  await info(t, '测试壁纸 C · Bing');

  await openSettings(t);
  await t.page.waitForFunction(
    () => document.querySelectorAll('[data-testid="recent-item"]').length === 3,
    undefined,
    { timeout: 15_000 },
  );
  const recentTitles = await t.page.$$eval('[data-testid="recent-item"]', (elements) =>
    elements.map((element) => element.querySelector('button')?.getAttribute('title')),
  );
  t.assert(
    JSON.stringify(recentTitles) === JSON.stringify(['测试壁纸 C', '测试壁纸 B', '测试壁纸 A']),
    `最近显示顺序异常: ${recentTitles}`,
  );
  await t.page.getByTestId('recent-item').nth(2).locator('button').first().click();
  await info(t, '测试壁纸 A · Bing');
  await clearToasts(t);
  await t.shot('settings-bing');

  const bingSections = await sectionOrder(t);
  t.assert(
    JSON.stringify(bingSections) ===
      JSON.stringify([
        'wallpaper-section-current',
        'wallpaper-section-recent',
        'wallpaper-section-sources',
        'wallpaper-section-options',
        'wallpaper-section-rotation',
        'wallpaper-section-effects',
        'wallpaper-section-storage',
      ]),
    `Bing 分栏顺序异常: ${bingSections}`,
  );

  // --- U-05 Unsplash without a key: no request, prompt visible -------------
  await t.page.getByTestId('wallpaper-source-unsplash').click();
  await t.page.getByTestId('unsplash-key-input').waitFor({ state: 'visible' });
  await t.page.getByText('填写 Access Key 后开始下载', { exact: true }).waitFor();
  await t.page.waitForTimeout(1200);
  t.assert(unsplashApiRequests === 0, `未填写 key 时不应请求 Unsplash，实际 ${unsplashApiRequests} 次`);
  await info(t, '测试壁纸 A · Bing');
  await scrollTo(t, 'wallpaper-section-options');
  await clearToasts(t);
  await t.shot('settings-unsplash-nokey');

  // --- U-08/U-09 Unsplash with key: attribution + download report ----------
  await t.page.getByTestId('unsplash-key-input').fill('demo-key-1234');
  await t.page.getByTestId('unsplash-key-input').press('Enter');
  await info(t, 'Alice · Unsplash');
  const masked = await t.page.getByTestId('unsplash-key-status').textContent();
  t.assert(masked?.includes('••••1234') === true, `key 掩码异常: ${masked}`);
  t.assert(!masked?.includes('demo-key-1234'), '界面不应回显完整 key');
  await scrollTo(t, 'wallpaper-section-options');
  await clearToasts(t);
  await t.shot('settings-unsplash-key');

  await closeSettings(t);
  await t.page.getByTitle('更多').click();
  const download = t.page.waitForEvent('download', { timeout: 8_000 }).catch(() => null);
  await t.page.getByRole('button', { name: '下载原图', exact: true }).click();
  await download;
  for (let attempt = 0; attempt < 50 && reportUrls.length === 0; attempt += 1) {
    await t.page.waitForTimeout(100);
  }
  t.assert(reportUrls.length === 1, `下载原图应上报 1 次 download_location，实际 ${reportUrls.length}`);

  // --- K-09 banner + X-01 sort change unpauses -----------------------------
  await openSettings(t);
  await scrollTo(t, 'wallpaper-section-current');
  await t.page
    .getByTestId('wallpaper-section-current')
    .getByRole('button', { name: '固定', exact: true })
    .click();
  await waitPaused(t, true);
  t.assert((await t.page.getByTestId('paused-banner').count()) === 1, '固定后应显示提示条');
  t.assert(
    (await t.page.getByTestId('paused-banner').innerText()).includes('已固定当前壁纸'),
    `固定提示条应显示 已固定当前壁纸，实际 ${await t.page.getByTestId('paused-banner').innerText()}`,
  );
  t.assert((await t.page.getByTestId('badge-paused').count()) === 1, '固定后应显示已固定徽标');
  t.assert(
    await t.page.getByTestId('rotation-select').isDisabled(),
    '固定后更换频率下拉应置灰',
  );

  await scrollTo(t, 'wallpaper-section-options');
  await t.page.getByTestId('unsplash-order-latest').click();
  await info(t, 'Bob · Unsplash');
  await waitPaused(t, false);
  t.assert((await t.page.getByTestId('paused-banner').count()) === 0, '切换排序后应取消固定');
  t.assert(!(await t.page.getByTestId('rotation-select').isDisabled()), '取消固定后下拉应可用');

  // --- K-07 switching source cancels fixed ---------------------------------
  await scrollTo(t, 'wallpaper-section-current');
  await t.page
    .getByTestId('wallpaper-section-current')
    .getByRole('button', { name: '固定', exact: true })
    .click();
  await waitPaused(t, true);
  await scrollTo(t, 'wallpaper-section-sources');
  await t.page.getByTestId('wallpaper-source-wallhaven').click();
  await info(t, '3840×2160 · Wallhaven');
  await waitPaused(t, false);
  await scrollTo(t, 'wallpaper-section-options');
  await clearToasts(t);
  await t.shot('settings-wallhaven');

  // --- favorites source screenshot + wording ------------------------------
  await scrollTo(t, 'wallpaper-section-current');
  await t.page
    .getByTestId('wallpaper-section-current')
    .getByRole('button', { name: '收藏', exact: true })
    .click();
  await toast(t, '已收藏').waitFor();
  await scrollTo(t, 'wallpaper-section-sources');
  await t.page.getByTestId('wallpaper-source-favorites').click();
  await info(t, '3840×2160 · Wallhaven');
  await scrollTo(t, 'wallpaper-section-options');
  await clearToasts(t);
  await t.shot('settings-favorites');

  await closeSettings(t);
  await t.page.getByTitle('更多').click();
  await t.page.getByRole('button', { name: '移出收藏并换一张', exact: true }).waitFor();
  await clearToasts(t);
  await t.shot('menu-favorites');
  await closeMenu(t);

  // --- X-02 Bing wording ---------------------------------------------------
  await openSettings(t);
  await scrollTo(t, 'wallpaper-section-sources');
  await t.page.getByTestId('wallpaper-source-bing').click();
  await info(t, '· Bing');
  await closeSettings(t);
  await t.page.getByTitle('更多').click();
  await t.page.getByRole('button', { name: '不喜欢这张', exact: true }).waitFor();
  await clearToasts(t);
  await t.shot('menu-bing');
  await closeMenu(t);

  // --- local source: X-02 wording, X-03 delete confirm, X-05 info ----------
  await openSettings(t);
  await scrollTo(t, 'wallpaper-section-sources');
  await t.page.getByTestId('wallpaper-source-local').click();
  await t.page.getByTestId('local-file-input').setInputFiles([BING_FIXTURE, SNOW_FIXTURE]);
  await t.page.waitForFunction(
    () => document.querySelectorAll('[data-testid="local-tile"]').length === 2,
    undefined,
    { timeout: 30_000 },
  );
  await t.page.getByTestId('local-tile').first().locator('button').first().click();
  await info(t, 'bright-snow · 本地图片');
  await scrollTo(t, 'wallpaper-section-options');
  await clearToasts(t);
  await t.shot('settings-local');

  await closeSettings(t);
  await t.page.getByTitle('更多').click();
  await t.page.getByRole('button', { name: '从本地图库删除', exact: true }).waitFor();
  await clearToasts(t);
  await t.shot('menu-local');
  t.page.once('dialog', async (dialog) => {
    t.assert(dialog.message() === '从本地图库删除这张图片？', `本地删除确认文案异常: ${dialog.message()}`);
    await dialog.dismiss();
  });
  await t.page.getByRole('button', { name: '从本地图库删除', exact: true }).click();
  await t.page.waitForTimeout(300);
  await t.page.getByTitle('更多').click();
  t.page.once('dialog', async (dialog) => dialog.accept());
  await t.page.getByRole('button', { name: '从本地图库删除', exact: true }).click();
  await toast(t, '已从本地图库删除').waitFor();
  await info(t, 'wallpaper-bing · 本地图片');

  await openSettings(t);
  await scrollTo(t, 'wallpaper-section-options');
  const remaining = await t.page.getByTestId('local-tile').count();
  t.assert(remaining === 1, `本地删除后应剩 1 张，实际 ${remaining}`);
  const tile = t.page.getByTestId('local-tile').first();
  await tile.hover();
  t.page.once('dialog', async (dialog) => dialog.dismiss());
  await tile.getByTitle('删除').click();
  await t.page.waitForTimeout(300);
  t.assert((await t.page.getByTestId('local-tile').count()) === 1, '取消删除后本地图库应不变');

  // --- pure color: screenshot, X-07, X-06 ---------------------------------
  await scrollTo(t, 'wallpaper-section-sources');
  await t.page.getByTestId('wallpaper-source-color').click();
  await t.page.getByTestId('wallpaper-color').waitFor({ state: 'visible' });
  await scrollTo(t, 'wallpaper-section-options');
  await clearToasts(t);
  await t.shot('settings-color');
  const colorSections = await sectionOrder(t);
  t.assert(
    JSON.stringify(colorSections) ===
      JSON.stringify([
        'wallpaper-section-current',
        'wallpaper-section-recent',
        'wallpaper-section-sources',
        'wallpaper-section-options',
        'wallpaper-section-storage',
      ]),
    `纯色分栏顺序异常: ${colorSections}`,
  );

  await closeSettings(t);
  await t.page.mouse.click(200, 200, { button: 'right' });
  const colorMenu = await t.page.getByTestId('context-menu').innerText();
  t.assert(colorMenu.includes('壁纸设置…'), '纯色右键菜单缺少壁纸设置…');
  for (const label of ['上一张壁纸', '下一张壁纸', '固定当前壁纸', '收藏壁纸', '下载壁纸原图']) {
    t.assert(!colorMenu.includes(label), `纯色右键菜单不应包含 ${label}`);
  }
  await clearToasts(t);
  await t.shot('context-color');
  await closeMenu(t);

  // --- image right-click order + X-05 Bing info ----------------------------
  await openSettings(t);
  await scrollTo(t, 'wallpaper-section-sources');
  await t.page.getByTestId('wallpaper-source-bing').click();
  await info(t, '· Bing');
  const bingInfo = await t.page.getByTestId('wallpaper-info').innerText();
  t.assert(
    /^测试壁纸 [ABC] · Bing$/.test(bingInfo.trim()),
    `X-05 Bing 控件信息应完整为 <标题> · Bing，实际 ${JSON.stringify(bingInfo)}`,
  );
  await closeSettings(t);
  await t.page.mouse.click(200, 200, { button: 'right' });
  const imageMenu = await t.page.getByTestId('context-menu').innerText();
  const favoriteLabel = imageMenu.includes('收藏壁纸') ? '收藏壁纸' : '取消收藏';
  const order = ['上一张壁纸', '下一张壁纸', '固定当前壁纸', favoriteLabel, '下载壁纸原图', '壁纸设置…'];
  const positions = order.map((label) => imageMenu.indexOf(label));
  t.assert(positions.every((position) => position >= 0), `右键菜单缺少项: ${imageMenu}`);
  t.assert(
    positions.every((position, index) => index === 0 || position > positions[index - 1]),
    `右键菜单顺序异常: ${imageMenu}`,
  );
  await clearToasts(t);
  await t.shot('context-image');
  await closeMenu(t);

  t.log(`unsplash requests ${unsplashApiRequests}, download reports ${reportUrls.length}`);

  const montage = path.resolve(DIR, '../montage.mjs');
  execFileSync(process.execPath, [montage, t.outDir, '--cols', '3', '--out', 'wallpaper-ux-montage.png'], {
    stdio: 'inherit',
  });
  t.log('wallpaper-ux screenshots + wallpaper-ux-montage.png');
}
