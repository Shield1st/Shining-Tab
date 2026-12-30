import path from 'node:path';
import { fileURLToPath } from 'node:url';

const FIXTURES = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../fixtures');

const shortcuts = Array.from({ length: 6 }, (_, index) => ({
  i: `sc-${index + 1}`,
  x: index,
  y: 0,
  w: 1,
  h: 1,
  type: 'shortcut',
  pinned: false,
  data: {
    title: ['GitHub', 'Bilibili', '知乎', 'Gmail', 'Figma', 'YouTube'][index],
    url: ['https://github.com', 'https://bilibili.com', 'https://zhihu.com', 'https://gmail.com', 'https://figma.com', 'https://youtube.com'][index],
  },
}));

const folderItem = {
  i: 'folder-1',
  x: 6,
  y: 0,
  w: 1,
  h: 1,
  type: 'folder',
  pinned: false,
  data: {
    title: '常用工具',
    items: [
      { id: 'f-1', title: '翻译', url: 'https://translate.google.com' },
      { id: 'f-2', title: '笔记', url: 'https://notion.so' },
      { id: 'f-3', title: '云盘', url: 'https://drive.google.com' },
      { id: 'f-4', title: '工具', url: 'https://devdocs.io' },
    ],
  },
};

const state = {
  pages: [[...shortcuts, folderItem]],
  currentPage: 0,
  general: {
    searchEngine: 'google',
    customSearchTemplate: 'https://www.google.com/search?q=%s',
    openInNewTab: true,
  },
  wallpaper: {
    source: 'local',
    rotation: 'manual',
    wallhavenTopic: 'landscape',
    wallhavenCustom: '',
    colorId: 'mist',
    customColor: '',
    dim: 15,
    blur: 0,
  },
  appearance: { labelStyle: 'auto', showLabels: true, iconSize: 'md' },
  widgets: {
    clock: { hour24: true, showSeconds: false, showLunar: true },
    weather: { locationMode: 'city', city: null },
    search: { suggest: true },
  },
};

async function labelColor(page) {
  return page.locator('.shining-label').first().evaluate((el) => getComputedStyle(el).color);
}

export default async function labels(t) {
  await t.clearAll();
  await t.seedStorage({
    'shining-layout-storage': JSON.stringify({ state, version: 5 }),
  });
  await t.reload();

  const upload = async (file, count) => {
    await t.page.locator('[data-testid="settings-trigger"]').click();
    await t.page.getByTestId('settings-drawer').waitFor({ state: 'visible' });
    await t.page.getByTestId('local-file-input').setInputFiles(path.join(FIXTURES, file));
    await t.page.waitForFunction(
      (expected) => document.querySelectorAll('[data-testid="local-tile"]').length >= expected,
      count,
      { timeout: 20_000 },
    );
    await t.page.getByTestId('local-tile').first().click();
    await t.page.waitForSelector('[data-testid="wallpaper-image"]', { timeout: 20_000 });
    await t.page.waitForTimeout(500);
    await t.page.keyboard.press('Escape');
    await t.page.getByTestId('settings-drawer').waitFor({ state: 'hidden' });
  };

  await upload('white.jpg', 1);
  await t.page.waitForFunction(() => getComputedStyle(document.querySelector('.shining-label')).color === 'rgb(24, 24, 27)');
  t.assert((await labelColor(t.page)) === 'rgb(24, 24, 27)', '白图标签应为深色 rgb(24,24,27)');
  await t.shot('labels-white');

  await upload('black.jpg', 2);
  await t.page.waitForFunction(() => getComputedStyle(document.querySelector('.shining-label')).color === 'rgb(255, 255, 255)');
  t.assert((await labelColor(t.page)) === 'rgb(255, 255, 255)', '黑图标签应为白色 rgb(255,255,255)');
  await t.shot('labels-black');

  await upload('bright-snow.jpg', 3);
  await t.page.waitForFunction(() => getComputedStyle(document.querySelector('.shining-label')).color === 'rgb(24, 24, 27)');
  t.assert((await labelColor(t.page)) === 'rgb(24, 24, 27)', '雪景图标签应为深色 rgb(24,24,27)');
  await t.shot('labels-snow');

  await t.page.locator('[data-testid="settings-trigger"]').click();
  await t.page.getByTestId('settings-tab-appearance').click();
  await t.page.getByTestId('label-style-pill').click();
  await t.page.keyboard.press('Escape');
  await t.page.getByTestId('settings-drawer').waitFor({ state: 'hidden' });
  const pillColor = await t.page.locator('.shining-label').first().evaluate((el) => getComputedStyle(el).color);
  t.assert(pillColor === 'rgb(255, 255, 255)', `胶囊底标签应为白色，实际 ${pillColor}`);
  await t.shot('labels-pill');

  const checkMatrix = [
    { width: 1440, height: 900, iconSize: 'lg', labelStyle: 'auto', minHeight: 16 },
    { width: 1280, height: 800, iconSize: 'lg', labelStyle: 'auto', minHeight: 16 },
    { width: 1280, height: 720, iconSize: 'lg', labelStyle: 'auto', minHeight: 16 },
    { width: 1024, height: 700, iconSize: 'md', labelStyle: 'auto', minHeight: 16 },
    { width: 1024, height: 700, iconSize: 'lg', labelStyle: 'auto', minHeight: 16 },
    { width: 1024, height: 700, iconSize: 'md', labelStyle: 'pill', minHeight: 20 },
    { width: 1024, height: 700, iconSize: 'lg', labelStyle: 'pill', minHeight: 20 },
  ];

  for (const { width, height, iconSize, labelStyle, minHeight } of checkMatrix) {
    await t.page.setViewportSize({ width, height });
    const nextState = {
      ...state,
      wallpaper: { ...state.wallpaper, source: 'color', colorId: 'mist' },
      appearance: { ...state.appearance, iconSize, labelStyle },
    };
    await t.seedStorage({
      'shining-layout-storage': JSON.stringify({ state: nextState, version: 5 }),
    });
    await t.reload();
    await t.page.waitForTimeout(150);

    const metrics = await t.page.evaluate(() => {
      const shortcutWidgets = Array.from(document.querySelectorAll('[data-widget-type="shortcut"]'));
      const folderWidget = document.querySelector('[data-widget-type="folder"]');
      const shortcutMetrics = shortcutWidgets.map((widget) => {
        const icon = widget.querySelector('[data-shortcut-icon-root]');
        const label = widget.querySelector('[data-shortcut-label]');
        const iconRect = icon ? icon.getBoundingClientRect() : null;
        const labelRect = label ? label.getBoundingClientRect() : null;
        return {
          title: label?.textContent?.trim() ?? '',
          clientHeight: label ? label.clientHeight : 0,
          scrollHeight: label ? label.scrollHeight : 0,
          flexShrink: label ? getComputedStyle(label).flexShrink : '',
          iconTop: iconRect ? iconRect.top : 0,
          iconBottom: iconRect ? iconRect.bottom : 0,
          labelTop: labelRect ? labelRect.top : 0,
          labelBottom: labelRect ? labelRect.bottom : 0,
        };
      });

      const folderIcon = folderWidget?.querySelector('[data-shortcut-merge-anchor]');
      const folderLabel = folderWidget?.querySelector('[data-shortcut-label]');
      const folderIconRect = folderIcon ? folderIcon.getBoundingClientRect() : null;
      const folderLabelRect = folderLabel ? folderLabel.getBoundingClientRect() : null;

      return {
        shortcuts: shortcutMetrics,
        folder: folderLabel
          ? {
              clientHeight: folderLabel.clientHeight,
              scrollHeight: folderLabel.scrollHeight,
              flexShrink: getComputedStyle(folderLabel).flexShrink,
              iconTop: folderIconRect ? folderIconRect.top : 0,
              iconBottom: folderIconRect ? folderIconRect.bottom : 0,
              labelTop: folderLabelRect ? folderLabelRect.top : 0,
              labelBottom: folderLabelRect ? folderLabelRect.bottom : 0,
            }
          : null,
      };
    });

    t.assert(metrics.shortcuts.length === shortcuts.length, `${width}x${height} ${iconSize}/${labelStyle} 应渲染 ${shortcuts.length} 个快捷方式`);
    t.assert(metrics.folder !== null, `${width}x${height} ${iconSize}/${labelStyle} 应渲染文件夹`);
    t.assert(
      metrics.folder.clientHeight >= minHeight && metrics.folder.flexShrink === '0',
      `${width}x${height} ${iconSize}/${labelStyle} 文件夹标签异常: clientHeight=${metrics.folder.clientHeight}, flexShrink=${metrics.folder.flexShrink}`,
    );

    for (const sc of metrics.shortcuts) {
      t.assert(
        sc.clientHeight >= minHeight && sc.clientHeight === metrics.folder.clientHeight && sc.flexShrink === '0',
        `${width}x${height} ${iconSize}/${labelStyle} 快捷方式 "${sc.title}" 标签高度异常: clientHeight=${sc.clientHeight}, folderClientHeight=${metrics.folder.clientHeight}, flexShrink=${sc.flexShrink}, expected>=${minHeight}`,
      );
      t.assert(
        Math.abs(sc.iconTop - metrics.folder.iconTop) <= 1 &&
          Math.abs(sc.iconBottom - metrics.folder.iconBottom) <= 1,
        `${width}x${height} ${iconSize}/${labelStyle} 快捷方式 "${sc.title}" 图标未与文件夹基线对齐: sc=(${sc.iconTop.toFixed(1)},${sc.iconBottom.toFixed(1)}), folder=(${metrics.folder.iconTop.toFixed(1)},${metrics.folder.iconBottom.toFixed(1)})`,
      );
      t.assert(
        Math.abs(sc.labelTop - metrics.folder.labelTop) <= 1 &&
          Math.abs(sc.labelBottom - metrics.folder.labelBottom) <= 1,
        `${width}x${height} ${iconSize}/${labelStyle} 快捷方式 "${sc.title}" 标签未与文件夹基线对齐: sc=(${sc.labelTop.toFixed(1)},${sc.labelBottom.toFixed(1)}), folder=(${metrics.folder.labelTop.toFixed(1)},${metrics.folder.labelBottom.toFixed(1)})`,
      );
    }
  }

  t.log('labels white/black/snow/pill + viewport unclipped/baseline alignment OK');
}
