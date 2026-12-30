// Offline E2E: Zen focus mode (toolbar toggle, Alt+Z, CommandPalette, reload persistence, hover-reveal wallpaper controls, Escape exit).
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DIR = path.dirname(fileURLToPath(import.meta.url));
const BING_FIXTURE = path.resolve(DIR, '../fixtures/wallpaper-bing.jpg');
const LAYOUT_KEY = 'shining-layout-storage';

const BING_DAYS = [
  {
    startdate: '20261229',
    urlbase: '/th?id=OHR.ZenWallpaperA',
    title: '静谧山湖清晨',
    copyright: '静谧山湖清晨（Shining Tab E2E）',
    copyrightlink: 'https://example.com/zen-a',
  },
  {
    startdate: '20261228',
    urlbase: '/th?id=OHR.ZenWallpaperB',
    title: '暮色云海山谷',
    copyright: '暮色云海山谷（Shining Tab E2E）',
    copyrightlink: 'https://example.com/zen-b',
  },
];

export default async function zenMode(t) {
  await t.route('**/HPImageArchive.aspx*', () => ({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ images: BING_DAYS }),
  }));
  await t.route('**/th?*', () => ({ path: BING_FIXTURE, contentType: 'image/jpeg' }));

  await t.clearAll();
  await t.seedStorage({
    [LAYOUT_KEY]: JSON.stringify({
      state: {
        pages: [
          [
            { i: 'clock', x: 2, y: 0, w: 2, h: 2, type: 'clock', pinned: true, data: { variant: 'default' } },
            { i: 'search', x: 5, y: 0, w: 8, h: 1, type: 'search', pinned: true, data: { variant: 'default' } },
            { i: 'weather', x: 14, y: 0, w: 2, h: 2, type: 'weather', pinned: true, data: { variant: 'default' } },
          ],
          [
            {
              i: 'sc-page2',
              x: 2,
              y: 2,
              w: 1,
              h: 1,
              type: 'shortcut',
              data: { title: '第二页示例', url: 'https://example.com', iconMode: 'letter' },
            },
          ],
        ],
        currentPage: 0,
        isZenMode: false,
        wallpaper: {
          source: 'bing',
          rotation: 'manual',
          paused: true,
          bingMarket: 'zh-CN',
          dim: 15,
          blur: 0,
        },
        appearance: { labelStyle: 'auto', showLabels: true, iconSize: 'md' },
        widgets: {
          clock: { hour24: true, showSeconds: true, showLunar: true },
          weather: { locationMode: 'city', city: null },
          search: { suggest: true },
        },
      },
      version: 5,
    }),
  });

  await t.reload();
  await t.page.setViewportSize({ width: 1280, height: 800 });

  // Wait for offline Bing wallpaper and PageIndicator (2 pages) to render
  await t.page.waitForFunction(
    () => document.querySelector('[data-testid="wallpaper-info"]')?.textContent?.includes('静谧山湖清晨'),
    undefined,
    { timeout: 30_000 },
  );
  await t.page.getByText('1 / 2').waitFor({ state: 'visible' });
  await t.shot('01-normal-workspace');

  // 1. Enter Zen mode via toolbar trigger
  const trigger = t.page.getByTestId('zen-mode-trigger');
  t.assert((await trigger.getAttribute('title')) === '专注模式', '默认状态下按钮提示应为「专注模式」');
  await trigger.click();

  const heroClock = t.page.getByTestId('zen-hero-clock');
  await heroClock.waitFor({ state: 'visible' });
  t.assert(
    (await t.page.getByTestId('workspace-grid-layer').getAttribute('aria-hidden')) === 'true',
    '进入专注模式后网格层应设置 aria-hidden="true"',
  );
  t.assert((await t.page.getByText('1 / 2').count()) === 0, '专注模式下 PageIndicator 应隐藏');
  t.assert(
    (await trigger.getAttribute('title')) === '退出专注模式',
    '专注模式下按钮提示应为「退出专注模式」',
  );
  const heroText = (await heroClock.textContent())?.trim() ?? '';
  t.assert(/\d{2}:\d{2}/.test(heroText), `居中极简时钟应显示时间，实测: ${heroText}`);
  await t.shot('02-zen-mode-active');

  // 2. Hover-reveal WallpaperControls in Zen mode
  const wpControls = t.page.getByTestId('wallpaper-controls');
  await wpControls.waitFor({ state: 'visible' });
  const idleOpacity = await wpControls.evaluate((el) => Number.parseFloat(getComputedStyle(el).opacity));
  t.assert(idleOpacity < 0.5, `专注模式下壁纸控制条空闲透明度应较低，实测 ${idleOpacity}`);
  await wpControls.hover();
  await t.page.waitForFunction(() => {
    const el = document.querySelector('[data-testid="wallpaper-controls"]');
    return el ? Number.parseFloat(getComputedStyle(el).opacity) >= 0.95 : false;
  });
  await t.shot('03-zen-mode-hover-wallpaper-controls');

  // 3. Reload persistence: Zen mode stays active across reload
  await t.reload();
  await t.page.getByTestId('zen-hero-clock').waitFor({ state: 'visible' });
  t.assert((await t.page.getByText('1 / 2').count()) === 0, '重载后仍处于专注模式，PageIndicator 应隐藏');

  // 4. Escape closes open overlay first (CommandPalette), then exits Zen mode
  await t.page.keyboard.press('Control+k');
  await t.page.getByTestId('command-palette').waitFor({ state: 'visible' });
  await t.page.keyboard.press('Escape');
  await t.page.getByTestId('command-palette').waitFor({ state: 'hidden' });
  await t.page.getByTestId('zen-hero-clock').waitFor({ state: 'visible' });

  await t.page.keyboard.press('Escape');
  await t.page.getByTestId('zen-hero-clock').waitFor({ state: 'hidden' });
  await t.page.getByText('1 / 2').waitFor({ state: 'visible' });

  // 5. Alt+Z toggles Zen mode on and off
  await t.page.keyboard.press('Alt+z');
  await t.page.getByTestId('zen-hero-clock').waitFor({ state: 'visible' });
  await t.page.keyboard.press('Alt+z');
  await t.page.getByTestId('zen-hero-clock').waitFor({ state: 'hidden' });

  // 6. CommandPalette toggles Zen mode on and off
  await t.page.keyboard.press('Control+k');
  await t.page.getByTestId('command-palette').waitFor({ state: 'visible' });
  await t.page.getByTestId('command-palette-input').fill('进入专注模式');
  const zenCmd = t.page.getByTestId('palette-item-command:toggle-zen-mode');
  await zenCmd.waitFor({ state: 'visible' });
  await t.page.keyboard.press('Enter');
  await t.page.getByTestId('command-palette').waitFor({ state: 'hidden' });
  await t.page.getByTestId('zen-hero-clock').waitFor({ state: 'visible' });

  await t.page.keyboard.press('Control+k');
  await t.page.getByTestId('command-palette').waitFor({ state: 'visible' });
  await t.page.getByTestId('command-palette-input').fill('退出专注模式');
  await t.page.getByTestId('palette-item-command:toggle-zen-mode').waitFor({ state: 'visible' });
  await t.page.keyboard.press('Enter');
  await t.page.getByTestId('command-palette').waitFor({ state: 'hidden' });
  await t.page.getByTestId('zen-hero-clock').waitFor({ state: 'hidden' });

  t.assert(t.pageErrors.length === 0, `页面报错: ${t.pageErrors.map(String).join('; ')}`);
}
