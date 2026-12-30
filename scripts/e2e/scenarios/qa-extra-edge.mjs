// QA 补充：远程收藏进入 v2 备份；跨页固定无空位时提示且布局不变。
import fs from 'node:fs';
import path from 'node:path';

const LAYOUT_KEY = 'shining-layout-storage';
const DAYS = [
  { startdate: '20261116', urlbase: '/th?id=OHR.Ex1', title: '导出收藏 A', copyright: '版权 A（Example）', copyrightlink: 'https://example.com/a' },
  { startdate: '20261115', urlbase: '/th?id=OHR.Ex2', title: '导出收藏 B', copyright: '版权 B（Example）', copyrightlink: 'https://example.com/b' },
];

const baseWallpaper = {
  source: 'bing', rotation: 'manual', paused: false, bingMarket: 'zh-CN', unsplashKey: '', unsplashTopic: 'wallpapers',
  unsplashCustom: '', unsplashOrder: 'popular', wallhavenTopic: 'landscape', wallhavenCustom: '',
  wallhavenRange: '1M', colorId: 'mist', customColor: '', dim: 15, blur: 0,
};

const makeState = (pages = []) => ({
  pages,
  currentPage: 0,
  general: { searchEngine: 'google', customSearchTemplate: 'https://www.google.com/search?q=%s', openInNewTab: true },
  wallpaper: baseWallpaper,
  appearance: { labelStyle: 'auto', showLabels: true, iconSize: 'md' },
  widgets: {
    clock: { hour24: true, showSeconds: false, showLunar: true },
    weather: { locationMode: 'city', city: null },
    search: { suggest: true },
  },
});

export default async function qaExtraEdge(t) {
  await t.page.addInitScript(() => {
    try {
      Object.defineProperty(window, 'showSaveFilePicker', { value: undefined, configurable: true, writable: true });
    } catch {
      /* ignore */
    }
  });
  await t.route('**/HPImageArchive.aspx*', (_route, request) => ({
    contentType: 'application/json',
    body: JSON.stringify({ images: new URL(request.url()).searchParams.get('idx') === '0' ? DAYS : [] }),
  }));
  await t.route('**/*_UHD.jpg', () => ({ path: 'scripts/e2e/fixtures/wallpaper-bing.jpg' }));

  // 1. 远程收藏进入备份
  await t.clearAll();
  await t.seedStorage({ [LAYOUT_KEY]: JSON.stringify({ state: makeState(), version: 5 }) });
  await t.reload();
  await t.page.getByText('导出收藏 A · Bing', { exact: true }).waitFor({ timeout: 30_000 });
  await t.page.getByTitle('收藏').click();
  await t.page.getByTestId('toaster').getByText(/已收藏/).first().waitFor({ timeout: 10_000 });
  await t.page.locator('[data-testid="settings-trigger"]').click();
  await t.page.getByTestId('settings-tab-data').click();
  const downloadPromise = t.page.waitForEvent('download', { timeout: 20_000 });
  await t.page.getByRole('button', { name: '导出备份' }).click();
  const download = await downloadPromise;
  const file = path.join(t.outDir, 'remote-favorite-backup.json');
  await download.saveAs(file);
  const backup = JSON.parse(fs.readFileSync(file, 'utf8'));
  t.log('REMOTE FAVORITE BACKUP', JSON.stringify({
    favoriteCount: backup.wallpaperLibrary?.favorites?.length,
    favorites: backup.wallpaperLibrary?.favorites?.map((item) => ({ id: item.id, title: item.title, favorite: item.favorite })),
    localCount: backup.wallpaperLibrary?.local?.length,
  }));
  t.assert(backup.wallpaperLibrary.favorites.length === 1, `远程收藏应写入 favorites 数组，实际 ${backup.wallpaperLibrary.favorites.length}`);
  t.assert(backup.wallpaperLibrary.favorites[0].favorite === true, '远程收藏 meta.favorite 应为 true');
  await t.page.keyboard.press('Escape');

  // 2. 跨页固定无空位
  const fullPage = (prefix) => {
    const items = [];
    for (let y = 0; y < 8; y += 1) {
      for (let x = 0; x < 16; x += 1) {
        items.push({ i: `${prefix}-${x}-${y}`, x, y, w: 1, h: 1, type: 'shortcut', pinned: false, data: { title: `${prefix}${x}${y}`, url: `https://${prefix}${x}${y}.example` } });
      }
    }
    return items;
  };
  await t.clearAll();
  await t.seedStorage({ [LAYOUT_KEY]: JSON.stringify({ state: makeState([fullPage('p1'), fullPage('p2')]), version: 5 }) });
  await t.reload();
  await t.page.waitForSelector('.layout');
  await t.page.locator('button[title="编辑布局"]').click();
  await t.page.waitForTimeout(300);
  const target = t.page.locator('[data-widget-id="p1-0-0"]');
  await target.locator('button[title="固定到所有页面"]').click();
  await t.page.waitForTimeout(500);
  const toast = await t.page.getByTestId('toaster').innerText().catch(() => '');
  const stored = await t.evalExt(async (key) => JSON.parse((await chrome.storage.local.get(key))[key]).state.pages, LAYOUT_KEY);
  const pinnedCount = stored.flat().filter((item) => item.pinned).length;
  t.log('CROSS PIN FULL', JSON.stringify({ toast, pinnedCount, pages: stored.map((page) => page.length) }));
  t.assert(pinnedCount === 0, '无空位时不应固定');
  t.assert(toast.includes('其它页面'), `无空位时应提示其它页面占用，实际 ${toast}`);
  await t.shot('I0-pin-full');
}
