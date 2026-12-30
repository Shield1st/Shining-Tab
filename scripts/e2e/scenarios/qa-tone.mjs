// QA 可读性与文字主题：深浅壁纸、遮罩、手动覆盖、胶囊底、UI 主题与持久化。
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const FIXTURES = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../fixtures');
const WHITE = path.join(FIXTURES, 'white.jpg');
const BLACK = path.join(FIXTURES, 'black.jpg');
const SNOW = path.join(FIXTURES, 'bright-snow.jpg');
const LAYOUT_KEY = 'shining-layout-storage';

const state = {
  pages: [
    [
      { i: 'clock', x: 0, y: 0, w: 2, h: 2, type: 'clock', pinned: true, data: { variant: 'default' } },
      { i: 'search', x: 2, y: 0, w: 6, h: 1, type: 'search', pinned: true },
      { i: 'sc-1', x: 0, y: 3, w: 1, h: 1, type: 'shortcut', pinned: false, data: { title: 'GitHub', url: 'https://github.com' } },
      { i: 'sc-2', x: 1, y: 3, w: 1, h: 1, type: 'shortcut', pinned: false, data: { title: 'Bilibili', url: 'https://bilibili.com' } },
    ],
  ],
  currentPage: 0,
  general: { searchEngine: 'google', customSearchTemplate: 'https://www.google.com/search?q=%s', openInNewTab: true },
  wallpaper: {
    source: 'local', rotation: 'manual', paused: false, bingMarket: 'zh-CN', unsplashKey: '', unsplashTopic: 'wallpapers',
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

const toneMetrics = (page) =>
  page.evaluate(() => {
    const label = document.querySelector('.shining-label');
    const clock = document.querySelector('[data-testid="clock-minimal"]');
    const root = document.documentElement;
    const styles = getComputedStyle(root);
    const drawer = document.querySelector('[data-testid="settings-drawer"]');
    return {
      tone: root.dataset.tone,
      labelColor: label ? getComputedStyle(label).color : null,
      labelBg: label ? getComputedStyle(label).backgroundColor : null,
      clockColor: clock ? getComputedStyle(clock).color : null,
      fg: styles.getPropertyValue('--fg').trim(),
      fgMuted: styles.getPropertyValue('--fg-muted').trim(),
      drawerBg: drawer ? getComputedStyle(drawer).backgroundColor : null,
    };
  });

const setRange = (page, testId, value) =>
  page.getByTestId(testId).evaluate((element, next) => {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
    setter?.call(element, String(next));
    element.dispatchEvent(new Event('input', { bubbles: true }));
    element.dispatchEvent(new Event('change', { bubbles: true }));
  }, value);

const upload = async (t, file, count) => {
  await t.page.locator('[data-testid="settings-trigger"]').click();
  await t.page.getByTestId('settings-drawer').waitFor({ state: 'visible' });
  await t.page.getByTestId('local-file-input').setInputFiles(file);
  await t.page.waitForFunction((expected) => document.querySelectorAll('[data-testid="local-tile"]').length >= expected, count, { timeout: 30_000 });
  await t.page.getByTestId('local-tile').first().locator('button').first().click();
  await t.page.waitForTimeout(500);
  await t.page.keyboard.press('Escape');
  await t.page.getByTestId('settings-drawer').waitFor({ state: 'hidden' });
  await t.page.waitForTimeout(500);
};

export default async function qaTone(t) {
  await t.clearAll();
  await t.seedStorage({ [LAYOUT_KEY]: JSON.stringify({ state, version: 5 }) });
  await t.reload();
  await t.page.waitForSelector('.layout');

  // 白图 → 深色字
  await upload(t, WHITE, 1);
  await t.page.waitForFunction(() => document.documentElement.dataset.tone === 'dark', undefined, { timeout: 15_000 });
  const white = await toneMetrics(t.page);
  t.log('WHITE', JSON.stringify(white));
  t.assert(white.labelColor === 'rgb(24, 24, 27)', `白图标签应为深色，实际 ${white.labelColor}`);
  t.assert(white.clockColor === 'rgb(24, 24, 27)', `白图时钟应为深色，实际 ${white.clockColor}`);
  t.assert(white.fg === '#18181b', `白图 --fg 应为 #18181b，实际 ${white.fg}`);
  await t.shot('70-white-wallpaper');

  // 打开设置：浅色 UI
  await t.page.locator('[data-testid="settings-trigger"]').click();
  await t.page.getByTestId('settings-drawer').waitFor({ state: 'visible' });
  const whiteDrawer = await toneMetrics(t.page);
  t.log('WHITE DRAWER', JSON.stringify(whiteDrawer));
  await t.shot('71-white-settings');
  await t.page.keyboard.press('Escape');

  // 黑图 → 浅色字
  await upload(t, BLACK, 2);
  await t.page.waitForFunction(() => document.documentElement.dataset.tone === 'light', undefined, { timeout: 15_000 });
  const black = await toneMetrics(t.page);
  t.log('BLACK', JSON.stringify(black));
  t.assert(black.labelColor === 'rgb(255, 255, 255)', `黑图标签应为白色，实际 ${black.labelColor}`);
  t.assert(black.clockColor === 'rgb(255, 255, 255)', `黑图时钟应为白色，实际 ${black.clockColor}`);
  t.assert(black.fg === '#ffffff', `黑图 --fg 应为 #ffffff，实际 ${black.fg}`);
  await t.shot('72-black-wallpaper');

  await t.page.locator('[data-testid="settings-trigger"]').click();
  await t.page.getByTestId('settings-drawer').waitFor({ state: 'visible' });
  const blackDrawer = await toneMetrics(t.page);
  t.log('BLACK DRAWER', JSON.stringify(blackDrawer));
  await t.shot('73-black-settings');
  await t.page.keyboard.press('Escape');

  // 雪景亮图 → 深色字
  await upload(t, SNOW, 3);
  await t.page.waitForFunction(() => document.documentElement.dataset.tone === 'dark', undefined, { timeout: 15_000 });
  const snow = await toneMetrics(t.page);
  t.log('SNOW', JSON.stringify(snow));
  t.assert(snow.labelColor === 'rgb(24, 24, 27)', `雪景图标签应为深色，实际 ${snow.labelColor}`);

  // 遮罩 60% 后应改为浅色字（0.9×0.4=0.36）
  await t.page.locator('[data-testid="settings-trigger"]').click();
  await t.page.getByTestId('settings-drawer').waitFor({ state: 'visible' });
  await t.page.getByTestId('settings-tab-wallpaper').click();
  await setRange(t.page, 'dim-slider', 60);
  await t.page.waitForTimeout(400);
  const dimmed = await toneMetrics(t.page);
  t.log('SNOW DIM 60', JSON.stringify(dimmed));
  t.assert(dimmed.tone === 'light', `亮图遮罩 60% 后应按有效亮度切换为浅色字，实际 ${dimmed.tone}`);
  const maskOpacity = await t.page.getByTestId('wallpaper-mask').evaluate((el) => getComputedStyle(el).opacity);
  t.assert(Math.abs(Number(maskOpacity) - 0.6) < 0.02, `遮罩 opacity 应为 0.6，实际 ${maskOpacity}`);
  await setRange(t.page, 'dim-slider', 0);
  await t.page.waitForTimeout(400);

  // 手动 浅色 覆盖亮图
  await t.page.getByTestId('settings-tab-appearance').click();
  await t.page.getByTestId('label-style-light').click();
  await t.page.waitForTimeout(400);
  const manualLight = await toneMetrics(t.page);
  t.log('MANUAL LIGHT', JSON.stringify(manualLight));
  t.assert(manualLight.tone === 'light' && manualLight.labelColor === 'rgb(255, 255, 255)', '手动浅色未覆盖自动主题');
  await t.shot('74-manual-light');

  // 胶囊底（雪景亮图 + dim 0 → 页面深色字 + 浅色抽屉，标签仍保持黑底白字胶囊）
  await t.page.getByTestId('label-style-pill').click();
  await t.page.waitForTimeout(400);
  const pill = await toneMetrics(t.page);
  const pillDarkClass = await t.page.evaluate(() => document.documentElement.classList.contains('dark'));
  const pillAttr = await t.page.evaluate(() => document.documentElement.dataset.labelPill);
  t.log('PILL', JSON.stringify({ ...pill, pillDarkClass, pillAttr }));
  t.assert(pill.labelColor === 'rgb(255, 255, 255)', `胶囊底标签应为白色，实际 ${pill.labelColor}`);
  t.assert(/rgba\(0, 0, 0, 0\.4\)|rgb\(0, 0, 0\)/.test(pill.labelBg), `胶囊底应有黑色半透明背景，实际 ${pill.labelBg}`);
  t.assert(pill.tone === 'dark', `亮图胶囊底应保持深色页面文字，实际 ${pill.tone}`);
  t.assert(pill.clockColor === 'rgb(24, 24, 27)', `亮图胶囊底时钟应为深色，实际 ${pill.clockColor}`);
  t.assert(pillAttr === 'true' && !pillDarkClass, `亮图胶囊底应设置 data-label-pill=true 且非深色主题，实际 pill=${pillAttr} dark=${pillDarkClass}`);
  await t.page.keyboard.press('Escape');
  await t.shot('75-pill-labels');

  // 刷新后保持
  await t.reload();
  await t.page.waitForSelector('.shining-label');
  await t.page.waitForTimeout(500);
  const afterReload = await toneMetrics(t.page);
  t.log('PILL AFTER RELOAD', JSON.stringify(afterReload));
  t.assert(afterReload.labelBg === pill.labelBg, '刷新后胶囊底样式未保持');
  t.assert(afterReload.tone === 'dark', `刷新后亮图胶囊底页面文字应仍为深色，实际 ${afterReload.tone}`);

  // 手动深色覆盖白图
  await t.page.locator('[data-testid="settings-trigger"]').click();
  await t.page.getByTestId('settings-drawer').waitFor({ state: 'visible' });
  await t.page.getByTestId('settings-tab-appearance').click();
  await t.page.getByTestId('label-style-dark').click();
  await t.page.waitForTimeout(300);
  const manualDark = await toneMetrics(t.page);
  t.log('MANUAL DARK', JSON.stringify(manualDark));
  t.assert(manualDark.labelColor === 'rgb(24, 24, 27)', '手动深色未生效');
  await t.page.keyboard.press('Escape');

  // 纯色预设 tone
  await t.page.locator('[data-testid="settings-trigger"]').click();
  await t.page.getByTestId('settings-drawer').waitFor({ state: 'visible' });
  await t.page.getByTestId('settings-tab-wallpaper').click();
  await t.page.getByTestId('wallpaper-source-color').click();
  await t.page.getByTestId('settings-tab-appearance').click();
  await t.page.getByTestId('label-style-auto').click();
  await t.page.getByTestId('settings-tab-wallpaper').click();
  await t.page.getByTestId('color-mist').click();
  await t.page.waitForTimeout(300);
  const mistTone = await t.page.evaluate(() => document.documentElement.dataset.tone);
  await t.page.getByTestId('color-midnight').click();
  await t.page.waitForTimeout(300);
  const midnightTone = await t.page.evaluate(() => document.documentElement.dataset.tone);
  t.log('COLOR TONES', JSON.stringify({ mistTone, midnightTone }));
  t.assert(mistTone === 'dark', `晨雾应为深色字，实际 ${mistTone}`);
  t.assert(midnightTone === 'light', `午夜应为浅色字，实际 ${midnightTone}`);

  // 纯色预设 + 胶囊底：晨雾 → 深色字/浅色抽屉，午夜 → 浅色字/深色抽屉
  await t.page.getByTestId('settings-tab-appearance').click();
  await t.page.getByTestId('label-style-pill').click();
  await t.page.getByTestId('settings-tab-wallpaper').click();
  await t.page.getByTestId('color-mist').click();
  await t.page.waitForTimeout(300);
  const mistPill = await t.page.evaluate(() => ({
    tone: document.documentElement.dataset.tone,
    pill: document.documentElement.dataset.labelPill,
    isDark: document.documentElement.classList.contains('dark'),
  }));
  await t.page.getByTestId('color-midnight').click();
  await t.page.waitForTimeout(300);
  const midnightPill = await t.page.evaluate(() => ({
    tone: document.documentElement.dataset.tone,
    pill: document.documentElement.dataset.labelPill,
    isDark: document.documentElement.classList.contains('dark'),
  }));
  t.log('COLOR PILL TONES', JSON.stringify({ mistPill, midnightPill }));
  t.assert(
    mistPill.tone === 'dark' && mistPill.pill === 'true' && !mistPill.isDark,
    `晨雾胶囊底应为深色字+浅色主题，实际 ${JSON.stringify(mistPill)}`,
  );
  t.assert(
    midnightPill.tone === 'light' && midnightPill.pill === 'true' && midnightPill.isDark,
    `午夜胶囊底应为浅色字+深色主题，实际 ${JSON.stringify(midnightPill)}`,
  );

  t.log(`pageErrors=${t.pageErrors.length} consoleErrors=${t.consoleErrors.length}`);
  for (const error of t.pageErrors) t.log('pageError:', error.message);
}
