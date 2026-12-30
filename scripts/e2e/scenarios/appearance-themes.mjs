// E2E: CSS theme tokens, curated presets, custom glass/radius/accent tuning, reload persistence, and backup roundtrip (100% offline).
import fs from 'node:fs';
import path from 'node:path';

const LAYOUT_KEY = 'shining-layout-storage';
const HINT_KEY = 'shining_wallpaper_hint';

const BASE_STATE = {
  pages: [
    [
      { i: 'clock', x: 2, y: 0, w: 2, h: 2, type: 'clock', pinned: true, data: { variant: 'default' } },
      { i: 'search', x: 4, y: 0, w: 8, h: 1, type: 'search', pinned: true, data: { variant: 'default' } },
    ],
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
    colorId: 'aurora',
    customColor: '',
    dim: 15,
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

export default async function appearanceThemes(t) {
  const readRootTokens = () =>
    t.evalExt((hintKey) => {
      const root = document.documentElement;
      const hint = JSON.parse(localStorage.getItem(hintKey) || 'null');
      return {
        glassBg: root.style.getPropertyValue('--glass-bg').trim(),
        glassBlur: root.style.getPropertyValue('--glass-blur').trim(),
        widgetRadius: root.style.getPropertyValue('--widget-radius').trim(),
        accent: root.style.getPropertyValue('--accent').trim(),
        accentSoft: root.style.getPropertyValue('--accent-soft').trim(),
        hint,
      };
    }, HINT_KEY);

  const openAppearanceTab = async () => {
    await t.page.locator('button[title="Settings"]').click();
    await t.page.getByTestId('settings-drawer').waitFor({ state: 'visible' });
    await t.page.getByTestId('settings-tab-appearance').click();
    await t.page.getByTestId('settings-panel-appearance').waitFor({ state: 'visible' });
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

  // 1. Default Aurora preset tokens from migrated legacy appearance
  await openAppearanceTab();
  const initialTokens = await readRootTokens();
  t.assert(initialTokens.glassBlur === '24px', `默认模糊应为 24px，实际 ${initialTokens.glassBlur}`);
  t.assert(initialTokens.widgetRadius === '32px', `默认圆角应为 32px，实际 ${initialTokens.widgetRadius}`);
  t.assert(initialTokens.accent === '#615fff', `默认强调色应为 #615fff，实际 ${initialTokens.accent}`);
  t.assert(
    (await t.page.getByTestId('theme-preset-aurora').getAttribute('aria-pressed')) === 'true',
    '默认应选中极光磨砂预设',
  );

  // 2. Switch across curated presets and verify live CSS variables
  await t.page.getByTestId('theme-preset-crystal').click();
  let tokens = await readRootTokens();
  t.assert(tokens.glassBlur === '12px', `晶透清玻璃模糊应为 12px，实际 ${tokens.glassBlur}`);
  t.assert(tokens.widgetRadius === '24px', `晶透清玻璃圆角应为 24px，实际 ${tokens.widgetRadius}`);
  t.assert(tokens.accent === '#0ea5e9', `晶透清玻璃强调色应为 #0ea5e9，实际 ${tokens.accent}`);

  await t.page.getByTestId('theme-preset-warm-paper').click();
  tokens = await readRootTokens();
  t.assert(tokens.glassBlur === '18px', `暖纸柔光模糊应为 18px，实际 ${tokens.glassBlur}`);
  t.assert(tokens.widgetRadius === '16px', `暖纸柔光圆角应为 16px，实际 ${tokens.widgetRadius}`);
  t.assert(tokens.accent === '#d97706', `暖纸柔光强调色应为 #d97706，实际 ${tokens.accent}`);

  await t.page.getByTestId('theme-preset-jade').click();
  tokens = await readRootTokens();
  t.assert(tokens.glassBlur === '28px', `墨玉深邃模糊应为 28px，实际 ${tokens.glassBlur}`);
  t.assert(tokens.widgetRadius === '24px', `墨玉深邃圆角应为 24px，实际 ${tokens.widgetRadius}`);
  t.assert(tokens.accent === '#10b981', `墨玉深邃强调色应为 #10b981，实际 ${tokens.accent}`);
  t.assert(tokens.hint?.tokens?.accent === '#10b981', 'shining_wallpaper_hint 应持久化最新 tokens');

  // Wait for debounced chrome.storage write before reload
  await t.page.waitForTimeout(500);
  await t.reload();
  await t.page.setViewportSize({ width: 1280, height: 900 });

  tokens = await readRootTokens();
  t.assert(tokens.glassBlur === '28px', `刷新后模糊应保持 28px，实际 ${tokens.glassBlur}`);
  t.assert(tokens.widgetRadius === '24px', `刷新后圆角应保持 24px，实际 ${tokens.widgetRadius}`);
  t.assert(tokens.accent === '#10b981', `刷新后强调色应保持 #10b981，实际 ${tokens.accent}`);

  // 3. Fine-grained custom tuning switches to custom state and persists across reload
  await openAppearanceTab();
  t.assert(
    (await t.page.getByTestId('theme-preset-jade').getAttribute('aria-pressed')) === 'true',
    '刷新后应保持墨玉深邃选中状态',
  );

  await t.page.getByTestId('glass-blur-slider').fill('8');
  await t.page.getByTestId('widget-radius-sharp').click();
  await t.page.getByTestId('accent-color-rose').click();

  tokens = await readRootTokens();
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
  t.assert(tokens.glassBlur === '8px', `刷新后自定义模糊应保持 8px，实际 ${tokens.glassBlur}`);
  t.assert(tokens.widgetRadius === '16px', `刷新后自定义圆角应保持 16px，实际 ${tokens.widgetRadius}`);
  t.assert(tokens.accent === '#f43f5e', `刷新后自定义强调色应保持 #f43f5e，实际 ${tokens.accent}`);

  // 4. Backup export & import roundtrip preserves custom appearance settings
  await t.page.locator('button[title="Settings"]').click();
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
      exported.layoutStorage?.state?.appearance?.glassBlur === 8 &&
      exported.layoutStorage?.state?.appearance?.widgetRadius === 'sharp' &&
      exported.layoutStorage?.state?.appearance?.accentColor === 'rose',
    `导出备份缺少自定义外观字段: ${JSON.stringify(exported.layoutStorage?.state?.appearance)}`,
  );

  await t.clearAll();
  await t.reload();
  await t.page.setViewportSize({ width: 1280, height: 900 });
  await t.page.locator('button[title="Settings"]').click();
  await t.page.getByTestId('settings-drawer').waitFor({ state: 'visible' });
  await t.page.getByTestId('settings-tab-data').click();
  await t.page.locator('input[type=file][accept*="json"]').setInputFiles(backupPath);
  await t.page.getByTestId('backup-preview-card').waitFor({ state: 'visible' });

  const loadPromise = t.page.waitForEvent('load', { timeout: 30_000 });
  await t.page.getByTestId('backup-preview-confirm').click();
  await loadPromise;
  await t.page.waitForSelector('button[title="Settings"]', { state: 'visible' });
  await t.page.waitForTimeout(500);

  tokens = await readRootTokens();
  t.assert(tokens.glassBlur === '8px', `备份恢复后模糊应为 8px，实际 ${tokens.glassBlur}`);
  t.assert(tokens.widgetRadius === '16px', `备份恢复后圆角应为 16px，实际 ${tokens.widgetRadius}`);
  t.assert(tokens.accent === '#f43f5e', `备份恢复后强调色应为 #f43f5e，实际 ${tokens.accent}`);
  t.assert(t.pageErrors.length === 0, `页面存在未捕获错误: ${t.pageErrors.map(String).join('; ')}`);
}
