// Offline E2E: Independent glass opacity slider (scaling, basePreset preservation, first-paint hint,
// reload, backup roundtrip), offline clock typography (MinimalClock, WideClock, ZenHeroClock, zero
// external requests), preset switch resetting opacity without overwriting clock typography, and
// legacy backup migration.
import fs from 'node:fs';
import path from 'node:path';

const LAYOUT_KEY = 'shining-layout-storage';
const HINT_KEY = 'shining_wallpaper_hint';

const LEGACY_STATE = {
  pages: [
    [
      { i: 'clock-min', x: 0, y: 0, w: 2, h: 2, type: 'clock', pinned: true, data: { variant: 'default' } },
      { i: 'clock-wide', x: 2, y: 0, w: 4, h: 2, type: 'clock', pinned: true, data: { variant: 'wide' } },
      { i: 'clock-flip', x: 6, y: 0, w: 4, h: 2, type: 'clock', pinned: true, data: { variant: 'flip' } },
      { i: 'wc-compact', x: 10, y: 0, w: 2, h: 2, type: 'world-clock', pinned: true, data: { variant: 'default' } },
      { i: 'wc-wide', x: 12, y: 0, w: 4, h: 2, type: 'world-clock', pinned: true, data: { variant: 'wide' } },
      { i: 'search', x: 4, y: 2, w: 8, h: 1, type: 'search', pinned: true, data: { variant: 'default' } },
    ],
  ],
  currentPage: 0,
  isZenMode: false,
  general: {
    searchEngine: 'google',
    customSearchTemplate: 'https://www.google.com/search?q=%s',
    openInNewTab: true,
  },
  wallpaper: {
    source: 'color',
    rotation: 'manual',
    paused: true,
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
    dim: 0,
    blur: 0,
  },
  appearance: {
    labelStyle: 'auto',
    showLabels: true,
    iconSize: 'md',
  },
  widgets: {
    clock: { hour24: true, showSeconds: false, showLunar: true },
    worldClock: {
      cities: [
        { id: 'asia-tokyo', name: '东京', timeZone: 'Asia/Tokyo' },
        { id: 'europe-london', name: '伦敦', timeZone: 'Europe/London' },
      ],
    },
    weather: { locationMode: 'city', city: null },
    search: { suggest: true },
  },
};

export default async function glassOpacityAndClockTypography(t) {
  const externalRequests = [];
  t.page.on('request', (request) => {
    const url = request.url();
    if (!url.startsWith('chrome-extension:') && !url.startsWith('data:') && !url.startsWith('blob:')) {
      externalRequests.push(url);
    }
  });

  const readRootTokens = () =>
    t.evalExt((hintKey) => {
      const root = document.documentElement;
      const hint = JSON.parse(localStorage.getItem(hintKey) || 'null');
      return {
        glassBg: root.style.getPropertyValue('--glass-bg').trim(),
        glassBgElevated: root.style.getPropertyValue('--glass-bg-elevated').trim(),
        clockFontFamily: root.style.getPropertyValue('--clock-font-family').trim(),
        clockFontWeight: root.style.getPropertyValue('--clock-font-weight').trim(),
        hint,
      };
    }, HINT_KEY);

  const readComputedTypography = (target) => {
    const locator = typeof target === 'string' ? t.page.getByTestId(target) : target;
    return locator.evaluate((el) => {
      const cs = window.getComputedStyle(el);
      return {
        fontFamily: cs.fontFamily,
        fontWeight: cs.fontWeight,
        fontVariantNumeric: cs.fontVariantNumeric,
      };
    });
  };

  const openSettingsTab = async (tab) => {
    await t.page.locator('[data-testid="settings-trigger"]').click();
    await t.page.getByTestId('settings-drawer').waitFor({ state: 'visible' });
    await t.page.getByTestId(`settings-tab-${tab}`).click();
    await t.page.getByTestId(`settings-panel-${tab}`).waitFor({ state: 'visible' });
  };

  const closeSettingsDrawer = async () => {
    await t.page.getByRole('button', { name: '关闭设置' }).click();
    await t.page.getByTestId('settings-drawer').waitFor({ state: 'hidden' });
  };

  await t.clearAll();
  await t.page.addInitScript(() => {
    try {
      delete window.showSaveFilePicker;
    } catch {
      /* ignore */
    }
    try {
      Object.defineProperty(window, 'showSaveFilePicker', {
        value: undefined,
        configurable: true,
        writable: true,
      });
    } catch {
      /* ignore */
    }
  });

  // 1. Legacy payload without glassOpacity / fontStyle / fontWeight migrates cleanly to defaults
  await t.seedStorage({ [LAYOUT_KEY]: JSON.stringify({ state: LEGACY_STATE, version: 5 }) });
  await t.reload();
  await t.page.setViewportSize({ width: 1280, height: 900 });
  externalRequests.length = 0;

  await t.page.getByTestId('clock-minimal-time').waitFor({ state: 'visible' });
  await t.page.getByTestId('clock-wide-time').waitFor({ state: 'visible' });
  await t.page.getByTestId('clock-flip-time').waitFor({ state: 'visible' });
  const wcCompactTime = t.page
    .getByTestId('world-clock-compact')
    .getByTestId('world-clock-time-asia-tokyo');
  const wcWideTime = t.page
    .getByTestId('world-clock-wide')
    .getByTestId('world-clock-time-asia-tokyo');
  await wcCompactTime.waitFor({ state: 'visible' });
  await wcWideTime.waitFor({ state: 'visible' });

  let tokens = await readRootTokens();
  t.assert(
    tokens.glassBg === 'rgba(255, 255, 255, 0.62)',
    `旧备份默认极光不透明度应为 rgba(255, 255, 255, 0.62)，实际 ${tokens.glassBg}`,
  );
  let minTypo = await readComputedTypography('clock-minimal-time');
  let flipTypo = await readComputedTypography('clock-flip-time');
  let wcCompactTypo = await readComputedTypography(wcCompactTime);
  let wcWideTypo = await readComputedTypography(wcWideTime);
  t.assert(minTypo.fontWeight === '250', `默认极简时钟字重应为 250，实际 ${minTypo.fontWeight}`);
  t.assert(
    minTypo.fontVariantNumeric.includes('tabular-nums'),
    `默认极简时钟应保持 tabular-nums，实际 ${minTypo.fontVariantNumeric}`,
  );
  t.assert(flipTypo.fontWeight === '250', `默认翻页时钟字重应为 250，实际 ${flipTypo.fontWeight}`);
  t.assert(
    wcCompactTypo.fontWeight === '250' && wcWideTypo.fontWeight === '250',
    `默认世界时钟字重应为 250，实际 compact=${wcCompactTypo.fontWeight}, wide=${wcWideTypo.fontWeight}`,
  );

  // 2. Tune glass opacity on Jade preset -> scales --glass-bg and --glass-bg-elevated safely, preserves basePreset
  await openSettingsTab('appearance');
  await t.page.getByTestId('theme-preset-jade').click();
  const opacitySlider = t.page.getByTestId('glass-opacity-slider');
  t.assert((await opacitySlider.inputValue()) === '100', '切换预设后玻璃不透明度应为 100');

  await opacitySlider.fill('125');
  tokens = await readRootTokens();
  t.assert(
    tokens.glassBg === 'rgba(236, 246, 242, 0.9)',
    `墨玉 125% 不透明度应为 rgba(236, 246, 242, 0.9)，实际 ${tokens.glassBg}`,
  );
  t.assert(
    tokens.glassBgElevated === 'rgba(238, 248, 244, 0.96)',
    `墨玉 125% glassBgElevated 应缩放为 rgba(238, 248, 244, 0.96)，实际 ${tokens.glassBgElevated}`,
  );
  t.assert(
    tokens.hint?.tokens?.glassBg === 'rgba(236, 246, 242, 0.9)',
    `shining_wallpaper_hint 应持久化缩放后的 --glass-bg，实际 ${tokens.hint?.tokens?.glassBg}`,
  );
  t.assert(
    tokens.hint?.tokens?.glassBgElevated === 'rgba(238, 248, 244, 0.96)',
    `shining_wallpaper_hint 应持久化缩放后的 --glass-bg-elevated，实际 ${tokens.hint?.tokens?.glassBgElevated}`,
  );

  // Also verify 150% opacity keeps elevated surfaces strictly more opaque than base glass cards
  await opacitySlider.fill('150');
  tokens = await readRootTokens();
  t.assert(
    tokens.glassBg === 'rgba(236, 246, 242, 0.96)',
    `墨玉 150% 不透明度应为 rgba(236, 246, 242, 0.96)，实际 ${tokens.glassBg}`,
  );
  t.assert(
    tokens.glassBgElevated === 'rgba(238, 248, 244, 0.98)',
    `墨玉 150% glassBgElevated 应保持高于 base glassBg（0.98），实际 ${tokens.glassBgElevated}`,
  );
  const drawerBgAt150 = await t.page
    .getByTestId('settings-drawer')
    .evaluate((el) => window.getComputedStyle(el).backgroundColor);
  t.assert(
    drawerBgAt150 === 'rgba(238, 248, 244, 0.98)',
    `SettingsPanel 在 150% 不透明度下应使用缩放后的 --glass-bg-elevated，实际 ${drawerBgAt150}`,
  );

  // Restore 125% for the subsequent persistence, backup roundtrip, and overlay checks
  await opacitySlider.fill('125');
  tokens = await readRootTokens();
  t.assert(
    (await t.page.getByTestId('theme-preset-jade').getAttribute('aria-pressed')) === 'false',
    '微调不透明度后 themePreset 应切换为 custom',
  );
  await t.page
    .getByTestId('appearance-section-presets')
    .getByText('当前为自定义参数（基于「墨玉深邃」），点击预设可恢复默认风格')
    .waitFor({ state: 'visible' });

  const searchBg = await t.page
    .getByTestId('search-pill-surface')
    .evaluate((el) => window.getComputedStyle(el).backgroundColor);
  t.assert(
    searchBg === 'rgba(236, 246, 242, 0.9)',
    `SearchPill 背景应即时更新为 rgba(236, 246, 242, 0.9)，实际 ${searchBg}`,
  );
  await t.shot('01-appearance-glass-opacity');

  // 3. Customize clock typography in WidgetsTab -> verify live updates across MinimalClock, WideClock, ZenHeroClock
  await t.page.getByTestId('settings-tab-widgets').click();
  await t.page.getByTestId('settings-panel-widgets').waitFor({ state: 'visible' });
  await t.page.getByTestId('clock-font-style-serif').click();
  await t.page.getByTestId('clock-font-weight-bold').click();
  await t.shot('02-widgets-clock-typography');
  await closeSettingsDrawer();

  minTypo = await readComputedTypography('clock-minimal-time');
  const wideTypo = await readComputedTypography('clock-wide-time');
  flipTypo = await readComputedTypography('clock-flip-time');
  wcCompactTypo = await readComputedTypography(wcCompactTime);
  wcWideTypo = await readComputedTypography(wcWideTime);
  t.assert(
    /Georgia|serif/i.test(minTypo.fontFamily) && minTypo.fontWeight === '600',
    `极简时钟应更新为衬线+600，实际 ${JSON.stringify(minTypo)}`,
  );
  t.assert(
    /Georgia|serif/i.test(wideTypo.fontFamily) && wideTypo.fontWeight === '600',
    `宽幅时钟应更新为衬线+600，实际 ${JSON.stringify(wideTypo)}`,
  );
  t.assert(
    /Georgia|serif/i.test(flipTypo.fontFamily) && flipTypo.fontWeight === '600',
    `翻页时钟应更新为衬线+600，实际 ${JSON.stringify(flipTypo)}`,
  );
  t.assert(
    /Georgia|serif/i.test(wcCompactTypo.fontFamily) && wcCompactTypo.fontWeight === '600',
    `紧凑世界时钟应更新为衬线+600，实际 ${JSON.stringify(wcCompactTypo)}`,
  );
  t.assert(
    /Georgia|serif/i.test(wcWideTypo.fontFamily) && wcWideTypo.fontWeight === '600',
    `宽幅世界时钟应更新为衬线+600，实际 ${JSON.stringify(wcWideTypo)}`,
  );
  await t.shot('03-canvas-opacity-and-clock');

  // Enter Zen mode and verify ZenHeroClock typography
  await t.page.getByTestId('zen-mode-trigger').click();
  await t.page.getByTestId('zen-hero-time').waitFor({ state: 'visible' });
  const zenTypo = await readComputedTypography('zen-hero-time');
  t.assert(
    /Georgia|serif/i.test(zenTypo.fontFamily) && zenTypo.fontWeight === '600',
    `专注模式时钟应更新为衬线+600，实际 ${JSON.stringify(zenTypo)}`,
  );
  t.assert(
    zenTypo.fontVariantNumeric.includes('tabular-nums'),
    `专注模式时钟应保持 tabular-nums，实际 ${zenTypo.fontVariantNumeric}`,
  );
  await t.shot('04-zen-clock-typography');
  await t.page.keyboard.press('Escape');
  await t.page.getByTestId('zen-hero-clock').waitFor({ state: 'hidden' });

  // 4. Reload persistence for both glassOpacity and clock typography
  await t.page.waitForTimeout(500);
  await t.reload();
  await t.page.setViewportSize({ width: 1280, height: 900 });

  tokens = await readRootTokens();
  t.assert(
    tokens.glassBg === 'rgba(236, 246, 242, 0.9)',
    `刷新后墨玉 125% 不透明度应保持，实际 ${tokens.glassBg}`,
  );
  t.assert(
    tokens.glassBgElevated === 'rgba(238, 248, 244, 0.96)',
    `刷新后墨玉 125% --glass-bg-elevated 应保持，实际 ${tokens.glassBgElevated}`,
  );
  t.assert(
    tokens.hint?.tokens?.glassBgElevated === 'rgba(238, 248, 244, 0.96)',
    `刷新后 shining_wallpaper_hint 应保持缩放后的 --glass-bg-elevated，实际 ${tokens.hint?.tokens?.glassBgElevated}`,
  );

  // Verify floating overlay menus & modals inherit the active tinted --glass-bg-elevated surface
  await t.page.locator('button[title="编辑布局"]').click();
  await t.page.getByTestId('widget-appearance').first().click();
  const appearanceMenuBg = await t.page
    .getByTestId('widget-appearance-menu')
    .evaluate((el) => window.getComputedStyle(el).backgroundColor);
  t.assert(
    appearanceMenuBg === 'rgba(238, 248, 244, 0.96)',
    `widget-appearance-menu 应继承 --glass-bg-elevated，实际 ${appearanceMenuBg}`,
  );
  await t.page.keyboard.press('Escape');

  await t.page.getByTestId('add-widget-button').click();
  await t.page.getByTestId('add-widget-menu').getByText('网页快捷方式').click();
  const shortcutModalPanel = t.page.locator('[data-glass-modal-panel]').first();
  await shortcutModalPanel.waitFor({ state: 'visible' });
  const shortcutModalBg = await shortcutModalPanel.evaluate(
    (el) => window.getComputedStyle(el).backgroundColor,
  );
  t.assert(
    shortcutModalBg === 'rgba(238, 248, 244, 0.96)',
    `AddShortcutModal 应继承 --glass-bg-elevated，实际 ${shortcutModalBg}`,
  );
  await t.shot('05-themed-add-shortcut-modal');
  await t.page.keyboard.press('Escape');
  await shortcutModalPanel.waitFor({ state: 'hidden' });
  await t.page.keyboard.press('Escape');
  await t.page.getByTestId('add-widget-button').waitFor({ state: 'hidden' });

  minTypo = await readComputedTypography('clock-minimal-time');
  t.assert(
    /Georgia|serif/i.test(minTypo.fontFamily) && minTypo.fontWeight === '600',
    `刷新后时钟字体与字重应保持，实际 ${JSON.stringify(minTypo)}`,
  );
  t.assert(
    externalRequests.length === 0,
    `玻璃不透明度与时钟字体交互不应发起外部网络请求，实测: ${externalRequests.join(', ')}`,
  );

  // 5. Backup export & import roundtrip preserves glassOpacity, basePreset, fontStyle, fontWeight
  await openSettingsTab('data');
  await t.page.getByRole('button', { name: '导出备份' }).waitFor({ state: 'visible' });
  const downloadPromise = t.page.waitForEvent('download', { timeout: 20_000 });
  await t.page.getByRole('button', { name: '导出备份' }).click();
  const download = await downloadPromise;
  const backupPath = path.join(t.outDir, 'glass-clock-backup.json');
  await download.saveAs(backupPath);
  const exported = JSON.parse(fs.readFileSync(backupPath, 'utf8'));
  t.assert(
    exported.layoutStorage?.state?.appearance?.glassOpacity === 125 &&
      exported.layoutStorage?.state?.appearance?.basePreset === 'jade' &&
      exported.layoutStorage?.state?.widgets?.clock?.fontStyle === 'serif' &&
      exported.layoutStorage?.state?.widgets?.clock?.fontWeight === 'bold',
    `导出备份缺少 glassOpacity 或 clock typography: ${JSON.stringify({
      appearance: exported.layoutStorage?.state?.appearance,
      clock: exported.layoutStorage?.state?.widgets?.clock,
    })}`,
  );

  await t.clearAll();
  await t.reload();
  await t.page.setViewportSize({ width: 1280, height: 900 });
  await openSettingsTab('data');
  await t.page.locator('input[type=file][accept*="json"]').setInputFiles(backupPath);
  await t.page.getByTestId('backup-preview-card').waitFor({ state: 'visible' });
  const loadPromise = t.page.waitForEvent('load', { timeout: 30_000 });
  await t.page.getByTestId('backup-preview-confirm').click();
  await loadPromise;
  await t.page.waitForSelector('[data-testid="settings-trigger"]', { state: 'visible' });
  await t.page.waitForTimeout(500);
  // Ignore default-Bing requests triggered only during the transient clearAll() reload above.
  externalRequests.length = 0;

  tokens = await readRootTokens();
  t.assert(
    tokens.glassBg === 'rgba(236, 246, 242, 0.9)',
    `备份恢复后 --glass-bg 应保持，实际 ${tokens.glassBg}`,
  );
  minTypo = await readComputedTypography('clock-minimal-time');
  t.assert(
    /Georgia|serif/i.test(minTypo.fontFamily) && minTypo.fontWeight === '600',
    `备份恢复后时钟字体应保持，实际 ${JSON.stringify(minTypo)}`,
  );

  // 6. Switching theme preset resets glassOpacity to 100 without overwriting clock typography
  await openSettingsTab('widgets');
  await t.page.getByTestId('clock-font-style-mono').click();
  await t.page.getByTestId('clock-font-weight-regular').click();
  await t.page.getByTestId('settings-tab-appearance').click();
  await t.page.getByTestId('settings-panel-appearance').waitFor({ state: 'visible' });
  await t.page.getByTestId('theme-preset-crystal').click();

  t.assert(
    (await t.page.getByTestId('glass-opacity-slider').inputValue()) === '100',
    '切换主题预设应将玻璃不透明度重置为 100',
  );
  tokens = await readRootTokens();
  t.assert(
    tokens.glassBg === 'rgba(255, 255, 255, 0.42)',
    `切换晶透清玻璃后 --glass-bg 应恢复默认值，实际 ${tokens.glassBg}`,
  );
  await closeSettingsDrawer();

  minTypo = await readComputedTypography('clock-minimal-time');
  flipTypo = await readComputedTypography('clock-flip-time');
  wcCompactTypo = await readComputedTypography(wcCompactTime);
  wcWideTypo = await readComputedTypography(wcWideTime);
  t.assert(
    /mono|Consolas/i.test(minTypo.fontFamily) && minTypo.fontWeight === '400',
    `切换主题预设不应覆盖时钟字体与字重，实际 ${JSON.stringify(minTypo)}`,
  );
  t.assert(
    /mono|Consolas/i.test(flipTypo.fontFamily) && flipTypo.fontWeight === '400',
    `翻页时钟应更新为等宽+400，实际 ${JSON.stringify(flipTypo)}`,
  );
  t.assert(
    /mono|Consolas/i.test(wcCompactTypo.fontFamily) &&
      wcCompactTypo.fontWeight === '400' &&
      /mono|Consolas/i.test(wcWideTypo.fontFamily) &&
      wcWideTypo.fontWeight === '400',
    `世界时钟应更新为等宽+400，实际 compact=${JSON.stringify(wcCompactTypo)}, wide=${JSON.stringify(wcWideTypo)}`,
  );

  t.assert(
    externalRequests.length === 0,
    `离线场景不应发起外部网络请求，实测: ${externalRequests.join(', ')}`,
  );
  t.assert(t.pageErrors.length === 0, `页面存在未捕获错误: ${t.pageErrors.map(String).join('; ')}`);
}
