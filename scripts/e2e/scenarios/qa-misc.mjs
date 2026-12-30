// QA 杂项：设置分栏记忆、搜索联想键盘同步/点击外部、纯色设置卡、最近显示收藏与固定跟随、右键入口。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const FIXTURES = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../fixtures');
const LAYOUT_KEY = 'shining-layout-storage';

const DAYS = ['20261116', '20261115', '20261114'].map((startdate, index) => ({
  startdate,
  urlbase: `/th?id=OHR.Misc${index}`,
  title: `杂项壁纸 ${String.fromCharCode(65 + index)}`,
  copyright: `杂项版权 ${String.fromCharCode(65 + index)}（Example）`,
  copyrightlink: `https://example.com/misc${index}`,
}));

const state = {
  pages: [
    [
      { i: 'clock', x: 0, y: 0, w: 2, h: 2, type: 'clock', pinned: true, data: { variant: 'default' } },
      { i: 'search', x: 2, y: 0, w: 6, h: 1, type: 'search', pinned: true },
    ],
  ],
  currentPage: 0,
  general: { searchEngine: 'baidu', customSearchTemplate: 'https://www.google.com/search?q=%s', openInNewTab: true },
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

export default async function qaMisc(t) {
  await t.route('**/HPImageArchive.aspx*', (_route, request) => ({
    contentType: 'application/json',
    body: JSON.stringify({ images: new URL(request.url()).searchParams.get('idx') === '0' ? DAYS : [] }),
  }));
  await t.route('**/*_UHD.jpg', () => ({ path: path.join(FIXTURES, 'wallpaper-bing.jpg') }));
  await t.route('**/suggestion.baidu.com/su*', () => ({ path: path.join(FIXTURES, 'suggest-baidu.json'), contentType: 'application/json' }));

  await t.clearAll();
  await t.seedStorage({ [LAYOUT_KEY]: JSON.stringify({ state, version: 5 }) });
  await t.reload();
  await t.page.getByText('杂项壁纸 A · Bing', { exact: true }).waitFor({ timeout: 30_000 });

  // 设置分栏记忆
  await t.page.locator('[data-testid="settings-trigger"]').click();
  await t.page.getByTestId('settings-drawer').waitFor({ state: 'visible' });
  await t.page.getByTestId('settings-tab-widgets').click();
  await t.page.keyboard.press('Escape');
  await t.page.getByTestId('settings-drawer').waitFor({ state: 'hidden' });
  await t.page.locator('[data-testid="settings-trigger"]').click();
  await t.page.getByTestId('settings-drawer').waitFor({ state: 'visible' });
  const remembered = await t.page.getByTestId('settings-panel-widgets').isVisible();
  const activeTab = await t.page.getByRole('tab', { selected: true }).innerText();
  t.log('TAB MEMORY', JSON.stringify({ remembered, activeTab }));
  if (!remembered) t.log('ISSUE 设置未记住上次分栏（DESIGN §3.2）');

  // 关闭方式：点遮罩
  await t.page.mouse.click(300, 720);
  const closedByOverlay = await t.page.getByTestId('settings-drawer').waitFor({ state: 'hidden', timeout: 5000 }).then(() => true).catch(() => false);
  t.log('CLOSE BY OVERLAY', closedByOverlay);
  if (!closedByOverlay) t.log('ISSUE 点遮罩未关闭设置抽屉');

  // 联想键盘同步 + 点击外部关闭
  const input = t.page.locator('[data-search-input]');
  await input.fill('re');
  await t.page.getByTestId('search-suggestions').waitFor({ state: 'visible', timeout: 10_000 });
  await input.press('ArrowDown');
  const valueAfterArrow = await input.inputValue();
  const firstSuggestion = await t.page.getByTestId('search-suggestions').locator('button, [role="option"], li').first().innerText().catch(() => null);
  t.log('SUGGEST ARROW', JSON.stringify({ valueAfterArrow, firstSuggestion }));
  if (valueAfterArrow === 're') t.log('ISSUE 方向键未把选中联想词同步到输入框（DESIGN §10.5）');
  await t.page.mouse.click(100, 700);
  const suggestionsClosed = (await t.page.getByTestId('search-suggestions').isVisible().catch(() => false)) === false;
  t.log('SUGGEST CLOSED BY OUTSIDE', suggestionsClosed);
  if (!suggestionsClosed) t.log('ISSUE 点击外部未关闭联想下拉');
  await t.shot('90-suggest-outside');

  // 生成历史：下一张、上一张
  await t.page.getByTitle('下一张').click();
  await t.page.getByText('杂项壁纸 B · Bing', { exact: true }).waitFor({ timeout: 30_000 });
  await t.page.getByTitle('下一张').click();
  await t.page.getByText('杂项壁纸 C · Bing', { exact: true }).waitFor({ timeout: 30_000 });
  await t.page.getByTitle('上一张').click();
  await t.page.getByText('杂项壁纸 B · Bing', { exact: true }).waitFor({ timeout: 30_000 });

  // 固定后从最近显示点 A：固定跟随
  await t.page.getByTestId('wallpaper-lock').click();
  await t.page.getByText('已固定这张壁纸，不会自动更换', { exact: true }).waitFor({ timeout: 10_000 });
  await t.page.locator('[data-testid="settings-trigger"]').click();
  await t.page.getByTestId('settings-drawer').waitFor({ state: 'visible' });
  await t.page.getByTestId('settings-tab-wallpaper').click();
  await t.page.waitForFunction(() => document.querySelectorAll('[data-testid="recent-item"]').length >= 2, undefined, { timeout: 15_000 });
  const recentTitles = await t.page.getByTestId('recent-item').evaluateAll((els) => els.map((el) => el.querySelector('button')?.getAttribute('title')));
  t.log('RECENT TITLES', JSON.stringify(recentTitles));
  const indexA = recentTitles.indexOf('杂项壁纸 A');
  t.assert(indexA >= 0, `最近显示缺少 A: ${recentTitles}`);
  await t.page.getByTestId('recent-item').nth(indexA).locator('button').first().click();
  await t.page.getByText('杂项壁纸 A · Bing', { exact: true }).waitFor({ timeout: 20_000 });
  const pausedAfterRecent = await t.evalExt(async (key) => JSON.parse((await chrome.storage.local.get(key))[key]).state.wallpaper.paused, LAYOUT_KEY);
  t.log('RECENT UNDER PIN', JSON.stringify({ pausedAfterRecent }));
  t.assert(pausedAfterRecent === true, '从最近显示切换后固定状态应保持');

  // 最近显示悬停 ♡ 收藏
  const recentItem = t.page.getByTestId('recent-item').nth(indexA);
  await recentItem.hover();
  await t.page.waitForTimeout(300);
  const heart = recentItem.getByTitle('收藏');
  t.log('RECENT HOVER HEART', await heart.count());
  if (await heart.count()) {
    await heart.click();
    await t.page.getByTestId('toaster').getByText(/已收藏/).first().waitFor({ timeout: 10_000 });
    t.log('RECENT HEART FAVORITED');
  } else {
    t.log('ISSUE 最近显示悬停未提供收藏按钮（DESIGN §12.2）');
  }
  await t.shot('91-recent-pin');

  // 纯色当前卡
  await t.page.getByTestId('wallpaper-source-color').click();
  await t.page.getByTestId('color-midnight').click();
  await t.page.waitForTimeout(300);
  const colorCard = t.page.getByTestId('wallpaper-section-current');
  const colorCardText = await colorCard.innerText();
  const colorCardButtons = await colorCard.locator('button').count();
  t.log('COLOR CARD', JSON.stringify({ colorCardText, colorCardButtons }));
  t.assert(colorCardText.includes('午夜'), '纯色当前卡应显示预设名 午夜');
  t.assert(colorCardButtons === 0, `纯色当前卡不应有按钮，实际 ${colorCardButtons}`);
  await t.shot('92-color-card');

  // 右键 壁纸设置… 打开壁纸分栏
  await t.page.keyboard.press('Escape');
  await t.page.getByTestId('settings-drawer').waitFor({ state: 'hidden' });
  await t.page.mouse.click(300, 700, { button: 'right' });
  await t.page.getByTestId('context-menu').getByText('壁纸设置…', { exact: true }).click();
  await t.page.getByTestId('settings-drawer').waitFor({ state: 'visible' });
  const wallpaperTabActive = await t.page.getByTestId('settings-panel-wallpaper').isVisible();
  t.log('CONTEXT WALLPAPER SETTINGS TAB', wallpaperTabActive);
  t.assert(wallpaperTabActive, '右键壁纸设置… 应打开壁纸分栏');
  await t.shot('93-context-settings');
}
