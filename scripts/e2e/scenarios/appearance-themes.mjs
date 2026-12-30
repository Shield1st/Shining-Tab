// E2E: CSS theme tokens, curated presets, computed surface styles across canvas & overlays,
// basePreset preservation during custom tuning, reload persistence, and backup roundtrip (100% offline).
import fs from 'node:fs';
import path from 'node:path';

const LAYOUT_KEY = 'shining-layout-storage';
const HINT_KEY = 'shining_wallpaper_hint';

const BASE_STATE = {
  pages: [
    [
      { i: 'clock', x: 2, y: 0, w: 2, h: 2, type: 'clock', pinned: true, data: { variant: 'default' } },
      { i: 'search', x: 5, y: 0, w: 8, h: 1, type: 'search', pinned: true, data: { variant: 'default' } },
      { i: 'weather', x: 14, y: 0, w: 2, h: 2, type: 'weather', pinned: true },
    ],
    [],
  ],
  currentPage: 0,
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
    weather: { locationMode: 'city', city: null },
    search: { suggest: true },
  },
};

const EXPECTED_LIGHT_PRESETS = {
  aurora: {
    glassBg: 'rgba(255, 255, 255, 0.62)',
    glassBgElevated: 'rgba(255, 255, 255, 0.85)',
    glassBlur: '24px',
    widgetRadius: '32px',
    accentHex: '#615fff',
    accentRgb: 'rgb(97, 95, 255)',
  },
  crystal: {
    glassBg: 'rgba(255, 255, 255, 0.42)',
    glassBgElevated: 'rgba(248, 252, 255, 0.78)',
    glassBlur: '12px',
    widgetRadius: '24px',
    accentHex: '#0ea5e9',
    accentRgb: 'rgb(14, 165, 233)',
  },
  jade: {
    glassBg: 'rgba(236, 246, 242, 0.72)',
    glassBgElevated: 'rgba(238, 248, 244, 0.9)',
    glassBlur: '28px',
    widgetRadius: '24px',
    accentHex: '#10b981',
    accentRgb: 'rgb(16, 185, 129)',
  },
  'warm-paper': {
    glassBg: 'rgba(252, 248, 240, 0.76)',
    glassBgElevated: 'rgba(253, 249, 241, 0.92)',
    glassBlur: '18px',
    widgetRadius: '16px',
    accentHex: '#d97706',
    accentRgb: 'rgb(217, 119, 6)',
  },
};

export default async function appearanceThemes(t) {
  const readRootTokens = () =>
    t.evalExt((hintKey) => {
      const root = document.documentElement;
      const hint = JSON.parse(localStorage.getItem(hintKey) || 'null');
      return {
        isDark: root.classList.contains('dark'),
        glassBg: root.style.getPropertyValue('--glass-bg').trim(),
        glassBgElevated: root.style.getPropertyValue('--glass-bg-elevated').trim(),
        glassBlur: root.style.getPropertyValue('--glass-blur').trim(),
        glassBorder: root.style.getPropertyValue('--glass-border').trim(),
        widgetRadius: root.style.getPropertyValue('--widget-radius').trim(),
        accent: root.style.getPropertyValue('--accent').trim(),
        accentSoft: root.style.getPropertyValue('--accent-soft').trim(),
        hint,
      };
    }, HINT_KEY);

  const readSurfaceStyles = (testId) =>
    t.page.getByTestId(testId).evaluate((el) => {
      const cs = window.getComputedStyle(el);
      return {
        backgroundColor: cs.backgroundColor,
        backdropFilter: cs.backdropFilter,
        borderRadius: cs.borderRadius,
        borderTopColor: cs.borderTopColor,
      };
    });

  const openAppearanceTab = async () => {
    await t.page.locator('[data-testid="settings-trigger"]').click();
    await t.page.getByTestId('settings-drawer').waitFor({ state: 'visible' });
    await t.page.getByTestId('settings-tab-appearance').click();
    await t.page.getByTestId('settings-panel-appearance').waitFor({ state: 'visible' });
  };

  const closeSettingsDrawer = async () => {
    await t.page.getByRole('button', { name: '关闭设置' }).click();
    await t.page.getByTestId('settings-drawer').waitFor({ state: 'hidden' });
  };

  const assertSurfaceCompliance = async (presetId, expected) => {
    const tokens = await readRootTokens();
    t.assert(!tokens.isDark, `${presetId}: 测试应在浅色模式下校验`);
    t.assert(tokens.glassBlur === expected.glassBlur, `${presetId}: 模糊应为 ${expected.glassBlur}，实际 ${tokens.glassBlur}`);
    t.assert(tokens.widgetRadius === expected.widgetRadius, `${presetId}: 圆角应为 ${expected.widgetRadius}，实际 ${tokens.widgetRadius}`);
    t.assert(tokens.accent === expected.accentHex, `${presetId}: 强调色应为 ${expected.accentHex}，实际 ${tokens.accent}`);

    const drawerStyles = await readSurfaceStyles('settings-drawer');
    t.assert(
      drawerStyles.backgroundColor === expected.glassBgElevated,
      `${presetId}: SettingsPanel 背景应为 ${expected.glassBgElevated}，实际 ${drawerStyles.backgroundColor}`,
    );
    t.assert(
      drawerStyles.backdropFilter === `blur(${expected.glassBlur})`,
      `${presetId}: SettingsPanel 模糊应为 blur(${expected.glassBlur})，实际 ${drawerStyles.backdropFilter}`,
    );

    const searchStyles = await readSurfaceStyles('search-pill-surface');
    t.assert(
      searchStyles.backgroundColor === expected.glassBg,
      `${presetId}: SearchPill 背景应为 ${expected.glassBg}，实际 ${searchStyles.backgroundColor}`,
    );
    t.assert(
      searchStyles.backdropFilter === `blur(${expected.glassBlur})`,
      `${presetId}: SearchPill 模糊应为 blur(${expected.glassBlur})，实际 ${searchStyles.backdropFilter}`,
    );
    t.assert(
      searchStyles.borderRadius === expected.widgetRadius,
      `${presetId}: SearchPill 圆角应为 ${expected.widgetRadius}，实际 ${searchStyles.borderRadius}`,
    );

    const toolbarStyles = await readSurfaceStyles('top-toolbar');
    t.assert(
      toolbarStyles.backgroundColor === expected.glassBg,
      `${presetId}: TopToolbar 背景应为 ${expected.glassBg}，实际 ${toolbarStyles.backgroundColor}`,
    );
    t.assert(
      toolbarStyles.backdropFilter === `blur(${expected.glassBlur})`,
      `${presetId}: TopToolbar 模糊应为 blur(${expected.glassBlur})，实际 ${toolbarStyles.backdropFilter}`,
    );

    const indicatorStyles = await readSurfaceStyles('page-indicator');
    t.assert(
      indicatorStyles.backgroundColor === expected.glassBg,
      `${presetId}: PageIndicator 背景应为 ${expected.glassBg}，实际 ${indicatorStyles.backgroundColor}`,
    );
    t.assert(
      indicatorStyles.backdropFilter === `blur(${expected.glassBlur})`,
      `${presetId}: PageIndicator 模糊应为 blur(${expected.glassBlur})，实际 ${indicatorStyles.backdropFilter}`,
    );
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
  await t.seedStorage({ [LAYOUT_KEY]: JSON.stringify({ state: BASE_STATE, version: 5 }) });
  await t.reload();
  await t.page.setViewportSize({ width: 1280, height: 900 });

  // 1. Default Aurora preset tokens & live computed styles from migrated legacy appearance
  await openAppearanceTab();
  t.assert(
    (await t.page.getByTestId('theme-preset-aurora').getAttribute('aria-pressed')) === 'true',
    '默认应选中极光磨砂预设',
  );
  await assertSurfaceCompliance('aurora', EXPECTED_LIGHT_PRESETS.aurora);

  // 2. Switch across all curated presets and verify computed styles on rendered elements
  await t.page.getByTestId('theme-preset-crystal').click();
  await assertSurfaceCompliance('crystal', EXPECTED_LIGHT_PRESETS.crystal);

  await t.page.getByTestId('theme-preset-warm-paper').click();
  await assertSurfaceCompliance('warm-paper', EXPECTED_LIGHT_PRESETS['warm-paper']);

  await t.page.getByTestId('theme-preset-jade').click();
  await assertSurfaceCompliance('jade', EXPECTED_LIGHT_PRESETS.jade);
  let tokens = await readRootTokens();
  t.assert(tokens.hint?.tokens?.accent === '#10b981', 'shining_wallpaper_hint 应持久化最新 tokens');

  // Verify CommandPalette and primary Edit Mode button (+ 添加) use Jade surface and #10b981 accent
  await closeSettingsDrawer();
  await t.page.keyboard.press('Control+k');
  await t.page.getByTestId('command-palette').waitFor({ state: 'visible' });
  const paletteStyles = await readSurfaceStyles('command-palette');
  t.assert(
    paletteStyles.backgroundColor === EXPECTED_LIGHT_PRESETS.jade.glassBgElevated,
    `jade: CommandPalette 背景应为 ${EXPECTED_LIGHT_PRESETS.jade.glassBgElevated}，实际 ${paletteStyles.backgroundColor}`,
  );
  t.assert(
    paletteStyles.backdropFilter === 'blur(28px)',
    `jade: CommandPalette 模糊应为 blur(28px)，实际 ${paletteStyles.backdropFilter}`,
  );
  await t.page.keyboard.press('Escape');
  await t.page.getByTestId('command-palette').waitFor({ state: 'hidden' });

  await t.page.locator('button[title="编辑布局"]').click();
  await t.page.getByTestId('add-widget-button').waitFor({ state: 'visible' });
  const addBtnBg = await t.page
    .getByTestId('add-widget-button')
    .evaluate((el) => window.getComputedStyle(el).backgroundColor);
  t.assert(
    addBtnBg === EXPECTED_LIGHT_PRESETS.jade.accentRgb,
    `jade: + 添加按钮背景应为 ${EXPECTED_LIGHT_PRESETS.jade.accentRgb}，实际 ${addBtnBg}`,
  );
  await t.page.locator('button[title="完成"]').click();

  // Wait for debounced chrome.storage write before reload
  await t.page.waitForTimeout(500);
  await t.reload();
  await t.page.setViewportSize({ width: 1280, height: 900 });

  tokens = await readRootTokens();
  t.assert(tokens.glassBg === 'rgba(236, 246, 242, 0.72)', `刷新后墨玉背景应保持，实际 ${tokens.glassBg}`);
  t.assert(tokens.glassBlur === '28px', `刷新后模糊应保持 28px，实际 ${tokens.glassBlur}`);
  t.assert(tokens.widgetRadius === '24px', `刷新后圆角应保持 24px，实际 ${tokens.widgetRadius}`);
  t.assert(tokens.accent === '#10b981', `刷新后强调色应保持 #10b981，实际 ${tokens.accent}`);

  // 3. 1px blur tweak on Jade preserves Jade's --glass-bg instead of snapping back to Aurora
  await openAppearanceTab();
  t.assert(
    (await t.page.getByTestId('theme-preset-jade').getAttribute('aria-pressed')) === 'true',
    '刷新后应保持墨玉深邃选中状态',
  );

  await t.page.getByTestId('glass-blur-slider').fill('27');
  tokens = await readRootTokens();
  t.assert(tokens.glassBlur === '27px', `微调后模糊应为 27px，实际 ${tokens.glassBlur}`);
  t.assert(
    tokens.glassBg === 'rgba(236, 246, 242, 0.72)',
    `微调 1px 模糊后墨玉 --glass-bg 应保持 rgba(236, 246, 242, 0.72)，实际 ${tokens.glassBg}`,
  );
  const tweakedSearchStyles = await readSurfaceStyles('search-pill-surface');
  t.assert(
    tweakedSearchStyles.backgroundColor === 'rgba(236, 246, 242, 0.72)',
    `微调 1px 模糊后 SearchPill 背景应保持墨玉色，实际 ${tweakedSearchStyles.backgroundColor}`,
  );
  t.assert(
    tweakedSearchStyles.backdropFilter === 'blur(27px)',
    `微调 1px 模糊后 SearchPill 模糊应为 blur(27px)，实际 ${tweakedSearchStyles.backdropFilter}`,
  );

  // Continue tuning radius & accent and verify persistence across reload
  await t.page.getByTestId('glass-blur-slider').fill('8');
  await t.page.getByTestId('widget-radius-sharp').click();
  await t.page.getByTestId('accent-color-rose').click();

  tokens = await readRootTokens();
  t.assert(tokens.glassBg === 'rgba(236, 246, 242, 0.72)', `自定义微调后仍应保留墨玉底色，实际 ${tokens.glassBg}`);
  t.assert(tokens.glassBlur === '8px', `自定义模糊应为 8px，实际 ${tokens.glassBlur}`);
  t.assert(tokens.widgetRadius === '16px', `自定义圆角应为 16px，实际 ${tokens.widgetRadius}`);
  t.assert(tokens.accent === '#f43f5e', `自定义强调色应为 #f43f5e，实际 ${tokens.accent}`);
  for (const presetId of ['aurora', 'crystal', 'jade', 'warm-paper']) {
    const pressed = await t.page.getByTestId(`theme-preset-${presetId}`).getAttribute('aria-pressed');
    t.assert(pressed === 'false', `自定义状态下预设 ${presetId} 不应保持选中`);
  }

  await t.page.waitForTimeout(500);
  await t.reload();
  await t.page.setViewportSize({ width: 1280, height: 900 });

  tokens = await readRootTokens();
  t.assert(tokens.glassBg === 'rgba(236, 246, 242, 0.72)', `刷新后墨玉底色应保持，实际 ${tokens.glassBg}`);
  t.assert(tokens.glassBlur === '8px', `刷新后自定义模糊应保持 8px，实际 ${tokens.glassBlur}`);
  t.assert(tokens.widgetRadius === '16px', `刷新后自定义圆角应保持 16px，实际 ${tokens.widgetRadius}`);
  t.assert(tokens.accent === '#f43f5e', `刷新后自定义强调色应保持 #f43f5e，实际 ${tokens.accent}`);

  // 4. Backup export & import roundtrip preserves basePreset and custom appearance settings
  await t.page.locator('[data-testid="settings-trigger"]').click();
  await t.page.getByTestId('settings-drawer').waitFor({ state: 'visible' });
  await t.page.getByTestId('settings-tab-data').click();
  await t.page.getByRole('button', { name: '导出备份' }).waitFor({ state: 'visible' });

  const downloadPromise = t.page.waitForEvent('download', { timeout: 20_000 });
  await t.page.getByRole('button', { name: '导出备份' }).click();
  const download = await downloadPromise;
  const backupPath = path.join(t.outDir, 'appearance-backup.json');
  await download.saveAs(backupPath);
  const exported = JSON.parse(fs.readFileSync(backupPath, 'utf8'));
  t.assert(
    exported.layoutStorage?.state?.appearance?.themePreset === 'custom' &&
      exported.layoutStorage?.state?.appearance?.basePreset === 'jade' &&
      exported.layoutStorage?.state?.appearance?.glassBlur === 8 &&
      exported.layoutStorage?.state?.appearance?.widgetRadius === 'sharp' &&
      exported.layoutStorage?.state?.appearance?.accentColor === 'rose',
    `导出备份缺少自定义外观或 basePreset 字段: ${JSON.stringify(exported.layoutStorage?.state?.appearance)}`,
  );

  await t.clearAll();
  await t.reload();
  await t.page.setViewportSize({ width: 1280, height: 900 });
  await t.page.locator('[data-testid="settings-trigger"]').click();
  await t.page.getByTestId('settings-drawer').waitFor({ state: 'visible' });
  await t.page.getByTestId('settings-tab-data').click();
  await t.page.locator('input[type=file][accept*="json"]').setInputFiles(backupPath);
  await t.page.getByTestId('backup-preview-card').waitFor({ state: 'visible' });

  const loadPromise = t.page.waitForEvent('load', { timeout: 30_000 });
  await t.page.getByTestId('backup-preview-confirm').click();
  await loadPromise;
  await t.page.waitForSelector('[data-testid="settings-trigger"]', { state: 'visible' });
  await t.page.waitForTimeout(500);

  tokens = await readRootTokens();
  t.assert(tokens.glassBg === 'rgba(236, 246, 242, 0.72)', `备份恢复后墨玉底色应保持，实际 ${tokens.glassBg}`);
  t.assert(tokens.glassBlur === '8px', `备份恢复后模糊应为 8px，实际 ${tokens.glassBlur}`);
  t.assert(tokens.widgetRadius === '16px', `备份恢复后圆角应为 16px，实际 ${tokens.widgetRadius}`);
  t.assert(tokens.accent === '#f43f5e', `备份恢复后强调色应为 #f43f5e，实际 ${tokens.accent}`);
  t.assert(t.pageErrors.length === 0, `页面存在未捕获错误: ${t.pageErrors.map(String).join('; ')}`);
}
