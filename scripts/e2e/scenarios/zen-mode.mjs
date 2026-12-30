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
          showFocusGlance: true,
        },
        productivity: {
          dailyFocus: '专注完成跨功能验收',
          dailyFocusCompleted: false,
          todos: [
            {
              id: 'zen-todo-1',
              text: '核对专注模式快捷键拦截',
              completed: false,
              createdAt: 1,
            },
          ],
          notes: '',
          pomodoro: {
            phase: 'focus',
            status: 'running',
            remainingMs: 25 * 60_000,
            endAt: Date.now() + 25 * 60_000,
            focusLabel: '深度专注',
            completedToday: 0,
            completedDate: '2026-12-29',
            cycleCount: 0,
          },
        },
      },
      version: 5,
    }),
  });

  await t.reload();
  await t.page.setViewportSize({ width: 1280, height: 800 });

  // Wait for offline Bing wallpaper, PageIndicator (2 pages), FocusGlanceBar, and Pomodoro pill to render
  await t.page.waitForFunction(
    () => document.querySelector('[data-testid="wallpaper-info"]')?.textContent?.includes('静谧山湖清晨'),
    undefined,
    { timeout: 30_000 },
  );
  await t.page.getByText('1 / 2').waitFor({ state: 'visible' });
  await t.page.getByTestId('focus-glance-bar').waitFor({ state: 'visible' });
  await t.page.getByTestId('pomodoro-toolbar-pill').waitFor({ state: 'visible' });
  await t.shot('01-normal-workspace');

  // Enter edit mode before entering Zen mode so we verify Zen mode exits edit mode cleanly
  await t.page.locator('button[title="编辑布局"]').click();
  await t.page.locator('button[title="完成"]').waitFor({ state: 'visible' });
  await t.page.getByTestId('pomodoro-toolbar-pill').waitFor({ state: 'visible' });

  // 1. Enter pure wallpaper mode via toolbar trigger
  const trigger = t.page.getByTestId('zen-mode-trigger');
  const enterTitle = await trigger.getAttribute('title');
  t.assert(
    enterTitle === '纯净壁纸 (Alt+Z)' || enterTitle === '纯净壁纸 (⌥Z)',
    `默认状态下按钮提示应包含快捷键，实测: ${enterTitle}`,
  );
  await trigger.click();

  const heroClock = t.page.getByTestId('zen-hero-clock');
  await heroClock.waitFor({ state: 'visible' });
  t.assert(
    (await t.page.getByTestId('workspace-grid-layer').getAttribute('aria-hidden')) === 'true',
    '进入纯净壁纸后网格层应设置 aria-hidden="true"',
  );
  t.assert(
    await t.page.getByTestId('workspace-grid-layer').evaluate((el) => el.hasAttribute('inert')),
    '进入纯净壁纸后网格层应设置 inert 属性',
  );
  t.assert((await t.page.getByText('1 / 2').count()) === 0, '纯净壁纸下 PageIndicator 应隐藏');
  t.assert(
    (await t.page.getByTestId('focus-glance-bar').count()) === 0,
    '纯净壁纸下 FocusGlanceBar 应隐藏',
  );
  t.assert(
    (await t.page.getByTestId('pomodoro-toolbar-pill').count()) === 0,
    '纯净壁纸下顶部 pomodoro-toolbar-pill 应隐藏，避免与居中极简时钟重复显示',
  );
  t.assert(
    (await t.page.getByTestId('zen-hero-focus-subtitle').textContent())?.includes('深度专注'),
    '居中极简时钟下方应显示当前专注事项与倒计时',
  );
  t.assert(
    (await t.page.locator('button[title="完成"]').count()) === 0,
    '纯净壁纸下编辑模式按钮应隐藏',
  );
  const exitTitle = await trigger.getAttribute('title');
  t.assert(
    exitTitle === '退出纯净壁纸 (Alt+Z)' || exitTitle === '退出纯净壁纸 (⌥Z)',
    `纯净壁纸下按钮提示应包含快捷键，实测: ${exitTitle}`,
  );
  const heroText = (await heroClock.textContent())?.trim() ?? '';
  t.assert(/\d{2}:\d{2}/.test(heroText), `居中极简时钟应显示时间，实测: ${heroText}`);

  // Entry reveal: both zen-mode-trigger and wallpaper-controls start visible (opacity >= 0.95)
  const wpControls = t.page.getByTestId('wallpaper-controls');
  await wpControls.waitFor({ state: 'attached' });
  await t.page.waitForFunction(() => {
    const wp = document.querySelector('[data-testid="wallpaper-controls"]');
    const exit = document.querySelector('[data-testid="zen-mode-trigger"]');
    return (
      wp &&
      exit &&
      Number.parseFloat(getComputedStyle(wp).opacity) >= 0.95 &&
      Number.parseFloat(getComputedStyle(exit).opacity) >= 0.95
    );
  });
  await t.shot('02-zen-mode-active');

  // 1a. Alt+P in pure wallpaper mode opens ProductivityDrawer without exiting Zen mode, and Escape closes only the drawer
  await t.page.keyboard.press('Alt+p');
  await t.page.getByTestId('productivity-drawer').waitFor({ state: 'visible' });
  await t.page.keyboard.press('Escape');
  await t.page.getByTestId('productivity-drawer').waitFor({ state: 'hidden' });
  await heroClock.waitFor({ state: 'visible' });

  // 1b. Shortcut guards in Zen mode: /, ArrowRight, ArrowLeft, and Alt+2 must be blocked
  await t.page.keyboard.press('/');
  const searchFocusedInZen = await t.page.evaluate(() => {
    const active = document.activeElement;
    return Boolean(active && active.matches('[data-search-input]'));
  });
  t.assert(!searchFocusedInZen, '专注模式下按 / 不应聚焦隐藏搜索框');

  await t.page.keyboard.press('ArrowRight');
  await t.page.keyboard.press('ArrowLeft');
  await t.page.keyboard.press('Alt+2');

  // Exit Zen mode without reload to verify edit mode was exited, currentPage stayed on page 1, and glance/pomodoro return
  await trigger.click();
  await heroClock.waitFor({ state: 'hidden' });
  await t.page.getByText('1 / 2').waitFor({ state: 'visible' });
  await t.page.getByTestId('focus-glance-bar').waitFor({ state: 'visible' });
  await t.page.getByTestId('pomodoro-toolbar-pill').waitFor({ state: 'visible' });
  t.assert(
    await t.page.locator('button[title="编辑布局"]').isVisible(),
    '进入专注模式应已退出编辑模式，退出专注后应回到非编辑态',
  );
  t.assert(
    (await t.page.locator('button[title="完成"]').count()) === 0,
    '退出专注模式后不应残留编辑模式完成按钮',
  );

  // Re-enter Zen mode for idle fade, pointer-wake, hover-pinning, wallpaper menu Escape, reload persistence, Alt+Z, and CommandPalette checks
  await trigger.click();
  await heroClock.waitFor({ state: 'visible' });

  // 2. Move pointer away from controls and verify both controls fade to opacity 0 after 2.5s idle
  await t.page.mouse.move(10, 400);
  await t.page.waitForFunction(
    () => {
      const wp = document.querySelector('[data-testid="wallpaper-controls"]');
      const exit = document.querySelector('[data-testid="zen-mode-trigger"]');
      return (
        wp &&
        exit &&
        Number.parseFloat(getComputedStyle(wp).opacity) === 0 &&
        Number.parseFloat(getComputedStyle(exit).opacity) === 0
      );
    },
    undefined,
    { timeout: 6_000 },
  );
  const idleExitOpacity = await trigger.evaluate((el) => Number.parseFloat(getComputedStyle(el).opacity));
  const idleWpOpacity = await wpControls.evaluate((el) => Number.parseFloat(getComputedStyle(el).opacity));
  t.assert(idleExitOpacity === 0, `专注模式下退出按钮空闲透明度应为 0，实测 ${idleExitOpacity}`);
  t.assert(idleWpOpacity === 0, `专注模式下壁纸控制条空闲透明度应为 0，实测 ${idleWpOpacity}`);

  // Pointer movement anywhere in viewport wakes both zen-mode-trigger and wallpaper-controls
  await t.page.mouse.move(400, 400);
  await t.page.waitForFunction(() => {
    const wp = document.querySelector('[data-testid="wallpaper-controls"]');
    const exit = document.querySelector('[data-testid="zen-mode-trigger"]');
    return (
      wp &&
      exit &&
      Number.parseFloat(getComputedStyle(wp).opacity) >= 0.95 &&
      Number.parseFloat(getComputedStyle(exit).opacity) >= 0.95
    );
  });

  // Hovering wallpaper controls keeps them visible and opening overflow menu uses two-step Escape
  await wpControls.hover();
  await t.page.waitForFunction(() => {
    const el = document.querySelector('[data-testid="wallpaper-controls"]');
    return el ? Number.parseFloat(getComputedStyle(el).opacity) >= 0.95 : false;
  });
  await t.shot('03-zen-mode-hover-wallpaper-controls');

  await wpControls.locator('button[title="更多"]').click();
  const wallpaperMenu = t.page.locator('[data-overlay-layer="wallpaper-controls-menu"]');
  await wallpaperMenu.waitFor({ state: 'visible' });

  // 1st Escape closes only the wallpaper overflow menu, keeping Pure Wallpaper mode active
  await t.page.keyboard.press('Escape');
  await wallpaperMenu.waitFor({ state: 'hidden' });
  await heroClock.waitFor({ state: 'visible' });

  // 2nd Escape exits Pure Wallpaper mode
  await t.page.keyboard.press('Escape');
  await heroClock.waitFor({ state: 'hidden' });
  await t.page.getByText('1 / 2').waitFor({ state: 'visible' });

  // Re-enter Zen mode for reload persistence check
  await trigger.click();
  await heroClock.waitFor({ state: 'visible' });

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

  // 6. CommandPalette toggles pure wallpaper mode on and off
  await t.page.keyboard.press('Control+k');
  await t.page.getByTestId('command-palette').waitFor({ state: 'visible' });
  await t.page.getByTestId('command-palette-input').fill('进入纯净壁纸');
  const zenCmd = t.page.getByTestId('palette-item-command:toggle-zen-mode');
  await zenCmd.waitFor({ state: 'visible' });
  await t.page.keyboard.press('Enter');
  await t.page.getByTestId('command-palette').waitFor({ state: 'hidden' });
  await t.page.getByTestId('zen-hero-clock').waitFor({ state: 'visible' });

  await t.page.keyboard.press('Control+k');
  await t.page.getByTestId('command-palette').waitFor({ state: 'visible' });
  await t.page.getByTestId('command-palette-input').fill('退出纯净壁纸');
  await t.page.getByTestId('palette-item-command:toggle-zen-mode').waitFor({ state: 'visible' });
  await t.page.keyboard.press('Enter');
  await t.page.getByTestId('command-palette').waitFor({ state: 'hidden' });
  await t.page.getByTestId('zen-hero-clock').waitFor({ state: 'hidden' });

  // 7. Light & dark solid wallpaper subtitle contrast in Zen mode
  const seedColorZen = async (customColor) => {
    await t.clearAll();
    await t.seedStorage({
      [LAYOUT_KEY]: JSON.stringify({
        state: {
          pages: [[{ i: 'clock', x: 2, y: 0, w: 2, h: 2, type: 'clock', pinned: true }]],
          currentPage: 0,
          isZenMode: true,
          wallpaper: {
            source: 'color',
            colorId: 'mist',
            customColor,
            rotation: 'manual',
            paused: true,
            dim: 0,
            blur: 0,
          },
          appearance: { labelStyle: 'auto', showLabels: true, iconSize: 'md' },
          widgets: {
            clock: { hour24: true, showSeconds: false, showLunar: false },
            weather: { locationMode: 'city', city: null },
            search: { suggest: false },
            showFocusGlance: true,
          },
          productivity: {
            dailyFocus: '浅深色对比度验收',
            dailyFocusCompleted: false,
            todos: [],
            notes: '',
            pomodoro: {
              phase: 'focus',
              status: 'running',
              remainingMs: 25 * 60_000,
              endAt: Date.now() + 25 * 60_000,
              focusLabel: '对比度验收',
              completedToday: 0,
              completedDate: '2026-12-29',
              cycleCount: 0,
            },
          },
        },
        version: 5,
      }),
    });
    await t.reload();
    await t.page.getByTestId('zen-hero-focus-subtitle').waitFor({ state: 'visible' });
  };

  const isLightTranslucentBg = (bg) => {
    const oklab = /^oklab\(\s*([0-9.]+)\s+[^/]+\/\s*([0-9.]+)\s*\)$/.exec(bg);
    if (oklab) return Number(oklab[1]) > 0.9 && Number(oklab[2]) >= 0.5;
    const rgba = /^rgba?\(\s*(\d+),\s*(\d+),\s*(\d+)/.exec(bg);
    if (rgba) return Number(rgba[1]) > 240 && Number(rgba[2]) > 240 && Number(rgba[3]) > 240;
    return false;
  };
  const isDarkTranslucentBg = (bg) => {
    const oklab = /^oklab\(\s*([0-9.]+)\s+[^/]+\/\s*([0-9.]+)\s*\)$/.exec(bg);
    if (oklab) return Number(oklab[1]) < 0.1 && Number(oklab[2]) >= 0.15;
    const rgba = /^rgba?\(\s*(\d+),\s*(\d+),\s*(\d+)/.exec(bg);
    if (rgba) return Number(rgba[1]) < 20 && Number(rgba[2]) < 20 && Number(rgba[3]) < 20;
    return false;
  };

  await seedColorZen('#f8fafc');
  const lightSubtitleStyle = await t.page.evaluate(() => {
    const el = document.querySelector('[data-testid="zen-hero-focus-subtitle"]');
    const style = el ? getComputedStyle(el) : null;
    return {
      tone: document.documentElement.dataset.tone,
      isDark: document.documentElement.classList.contains('dark'),
      color: style?.color ?? '',
      bg: style?.backgroundColor ?? '',
    };
  });
  t.assert(
    lightSubtitleStyle.tone === 'dark' && !lightSubtitleStyle.isDark,
    `浅色壁纸 #f8fafc 应为 data-tone="dark" 且非 .dark，实测: ${JSON.stringify(lightSubtitleStyle)}`,
  );
  t.assert(
    lightSubtitleStyle.color === 'rgb(24, 24, 27)',
    `浅色壁纸下专注副标题文字应为 rgb(24, 24, 27)，实测: ${lightSubtitleStyle.color}`,
  );
  t.assert(
    isLightTranslucentBg(lightSubtitleStyle.bg),
    `浅色壁纸下专注副标题背景应为浅色半透明胶囊 (bg-white/65)，实测: ${lightSubtitleStyle.bg}`,
  );
  await t.shot('04-zen-light-wallpaper-subtitle');

  await seedColorZen('#1e1b4b');
  const darkSubtitleStyle = await t.page.evaluate(() => {
    const el = document.querySelector('[data-testid="zen-hero-focus-subtitle"]');
    const style = el ? getComputedStyle(el) : null;
    return {
      tone: document.documentElement.dataset.tone,
      isDark: document.documentElement.classList.contains('dark'),
      color: style?.color ?? '',
      bg: style?.backgroundColor ?? '',
    };
  });
  t.assert(
    darkSubtitleStyle.tone === 'light' && darkSubtitleStyle.isDark,
    `深色壁纸 #1e1b4b 应为 data-tone="light" 且启用 .dark，实测: ${JSON.stringify(darkSubtitleStyle)}`,
  );
  t.assert(
    darkSubtitleStyle.color === 'rgb(255, 255, 255)',
    `深色壁纸下专注副标题文字应为 rgb(255, 255, 255)，实测: ${darkSubtitleStyle.color}`,
  );
  t.assert(
    isDarkTranslucentBg(darkSubtitleStyle.bg),
    `深色壁纸下专注副标题背景应为深色半透明胶囊 (bg-black/25)，实测: ${darkSubtitleStyle.bg}`,
  );
  await t.shot('05-zen-dark-wallpaper-subtitle');

  t.assert(t.pageErrors.length === 0, `页面报错: ${t.pageErrors.map(String).join('; ')}`);
}
