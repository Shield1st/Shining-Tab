import path from 'node:path';
import { fileURLToPath } from 'node:url';

const FIXTURE_IMAGE = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../fixtures/wallpaper-bing.jpg',
);

const days = ['20261116', '20261115', '20261114'].map((startdate, index) => ({
  startdate,
  urlbase: `/th?id=OHR.Set${index}`,
  title: `设置测试壁纸 ${index + 1}`,
  copyright: `设置测试版权 ${index + 1}（Example）`,
  copyrightlink: `https://example.com/set${index}`,
}));

const setRange = (page, testId, value) =>
  page.getByTestId(testId).evaluate((element, next) => {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
    setter?.call(element, String(next));
    element.dispatchEvent(new Event('input', { bubbles: true }));
    element.dispatchEvent(new Event('change', { bubbles: true }));
  }, value);

export default async function settings(t) {
  await t.route('**/HPImageArchive.aspx*', (_route, request) => ({
    contentType: 'application/json',
    body: JSON.stringify({ images: new URL(request.url()).searchParams.get('idx') === '0' ? days : [] }),
  }));
  await t.route('**/*_UHD.jpg', () => ({ path: FIXTURE_IMAGE }));

  await t.clearAll();
  await t.reload();
  await t.page.getByTestId('wallpaper-controls').waitFor({ state: 'visible' });

  await t.page.locator('[data-testid="settings-trigger"]').click();
  await t.page.getByTestId('settings-drawer').waitFor({ state: 'visible' });
  const tabs = await t.page.getByRole('tab').allTextContents();
  t.assert(JSON.stringify(tabs) === JSON.stringify(['壁纸', '外观', '组件', '搜索', '数据']), `分栏文案异常: ${tabs}`);
  t.assert(await t.page.getByTestId('settings-panel-wallpaper').isVisible(), '默认分栏应为壁纸');
  await t.shot('settings-wallpaper');
  await t.page.getByTestId('settings-tab-appearance').click();
  await t.page.getByTestId('settings-panel-appearance').waitFor({ state: 'visible' });
  await t.shot('settings-appearance');
  await t.page.getByTestId('settings-tab-search').click();
  await t.page.getByTestId('settings-panel-search').waitFor({ state: 'visible' });
  await t.shot('settings-search');
  await t.page.getByTestId('settings-tab-data').click();
  await t.page.getByTestId('settings-panel-data').waitFor({ state: 'visible' });
  await t.shot('settings-data');
  await t.page.getByTestId('settings-tab-wallpaper').click();

  await t.page.getByTestId('cache-stats').waitFor({ state: 'visible' });
  await t.page.waitForFunction(
    () => /已缓存 [2-9] 张/.test(document.querySelector('[data-testid="cache-stats"]')?.textContent ?? ''),
    undefined,
    { timeout: 30_000 },
  );

  await setRange(t.page, 'dim-slider', 40);
  await setRange(t.page, 'blur-slider', 10);
  await t.page.waitForTimeout(300);
  await t.page.keyboard.press('Escape');
  await t.page.getByTestId('settings-drawer').waitFor({ state: 'hidden' });
  await t.page.waitForSelector('[data-testid="wallpaper-mask"]');
  const maskOpacity = await t.page.getByTestId('wallpaper-mask').evaluate((el) => getComputedStyle(el).opacity);
  const imageFilter = await t.page.getByTestId('wallpaper-image').first().evaluate((el) => getComputedStyle(el).filter);
  t.assert(maskOpacity === '0.4', `遮罩 opacity 应为 0.4，实际 ${maskOpacity}`);
  t.assert(imageFilter === 'blur(10px)', `图片 blur 应为 blur(10px)，实际 ${imageFilter}`);

  await t.reload();
  await t.page.waitForSelector('[data-testid="wallpaper-image"]');
  const maskAfter = await t.page.getByTestId('wallpaper-mask').evaluate((el) => getComputedStyle(el).opacity);
  const filterAfter = await t.page.getByTestId('wallpaper-image').first().evaluate((el) => getComputedStyle(el).filter);
  t.assert(maskAfter === '0.4', `刷新后遮罩未保持: ${maskAfter}`);
  t.assert(filterAfter === 'blur(10px)', `刷新后模糊未保持: ${filterAfter}`);

  await t.page.getByTestId('wallpaper-controls').waitFor({ state: 'visible' });
  await t.page.getByTitle('收藏').click();
  await t.page.getByTitle('取消收藏').waitFor({ state: 'visible' });

  const before = await t.page.getByTestId('wallpaper-controls').textContent();
  t.log('controls before clear:', before);
  await t.page.locator('[data-testid="settings-trigger"]').click();
  await t.page.getByTestId('settings-drawer').waitFor({ state: 'visible' });
  await t.page.getByTestId('settings-tab-wallpaper').click();
  const beforeText = await t.page.getByTestId('cache-stats').textContent();
  t.page.once('dialog', async (dialog) => {
    t.assert(dialog.message() === '将删除已下载的壁纸（收藏和本地图片保留），确定吗？', `确认文案异常: ${dialog.message()}`);
    await dialog.accept();
  });
  await t.page.getByRole('button', { name: '清理缓存' }).click();
  await t.page.waitForFunction(
    (previous) => document.querySelector('[data-testid="cache-stats"]')?.textContent !== previous,
    beforeText,
    { timeout: 20_000 },
  );
  await t.page.getByTestId('wallpaper-source-favorites').click();
  await t.page.getByTestId('favorites-grid').waitFor({ state: 'visible' });
  const favoriteTiles = await t.page.getByTestId('favorite-tile').count();
  t.assert(favoriteTiles === 1, `清理缓存后收藏应保留 1 张，实际 ${favoriteTiles}`);
  await t.shot('settings-cache');
  t.log(`tabs OK; dim/blur OK; cache: ${beforeText} -> ${await t.page.getByTestId('cache-stats').textContent()}`);
}
