import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const FIXTURE_IMAGE = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../fixtures/wallpaper-bing.jpg',
);

const DAYS = [
  {
    startdate: '20261116',
    urlbase: '/th?id=OHR.TestA',
    title: '测试壁纸 A',
    copyright: '测试版权 A（Example）',
    copyrightlink: 'https://example.com/a',
  },
  {
    startdate: '20261115',
    urlbase: '/th?id=OHR.TestB',
    title: '测试壁纸 B',
    copyright: '测试版权 B（Example）',
    copyrightlink: 'https://example.com/b',
  },
  {
    startdate: '20261114',
    urlbase: '/th?id=OHR.TestC',
    title: '测试壁纸 C',
    copyright: '测试版权 C（Example）',
    copyrightlink: 'https://example.com/c',
  },
];

export default async function wallpaperBing(t) {
  t.assert(fs.existsSync(FIXTURE_IMAGE), `缺少壁纸 fixture: ${FIXTURE_IMAGE}`);
  t.assert(fs.statSync(FIXTURE_IMAGE).size >= 50 * 1024, 'Bing fixture 必须 ≥ 50KB');

  await t.route('**/HPImageArchive.aspx*', (_route, request) => {
    const idx = new URL(request.url()).searchParams.get('idx');
    return {
      contentType: 'application/json',
      body: JSON.stringify({ images: idx === '0' ? DAYS : [] }),
    };
  });
  await t.route('**/*_UHD.jpg', () => ({ path: FIXTURE_IMAGE }));

  await t.clearAll();
  await t.reload();

  await t.page.getByTestId('wallpaper-controls').waitFor({ state: 'visible' });
  await t.page
    .getByTestId('wallpaper-info')
    .getByText('测试壁纸 A · Bing', { exact: true })
    .waitFor({ timeout: 30_000 });
  await t.page.waitForSelector('[data-testid="wallpaper-image"]', { timeout: 30_000 });

  const raw = await t.evalExt(async (key) => (await chrome.storage.local.get(key))[key], 'shining-layout-storage');
  t.assert(typeof raw === 'string', 'chrome.storage.local 中没有 shining-layout-storage');
  t.assert(raw.length < 65536, `持久化体积过大: ${raw.length}`);
  t.assert(!raw.includes('data:image'), '持久化内容包含 data:image');

  await t.shot('bing');
  t.log(`storage ${raw.length} bytes, title 测试壁纸 A`);
}
