// QA：下载原图（Bing / 本地图片）。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const FIXTURES = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../fixtures');
const LAYOUT_KEY = 'shining-layout-storage';

const DAYS = [
  { startdate: '20261116', urlbase: '/th?id=OHR.Dl', title: '下载测试', copyright: '下载版权（Example）', copyrightlink: 'https://example.com/dl' },
];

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

const downloadFromMenu = async (t, label) => {
  await t.page.getByTitle('更多').click();
  await t.page.getByRole('button', { name: '下载原图', exact: true }).waitFor({ state: 'visible' });
  const promise = t.page.waitForEvent('download', { timeout: 15_000 }).catch(() => null);
  await t.page.getByRole('button', { name: '下载原图', exact: true }).click();
  const download = await promise;
  if (!download) {
    t.log(`${label} DOWNLOAD FAILED: no download event`);
    return null;
  }
  const failure = await download.failure();
  const file = path.join(t.outDir, `${label}-${download.suggestedFilename()}`);
  await download.saveAs(file);
  const size = fs.statSync(file).size;
  t.log(label, JSON.stringify({ name: download.suggestedFilename(), size, failure }));
  return { name: download.suggestedFilename(), size, failure };
};

export default async function qaDownload(t) {
  await t.route('**/HPImageArchive.aspx*', (_route, request) => ({
    contentType: 'application/json',
    body: JSON.stringify({ images: new URL(request.url()).searchParams.get('idx') === '0' ? DAYS : [] }),
  }));
  await t.route('**/*_UHD.jpg', () => ({ path: path.join(FIXTURES, 'wallpaper-bing.jpg') }));

  await t.clearAll();
  await t.seedStorage({ [LAYOUT_KEY]: JSON.stringify({ state: state('bing'), version: 5 }) });
  await t.reload();
  await t.page.getByText('下载测试 · Bing', { exact: true }).waitFor({ timeout: 30_000 });
  const bing = await downloadFromMenu(t, 'bing');
  t.assert(bing && !bing.failure && bing.size > 50 * 1024, `Bing 下载原图异常: ${JSON.stringify(bing)}`);
  t.assert(bing.name === 'shining-bing-20261116.jpg', `Bing 下载文件名异常: ${bing.name}`);

  // 本地图片
  await t.clearAll();
  await t.seedStorage({ [LAYOUT_KEY]: JSON.stringify({ state: state('local'), version: 5 }) });
  await t.reload();
  await t.page.locator('[data-testid="settings-trigger"]').click();
  await t.page.getByTestId('settings-drawer').waitFor({ state: 'visible' });
  await t.page.getByTestId('local-file-input').setInputFiles(path.join(FIXTURES, 'bright-snow.jpg'));
  await t.page.waitForFunction(() => document.querySelectorAll('[data-testid="local-tile"]').length === 1, undefined, { timeout: 30_000 });
  await t.page.getByTestId('local-tile').first().locator('button').first().click();
  await t.page.keyboard.press('Escape');
  await t.page.getByTestId('settings-drawer').waitFor({ state: 'hidden' });
  await t.page.waitForTimeout(800);
  const local = await downloadFromMenu(t, 'local');
  t.assert(local && !local.failure && local.size > 1024, `本地下载原图异常: ${JSON.stringify(local)}`);
  t.assert(local.name === 'bright-snow.jpg', `本地图片下载应使用原始标题文件名，实际 ${local.name}`);
  t.log(`content-type unexpected? bing=${bing.name} local=${local.name}`);
  await t.shot('F0-download-local');
}
