// E2E：设置抽屉间距、字号与控件规范（DESIGN §7.0）。
// 1) 逐分栏与条件态量取节间距、标题→首控件、行距/行高、块标签间距、说明文字距离、字号/字重、轨道/胶囊/状态行；
// 2) 全部分栏（外观 / 组件 / 壁纸 / 搜索 / 数据）在浅色与深色 UI 下校验主题计算样式；设置 E2E_SCREENSHOTS=1 时输出抽屉裁切图与拼图。
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FIXTURES = path.resolve(HERE, '../fixtures');
const LAYOUT_KEY = 'shining-layout-storage';
const TOLERANCE = 1;
const THEME_DIR = 'themes';
const CAPTURE_SCREENSHOTS = process.env.E2E_SCREENSHOTS === '1';

const wallpaper = (overrides = {}) => ({
  source: 'bing',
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
  dim: 15,
  blur: 0,
  ...overrides,
});

const state = (wallpaperSettings, generalOverrides = {}) => ({
  pages: [
    [
      { i: 'clock', x: 2, y: 0, w: 2, h: 2, type: 'clock', pinned: true, data: { variant: 'default' } },
      { i: 'weather', x: 14, y: 0, w: 2, h: 2, type: 'weather', pinned: true, data: { variant: 'default' } },
    ],
  ],
  currentPage: 0,
  general: {
    searchEngine: 'google',
    customSearchTemplate: 'https://www.google.com/search?q=%s',
    openInNewTab: true,
    ...generalOverrides,
  },
  wallpaper: wallpaperSettings,
  appearance: { labelStyle: 'auto', showLabels: true, iconSize: 'md' },
  widgets: {
    clock: { hour24: true, showSeconds: false, showLunar: true },
    weather: { locationMode: 'city', city: null },
    search: { suggest: true },
  },
});

const GEOCODE_RESULTS = [
  { name: '杭州', latitude: 30.2741, longitude: 120.1551, admin1: '浙江省', country: '中国' },
  { name: '杭州市', latitude: 30.25, longitude: 120.1667, admin1: '浙江省', country: '中国' },
];

/** 七个壁纸来源 + 条件态 + 其余四个分栏（离线，用于间距、字号与失败状态行）。 */
const CASES = [
  { id: 'wallpaper-bing', tab: 'wallpaper', title: '壁纸 · Bing 每日', wallpaper: wallpaper({ source: 'bing' }) },
  {
    id: 'wallpaper-unsplash-nokey',
    tab: 'wallpaper',
    title: '壁纸 · Unsplash（未填 Key）',
    wallpaper: wallpaper({ source: 'unsplash', unsplashKey: '' }),
  },
  {
    id: 'wallpaper-unsplash-key',
    tab: 'wallpaper',
    title: '壁纸 · Unsplash（已填 Key）',
    wallpaper: wallpaper({ source: 'unsplash', unsplashKey: 'demo-key-1234' }),
  },
  {
    id: 'wallpaper-unsplash-custom-edit',
    tab: 'wallpaper',
    title: '壁纸 · Unsplash（自定义关键词+修改 Key）',
    wallpaper: wallpaper({
      source: 'unsplash',
      unsplashKey: 'demo-key-1234',
      unsplashTopic: 'custom',
      unsplashCustom: 'mountain lake',
    }),
    prepare: async (t) => {
      await t.page.getByTestId('unsplash-keyword').waitFor({ state: 'visible' });
      await t.page.getByTestId('unsplash-key-status').getByRole('button', { name: '修改' }).click();
      await t.page.getByTestId('unsplash-key-input').waitFor({ state: 'visible' });
    },
  },
  {
    id: 'wallpaper-wallhaven',
    tab: 'wallpaper',
    title: '壁纸 · 精选 4K',
    // 自定义主题让关键词输入框也一起被量取。
    wallpaper: wallpaper({ source: 'wallhaven', wallhavenTopic: 'custom', wallhavenCustom: 'mountain lake' }),
  },
  { id: 'wallpaper-favorites', tab: 'wallpaper', title: '壁纸 · 我的收藏', wallpaper: wallpaper({ source: 'favorites' }) },
  { id: 'wallpaper-local', tab: 'wallpaper', title: '壁纸 · 本地图片', wallpaper: wallpaper({ source: 'local' }) },
  {
    id: 'wallpaper-color',
    tab: 'wallpaper',
    title: '壁纸 · 纯色渐变',
    wallpaper: wallpaper({ source: 'color', colorId: 'midnight' }),
  },
  { id: 'appearance', tab: 'appearance', title: '外观' },
  { id: 'widgets', tab: 'widgets', title: '组件' },
  {
    id: 'widgets-city-results',
    tab: 'widgets',
    title: '组件 · 城市搜索结果',
    geocodeMode: 'results',
    prepare: async (t) => {
      await t.page.getByTestId('weather-city-input').fill('杭州');
      await t.page.getByTestId('weather-city-result-0').waitFor({ state: 'visible', timeout: 10_000 });
    },
  },
  {
    id: 'widgets-city-error',
    tab: 'widgets',
    title: '组件 · 城市搜索失败',
    geocodeMode: 'error',
    prepare: async (t) => {
      await t.page.getByTestId('weather-city-input').fill('杭州');
      await t.page
        .getByTestId('settings-panel-widgets')
        .getByText('搜索失败，请重试')
        .waitFor({ state: 'visible', timeout: 10_000 });
    },
  },
  { id: 'search', tab: 'search', title: '搜索' },
  {
    id: 'search-custom',
    tab: 'search',
    title: '搜索 · 自定义引擎',
    general: {
      searchEngine: 'custom',
      activeCustomEngineId: 'gh',
      customSearchEngines: [
        { id: 'gh', name: 'GitHub', keyword: 'gh', template: 'https://github.com/search?q=%s' },
      ],
    },
  },
  { id: 'data', tab: 'data', title: '数据' },
  {
    id: 'data-status',
    tab: 'data',
    title: '数据 · 导入状态提示',
    prepare: async (t) => {
      await t.page
        .locator('[data-testid="settings-panel-data"] input[type="file"][accept*="json"]')
        .setInputFiles({
          name: 'invalid-backup.json',
          mimeType: 'application/json',
          buffer: Buffer.from('{invalid'),
        });
      await t.page
        .getByTestId('settings-panel-data')
        .getByText(/导入失败/)
        .waitFor({ state: 'visible', timeout: 10_000 });
    },
  },
];

// 深色图 → 浅色字 → 浅色抽屉；浅色图 → 深色字 → 深色抽屉。
// 13–17KB 的 fixture 会被 50KB 下限挡掉，所以补零到 64KB（JPEG 解码忽略 EOI 之后的数据）。
const THEMES = {
  light: { drawer: 'light', tone: 'dark', fixture: 'bright-snow.jpg', colorId: 'mist' },
  dark: { drawer: 'dark', tone: 'light', fixture: 'black.jpg', colorId: 'midnight' },
};

const THEME_CASES = [
  { id: 'appearance', tab: 'appearance', title: '外观', source: 'color' },
  { id: 'widgets', tab: 'widgets', title: '组件', source: 'color' },
  { id: 'wallpaper-bing', tab: 'wallpaper', title: '壁纸 · Bing 每日', source: 'bing', expect: '主题壁纸' },
  {
    id: 'wallpaper-unsplash-key',
    tab: 'wallpaper',
    title: '壁纸 · Unsplash（已填 Key）',
    source: 'unsplash',
    expect: 'Alice',
  },
  // 卡片首行用的是实测图片分辨率（引擎按 blob 分析），fixture 为 1920×1080。
  { id: 'wallpaper-wallhaven', tab: 'wallpaper', title: '壁纸 · 精选 4K', source: 'wallhaven', expect: '1920×1080' },
  { id: 'search', tab: 'search', title: '搜索', source: 'color', general: { searchEngine: 'custom' } },
  { id: 'data', tab: 'data', title: '数据', source: 'color' },
];

// 计算样式可能是 oklch（Tailwind 4），统一在页面里转成 RGBA 通道再比对。
const THEME_EXPECT = {
  light: {
    trackBg: [244, 244, 245, 255],
    activeBg: [255, 255, 255, 255],
    activeColor: [24, 24, 27, 255],
    chipBg: [255, 255, 255, 255],
    chipBorder: [228, 228, 231, 255],
    // Tailwind 4 的 indigo-500 = #615fff（oklch 调色板），即 rgb(97, 95, 255)。
    chipSelected: [97, 95, 255, 255],
  },
  dark: {
    trackBg: [255, 255, 255, 15],
    activeBg: [63, 63, 71, 255],
    activeColor: [255, 255, 255, 255],
    chipBg: [255, 255, 255, 15],
    chipBorder: [0, 0, 0, 0],
    // Tailwind 4 的 indigo-500 = #615fff（oklch 调色板），即 rgb(97, 95, 255)。
    chipSelected: [97, 95, 255, 255],
  },
};

const MEASURE = () => {
  const round = (value) => Math.round(value * 100) / 100;
  const rect = (element) => element.getBoundingClientRect();
  const gap = (before, after) => round(rect(after).top - rect(before).bottom);
  const drawer = document.querySelector('[data-testid="settings-drawer"]');
  const panel = document.querySelector('[data-testid^="settings-panel-"]');
  const drawerRect = rect(drawer);
  const drawerStyle = getComputedStyle(drawer);
  const tone = document.documentElement.dataset.tone === 'light' ? 'light' : 'dark';

  const canvas = document.createElement('canvas');
  canvas.width = 1;
  canvas.height = 1;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  const rgba = (color) => {
    if (!color) return null;
    context.clearRect(0, 0, 1, 1);
    context.fillStyle = color;
    context.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = context.getImageData(0, 0, 1, 1).data;
    return [r, g, b, a];
  };

  const trackMetrics = (track) => {
    const trackStyle = getComputedStyle(track);
    const segments = [...track.querySelectorAll('[data-settings-segment]')];
    const active =
      segments.find((segment) => segment.getAttribute('aria-selected') === 'true') ??
      segments.find((segment) => segment.getAttribute('aria-pressed') === 'true') ??
      segments[0];
    const firstStyle = segments[0] ? getComputedStyle(segments[0]) : null;
    const activeStyle = active ? getComputedStyle(active) : null;
    return {
      label: track.getAttribute('aria-label'),
      size: track.dataset.settingsSegmentedSize,
      height: round(rect(track).height),
      radius: trackStyle.borderTopLeftRadius,
      padding: trackStyle.paddingTop,
      bg: rgba(trackStyle.backgroundColor),
      segmentCount: segments.length,
      segmentRadius: firstStyle?.borderTopLeftRadius ?? null,
      segmentFont: firstStyle?.fontSize ?? null,
      segmentGrow: firstStyle?.flexGrow ?? null,
      activeBg: activeStyle ? rgba(activeStyle.backgroundColor) : null,
      activeColor: activeStyle ? rgba(activeStyle.color) : null,
      activeShadow: activeStyle?.boxShadow ?? null,
    };
  };

  const chipMetrics = (group) => {
    const groupStyle = getComputedStyle(group);
    const chips = [...group.querySelectorAll('[data-settings-chip]')];
    const active = chips.find((chip) => chip.getAttribute('aria-pressed') === 'true') ?? chips[0];
    const inactive = chips.find((chip) => chip.getAttribute('aria-pressed') === 'false');
    const chipStyle = chips[0] ? getComputedStyle(chips[0]) : null;
    const inactiveStyle = inactive ? getComputedStyle(inactive) : null;
    return {
      label: group.getAttribute('aria-label'),
      gap: groupStyle.columnGap,
      height: chips[0] ? round(rect(chips[0]).height) : null,
      radius: chipStyle?.borderTopLeftRadius ?? null,
      paddingX: chipStyle ? [chipStyle.paddingLeft, chipStyle.paddingRight] : null,
      selectedBg: active ? rgba(getComputedStyle(active).backgroundColor) : null,
      selectedColor: active ? rgba(getComputedStyle(active).color) : null,
      unselectedBg: inactiveStyle ? rgba(inactiveStyle.backgroundColor) : null,
      unselectedBorder: inactiveStyle
        ? { width: inactiveStyle.borderTopWidth, color: rgba(inactiveStyle.borderTopColor) }
        : null,
    };
  };

  // 行与行：只在同一节/同一栈内比较，跨节不算“行间距”。
  const rowGaps = [];
  for (const parent of panel.querySelectorAll('[data-settings-body], [data-settings-card]')) {
    const rows = [...parent.children].filter(
      (child) => child.matches('[data-settings-row]') && child.getClientRects().length > 0,
    );
    for (let index = 1; index < rows.length; index += 1) {
      rowGaps.push({ value: gap(rows[index - 1], rows[index]) });
    }
  }

  // 块与块之间：同一节的内容区（或没有节标题的分栏根栈）内 12px。
  const bodyItems = [];
  for (const parent of panel.querySelectorAll('[data-settings-body]')) {
    const items = [...parent.children].filter(
      (child) => child.getClientRects().length > 0 && rect(child).height > 0,
    );
    for (let index = 1; index < items.length; index += 1) {
      bodyItems.push({ value: gap(items[index - 1], items[index]) });
    }
  }

  const sections = [...panel.querySelectorAll('[data-settings-section]')];
  const tabTrack = drawer.querySelector(':scope > [data-settings-segmented]');

  // Visual extent (box + outer ring from a zero-blur box-shadow + transforms) must stay inside the 24px content margins.
  // Elements under an ancestor that clips (overflow ≠ visible) are covered by checking that ancestor instead.
  const contentLeft = drawerRect.left + parseFloat(drawerStyle.borderLeftWidth) + 24;
  const contentRight = drawerRect.right - parseFloat(drawerStyle.borderRightWidth) - 24;
  const outerRing = (style) => {
    let left = 0;
    let right = 0;
    for (const shadow of style.boxShadow === 'none' ? [] : style.boxShadow.split(/,(?![^(]*\))/)) {
      if (/inset/.test(shadow)) continue;
      const numbers = (shadow.replace(/rgba?\([^)]*\)|oklch\([^)]*\)|oklab\([^)]*\)|color-mix\(.*\)|#[0-9a-f]+/gi, '').match(/-?[\d.]+px/g) ?? []).map(parseFloat);
      const [x = 0, , blur = 0, spread = 0] = numbers;
      if (blur > 0 || spread <= 0) continue;
      left = Math.max(left, spread - x);
      right = Math.max(right, spread + x);
    }
    return { left, right };
  };
  const clippedByAncestor = (element) => {
    for (let node = element.parentElement; node && node !== panel; node = node.parentElement) {
      if (getComputedStyle(node).overflowX !== 'visible') return true;
    }
    return false;
  };
  const describe = (element) =>
    `${element.tagName.toLowerCase()}${element.dataset.testid ? `[${element.dataset.testid}]` : ''}「${(element.textContent ?? '').trim().slice(0, 12)}」`;
  const marginOverflow = [];
  for (const element of panel.querySelectorAll('*')) {
    const style = getComputedStyle(element);
    const box = rect(element);
    if (box.width === 0 || box.height === 0 || style.visibility === 'hidden' || style.display === 'none') continue;
    if (clippedByAncestor(element)) continue;
    const ring = outerRing(style);
    const left = box.left - ring.left;
    const right = box.right + ring.right;
    if (left < contentLeft - 0.5 || right > contentRight + 0.5) {
      marginOverflow.push(`${describe(element)} L${round(left - contentLeft)} R${round(right - contentRight)}`);
    }
  }

  return {
    marginOverflow,
    theme: tone === 'light' ? 'dark' : 'light',
    tone,
    contentInset: {
      left: round(rect(sections[0] ?? panel.firstElementChild ?? panel).left - drawerRect.left - parseFloat(drawerStyle.borderLeftWidth)),
      right: round(drawerRect.right - rect(panel.lastElementChild ?? panel).right),
      drawerPadding: [drawerStyle.paddingLeft, drawerStyle.paddingRight],
      scrollbar: panel.offsetWidth - panel.clientWidth,
    },
    sectionGaps: sections.slice(1).map((section, index) => gap(sections[index], section)),
    headingGaps: sections.map((section) => {
      const heading = section.querySelector('[data-settings-heading]');
      return heading ? gap(heading, heading.nextElementSibling) : null;
    }),
    rowGaps,
    rowHeights: [...panel.querySelectorAll('[data-settings-row]')].map((row) => round(rect(row).height)),
    bodyItems,
    blockLabelGaps: [...panel.querySelectorAll('[data-settings-block]')].map((block) => {
      const label = block.querySelector('[data-settings-block-label]');
      const control = block.querySelector('[data-settings-block-control]');
      return label && control ? { label: label.textContent.trim().slice(0, 10), value: gap(label, control) } : null;
    }),
    hintGaps: [...panel.querySelectorAll('[data-settings-block]')]
      .map((block) => {
        const control = block.querySelector('[data-settings-block-control]');
        const hint = block.querySelector('[data-settings-hint]');
        return control && hint ? { hint: hint.textContent.trim().slice(0, 10), value: gap(control, hint) } : null;
      })
      .filter(Boolean),
    tabTrack: tabTrack ? trackMetrics(tabTrack) : null,
    tracks: [...panel.querySelectorAll('[data-settings-segmented]')].map(trackMetrics),
    chips: [...panel.querySelectorAll('[data-settings-chips]')].map(chipMetrics),
    typography: {
      headings: [...panel.querySelectorAll('[data-settings-heading]')].map((el) => {
        const style = getComputedStyle(el);
        return { text: (el.textContent ?? '').trim().slice(0, 12), fontSize: style.fontSize, fontWeight: style.fontWeight };
      }),
      rowLabels: [...panel.querySelectorAll('[data-settings-row] > label:first-child, [data-settings-row] > span:first-child')].map((el) => {
        const style = getComputedStyle(el);
        return { text: (el.textContent ?? '').trim().slice(0, 12), fontSize: style.fontSize, fontWeight: style.fontWeight };
      }),
      hints: [...panel.querySelectorAll('[data-settings-hint]')].map((el) => {
        const style = getComputedStyle(el);
        return { text: (el.textContent ?? '').trim().slice(0, 12), fontSize: style.fontSize, fontWeight: style.fontWeight };
      }),
      chips: [...panel.querySelectorAll('[data-settings-chip]')].map((el) => {
        const style = getComputedStyle(el);
        return { text: (el.textContent ?? '').trim().slice(0, 12), fontSize: style.fontSize, fontWeight: style.fontWeight };
      }),
    },
    statusRows: [...panel.querySelectorAll('[data-settings-status]')].map((row) => {
      const rowRect = rect(row);
      const button = row.querySelector('button');
      const buttonStyle = button ? getComputedStyle(button) : null;
      const buttonRect = button ? rect(button) : null;
      return {
        label: row.textContent.trim().slice(0, 14),
        fontSize: getComputedStyle(row).fontSize,
        button: buttonStyle
          ? {
              height: round(buttonRect.height),
              radius: buttonStyle.borderTopLeftRadius,
              paddingX: [buttonStyle.paddingLeft, buttonStyle.paddingRight],
              centerDelta: round(buttonRect.top + buttonRect.height / 2 - (rowRect.top + rowRect.height / 2)),
              rightGap: round(rowRect.right - buttonRect.right),
            }
          : null,
      };
    }),
  };
};

const paddedJpeg = (file) => {
  const bytes = fs.readFileSync(path.join(FIXTURES, file));
  if (bytes.length >= 64 * 1024) return bytes;
  const padded = Buffer.alloc(64 * 1024);
  bytes.copy(padded);
  return padded;
};

const DAYS = [
  {
    startdate: '20261116',
    urlbase: '/th?id=OHR.Spacing',
    title: '主题壁纸',
    copyright: '主题版权（Example）',
    copyrightlink: 'https://example.com/spacing',
  },
];

const photo = {
  id: 'p1',
  width: 3840,
  height: 2160,
  alt_description: 'mountain lake',
  description: '',
  user: { name: 'Alice' },
  urls: { raw: 'https://images.unsplash.com/photo-p1' },
  links: {
    html: 'https://unsplash.com/photos/p1',
    download_location: 'https://api.unsplash.com/photos/p1/download',
  },
};

export default async function settingsSpacing(t) {
  const near = (actual, expected) => Math.abs(actual - expected) <= TOLERANCE;
  const check = (label, actual, expected) => {
    t.assert(near(actual, expected), `${label}：实测 ${actual}px，期望 ${expected}px（±${TOLERANCE}）`);
  };
  const checkEqual = (label, actual, expected) => {
    t.assert(actual === expected, `${label}：实测 ${actual}，期望 ${expected}`);
  };
  const checkColor = (label, actual, expected, tolerance = 2) => {
    t.assert(Array.isArray(actual), `${label}：未取到计算色`);
    const ok = expected.every((value, index) => Math.abs(actual[index] - value) <= tolerance);
    t.assert(
      ok,
      `${label}：实测 rgba(${actual.join(', ')})，期望 rgba(${expected.join(', ')})（±${tolerance}）`,
    );
  };

  const openDrawer = async (tab) => {
    await t.page.locator('button[title="Settings"]').click();
    await t.page.getByTestId('settings-drawer').waitFor({ state: 'visible' });
    await t.page.getByTestId(`settings-tab-${tab}`).click();
    await t.page.getByTestId(`settings-panel-${tab}`).waitFor({ state: 'visible' });
    await t.page.evaluate(async () => {
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const drawer = document.querySelector('[data-testid="settings-drawer"]');
      const animations = (drawer ? drawer.getAnimations({ subtree: true }) : document.getAnimations()).filter(
        (animation) => animation.effect?.getComputedTiming().iterations !== Infinity,
      );
      await Promise.allSettled(animations.map((animation) => animation.finished));
    });
    await t.page.waitForTimeout(150);
  };

  const assertControls = (label, metrics) => {
    const expect = THEME_EXPECT[metrics.theme];
    const tracks = [metrics.tabTrack, ...metrics.tracks].filter(Boolean);

    tracks.forEach((track) => {
      const tag = `${label} / 轨道「${track.label}」`;
      const expectedHeight = track.size === 'tab' ? 36 : 32;
      check(`${tag}高度`, track.height, expectedHeight);
      checkEqual(`${tag}圆角`, track.radius, '10px');
      check(`${tag}内边距`, parseFloat(track.padding), 3);
      checkColor(`${tag}底色`, track.bg, expect.trackBg);
      checkEqual(`${tag}分段圆角`, track.segmentRadius, '7px');
      checkEqual(`${tag}分段字号`, track.segmentFont, track.size === 'tab' ? '14px' : '13px');
      checkEqual(`${tag}分段 flex-1`, track.segmentGrow, '1');
      if (track.size !== 'tab') {
        t.assert(
          track.segmentCount >= 2 && track.segmentCount <= 4,
          `${tag}：${track.segmentCount} 个选项应改用胶囊组（轨道式仅 2–4 个）`,
        );
      }
      checkColor(`${tag}选中底色`, track.activeBg, expect.activeBg);
      checkColor(`${tag}选中字色`, track.activeColor, expect.activeColor);
      t.assert(
        track.activeShadow.includes('rgba(0, 0, 0, 0.08)'),
        `${tag}选中阴影：实测 ${track.activeShadow}，期望含 rgba(0, 0, 0, 0.08)`,
      );
    });

    metrics.chips.forEach((group) => {
      const tag = `${label} / 胶囊组「${group.label}」`;
      checkEqual(`${tag}间距`, group.gap, '8px');
      check(`${tag}高度`, group.height, 32);
      checkEqual(`${tag}圆角`, group.radius, '10px');
      checkEqual(`${tag}左右内边距`, group.paddingX.join('/'), '12px/12px');
      checkColor(`${tag}选中底色`, group.selectedBg, expect.chipSelected);
      checkColor(`${tag}选中字色`, group.selectedColor, [255, 255, 255, 255]);
      checkColor(`${tag}未选中底色`, group.unselectedBg, expect.chipBg);
      checkColor(`${tag}未选中描边色`, group.unselectedBorder.color, expect.chipBorder);
      checkEqual(`${tag}未选中描边宽`, group.unselectedBorder.width, '1px');
    });

    metrics.statusRows.forEach((row) => {
      const tag = `${label} / 状态行「${row.label}」`;
      checkEqual(`${tag}字号`, row.fontSize, '12px');
      if (!row.button) return;
      check(`${tag}按钮高度`, row.button.height, 24);
      checkEqual(`${tag}按钮圆角`, row.button.radius, '8px');
      checkEqual(`${tag}按钮左右内边距`, row.button.paddingX.join('/'), '8px/8px');
      t.assert(Math.abs(row.button.centerDelta) <= TOLERANCE, `${tag}按钮未垂直居中：偏移 ${row.button.centerDelta}px`);
      check(`${tag}按钮行尾距离`, row.button.rightGap, 0);
    });

    metrics.typography.headings.forEach((entry) => {
      checkEqual(`${label} / 节标题「${entry.text}」字号`, entry.fontSize, '13px');
      checkEqual(`${label} / 节标题「${entry.text}」字重`, entry.fontWeight, '600');
    });
    metrics.typography.rowLabels.forEach((entry) => {
      checkEqual(`${label} / 设置行标签「${entry.text}」字号`, entry.fontSize, '14px');
    });
    metrics.typography.hints.forEach((entry) => {
      checkEqual(`${label} / 说明文字「${entry.text}」字号`, entry.fontSize, '12px');
    });
    metrics.typography.chips.forEach((entry) => {
      checkEqual(`${label} / 胶囊「${entry.text}」字号`, entry.fontSize, '13px');
    });
  };

  const assertLayout = (label, metrics) => {
    // DESIGN §7.0: right margin is always 24px with or without a scrollbar; the scrollbar sits at the drawer edge, 16px from the content
    t.assert(
      metrics.marginOverflow.length === 0,
      `${label} / 元素（含外描边、缩放）超出左右 24px 内容边距：${metrics.marginOverflow.slice(0, 6).join('；')}`,
    );
    check(`${label} / 内容区左边距`, metrics.contentInset.left, 24);
    check(`${label} / 内容区右边距`, metrics.contentInset.right, 24);
    check(`${label} / 滚动条槽宽`, metrics.contentInset.scrollbar, 8);
    check(`${label} / 内容到滚动条`, metrics.contentInset.right - metrics.contentInset.scrollbar, 16);
    metrics.contentInset.drawerPadding.forEach((value, index) => {
      checkEqual(`${label} / 抽屉 ${index === 0 ? '左' : '右'}内边距`, value, '24px');
    });

    metrics.sectionGaps.forEach((value, index) => check(`${label} / 第 ${index + 1}→${index + 2} 节间距`, value, 24));
    metrics.headingGaps.forEach((value, index) => {
      if (value !== null) check(`${label} / 第 ${index + 1} 节标题→首控件`, value, 12);
    });

    metrics.rowGaps.forEach((entry, index) => check(`${label} / 第 ${index + 1} 处行间距`, entry.value, 12));
    metrics.rowHeights.forEach((value, index) => {
      t.assert(value >= 36 - TOLERANCE, `${label} / 第 ${index + 1} 行行高：实测 ${value}px，期望 ≥36px`);
    });

    metrics.blockLabelGaps.forEach((entry) => {
      if (entry) check(`${label} / 块「${entry.label}」标签→控件`, entry.value, 8);
    });
    metrics.hintGaps.forEach((entry) => check(`${label} / 说明「${entry.hint}」→控件`, entry.value, 6));
    metrics.bodyItems.forEach((entry, index) => check(`${label} / 第 ${index + 1} 处块间距`, entry.value, 12));
  };

  const shotDrawer = async (file) => {
    const neededHeight = await t.evalExt(() => {
      const drawer = document.querySelector('[data-testid="settings-drawer"]');
      const panel = document.querySelector('[data-testid^="settings-panel-"]');
      const chrome = drawer.getBoundingClientRect().height - panel.getBoundingClientRect().height;
      return Math.min(2800, Math.ceil(panel.scrollHeight + chrome + 8));
    });
    await t.page.setViewportSize({ width: 1280, height: neededHeight });
    await t.page.waitForTimeout(200);
    await t.page
      .locator('[data-testid="settings-drawer"]')
      .screenshot({ path: file, animations: 'disabled' });
    await t.page.setViewportSize({ width: 1280, height: 900 });
  };

  // ---------- 1. 间距 / 控件规范（离线，含失败状态行） ----------
  await t.clearAll();
  await t.seedStorage({ [LAYOUT_KEY]: JSON.stringify({ state: state(wallpaper()), version: 5 }) });
  await t.reload();
  await t.page.setViewportSize({ width: 1280, height: 900 });
  await t.page.locator('button[title="Settings"]').click();
  await t.page.getByTestId('settings-drawer').waitFor({ state: 'visible' });

  // 本地图片 + 收藏：上传 3 张 fixture，再把第一张加入收藏，供“我的收藏/本地图片”两栏截图。
  await t.page.getByTestId('wallpaper-source-local').click();
  await t.page.getByTestId('local-file-input').setInputFiles([
    path.join(FIXTURES, 'wallpaper-bing.jpg'),
    path.join(FIXTURES, 'black.jpg'),
    path.join(FIXTURES, 'bright-snow.jpg'),
  ]);
  await t.page.waitForFunction(
    () => document.querySelectorAll('[data-testid="local-tile"]').length >= 3,
    undefined,
    { timeout: 60_000 },
  );
  await t.page.getByTestId('local-tile').first().locator('button').first().click();
  await t.page.waitForTimeout(500);
  await t.page.getByTestId('wallpaper-section-current').getByRole('button', { name: '收藏', exact: true }).click();
  await t.page.waitForTimeout(500);
  await t.page.keyboard.press('Escape');
  await t.page.getByTestId('settings-drawer').waitFor({ state: 'hidden' });

  let geocodeMode = null;
  await t.route('https://geocoding-api.open-meteo.com/v1/search*', async (route) => {
    if (geocodeMode === 'results') {
      return { contentType: 'application/json', body: JSON.stringify({ results: GEOCODE_RESULTS }) };
    }
    if (geocodeMode === 'error') {
      return { status: 500, contentType: 'application/json', body: JSON.stringify({ error: true }) };
    }
    await route.abort('internetdisconnected');
    return null;
  });

  const rows = [];
  let lastWallpaper = wallpaper();
  for (const item of CASES) {
    if (item.wallpaper) lastWallpaper = item.wallpaper;
    await t.seedStorage({
      [LAYOUT_KEY]: JSON.stringify({ state: state(lastWallpaper, item.general), version: 5 }),
    });
    geocodeMode = item.geocodeMode ?? null;
    await t.reload();
    await t.page.setViewportSize({ width: 1280, height: 900 });
    await openDrawer(item.tab);
    if (item.prepare) {
      await item.prepare(t);
      await t.page.waitForTimeout(100);
    }

    const metrics = await t.evalExt(MEASURE);
    assertLayout(item.title, metrics);
    assertControls(item.title, metrics);

    rows.push({ title: item.title, metrics });
    if (CAPTURE_SCREENSHOTS) {
      await shotDrawer(path.join(t.outDir, `settings-${item.id}.png`));
      t.log(`截图 settings-${item.id}.png（${metrics.theme}）`);
    }
    geocodeMode = null;
  }

  // 测量表：分栏 × 指标 × 实测。
  for (const row of rows) {
    const m = row.metrics;
    const tracks = [m.tabTrack, ...m.tracks].filter(Boolean);
    t.log(
      `MEASURE ${row.title} [${m.theme}]: ` +
        `内容边距 L${m.contentInset.left}/R${m.contentInset.right} ` +
        `节间距[${m.sectionGaps.join(', ')}] ` +
        `标题→控件[${m.headingGaps.filter((value) => value !== null).join(', ')}] ` +
        `行距[${m.rowGaps.map((entry) => entry.value).join(', ')}] ` +
        `行高[${m.rowHeights.join(', ')}] ` +
        `块标签→控件[${m.blockLabelGaps.filter(Boolean).map((entry) => entry.value).join(', ')}] ` +
        `说明→控件[${m.hintGaps.map((entry) => entry.value).join(', ')}] ` +
        `块间距[${m.bodyItems.map((entry) => entry.value).join(', ')}] ` +
        `轨道 ${tracks.length ? tracks.map((track) => `${track.size}:${track.height}/${track.radius}/${track.padding}/${track.activeBg.join('/')}`).join(' ') : '—'} ` +
        `胶囊 ${m.chips.length ? m.chips.map((group) => `${group.height}/${group.radius}/${group.gap}/${group.selectedBg.join('/')}`).join(' ') : '—'} ` +
        `状态行 ${m.statusRows.length ? m.statusRows.map((status) => `${status.fontSize}${status.button ? `+${status.button.height}/${status.button.radius}` : ''}`).join(' ') : '—'}`,
    );
  }

  // ---------- 2. 浅色 / 深色主题截图 + 选中段计算样式 ----------
  let currentBody = paddedJpeg(THEMES.light.fixture);
  await t.route('**/HPImageArchive.aspx*', () => ({
    contentType: 'application/json',
    body: JSON.stringify({ images: DAYS }),
  }));
  await t.route('**/*_UHD.jpg', () => ({ body: currentBody, contentType: 'image/jpeg' }));
  await t.route('https://api.unsplash.com/**', (_route, request) => {
    const url = new URL(request.url());
    if (url.pathname.endsWith('/download')) {
      return { contentType: 'application/json', body: JSON.stringify({ url: 'https://images.unsplash.com/photo-p1' }) };
    }
    return { contentType: 'application/json', body: JSON.stringify([photo]) };
  });
  await t.route('https://images.unsplash.com/**', () => ({ body: currentBody, contentType: 'image/jpeg' }));
  await t.route('https://wallhaven.cc/api/v1/search*', () => ({
    contentType: 'application/json',
    body: JSON.stringify({
      data: [
        {
          id: 'spacingwh',
          url: 'https://wallhaven.cc/w/spacingwh',
          path: 'https://w.wallhaven.cc/full/spacingwh.jpg',
          dimension_x: 3840,
          dimension_y: 2160,
          file_size: 4_000_000,
        },
      ],
      meta: { last_page: 1 },
    }),
  }));
  await t.route('https://w.wallhaven.cc/**', () => ({ body: currentBody, contentType: 'image/jpeg' }));

  const themeDir = path.join(t.outDir, THEME_DIR);
  if (CAPTURE_SCREENSHOTS) fs.mkdirSync(themeDir, { recursive: true });
  let shotIndex = 0;
  for (const item of THEME_CASES) {
    for (const theme of ['light', 'dark']) {
      const spec = THEMES[theme];
      currentBody = paddedJpeg(spec.fixture);
      const settings =
        item.source === 'color'
          ? wallpaper({ source: 'color', colorId: spec.colorId })
          : wallpaper({
              source: item.source,
              unsplashKey: item.source === 'unsplash' ? 'demo-key-1234' : '',
            });

      await t.clearAll();
      await t.seedStorage({ [LAYOUT_KEY]: JSON.stringify({ state: state(settings, item.general), version: 5 }) });
      await t.reload();
      await t.page.setViewportSize({ width: 1280, height: 900 });

      if (item.source === 'color') {
        await t.page.getByTestId('wallpaper-color').waitFor({ state: 'visible', timeout: 20_000 });
      } else {
        await t.page.waitForFunction(
          ({ text, tone }) => {
            const info = document.querySelector('[data-testid="wallpaper-info"]');
            return (
              document.documentElement.dataset.tone === tone && Boolean(info?.textContent?.includes(text))
            );
          },
          { text: item.expect, tone: spec.tone },
          { timeout: 45_000 },
        );
      }
      await t.page.waitForFunction(
        (tone) => document.documentElement.dataset.tone === tone,
        spec.tone,
        { timeout: 20_000 },
      );
      await t.page.waitForTimeout(300);

      await openDrawer(item.tab);
      const metrics = await t.evalExt(MEASURE);
      checkEqual(`${theme} / ${item.title} 抽屉主题`, metrics.theme, theme);
      assertControls(`${theme} / ${item.title}`, metrics);

      if (CAPTURE_SCREENSHOTS) {
        shotIndex += 1;
        const file = path.join(themeDir, `${String(shotIndex).padStart(2, '0')}-${item.id}-${theme}.png`);
        await shotDrawer(file);
        t.log(`截图 ${THEME_DIR}/${path.basename(file)}`);
      }
      t.log(
        `THEME ${theme} / ${item.title}: ` +
          `轨道 ${metrics.tabTrack.height}/${metrics.tabTrack.bg.join('/')} → 选中 ${metrics.tabTrack.activeBg.join('/')}/${metrics.tabTrack.activeColor.join('/')}` +
          (metrics.tracks.length
            ? `；面板轨道 ${metrics.tracks
                .map((track) => `${track.label ?? '?'} ${track.height}/${track.padding} → ${track.activeBg.join('/')}/${track.activeColor.join('/')}`)
                .join('，')}`
            : '') +
          (metrics.chips.length
            ? `；胶囊 ${metrics.chips
                .map((group) => `${group.label ?? '?'} ${group.height}/${group.radius}/gap ${group.gap} → ${group.selectedBg.join('/')}`)
                .join('，')}`
            : ''),
      );
    }
  }

  if (CAPTURE_SCREENSHOTS) {
    execFileSync(
      process.execPath,
      [path.resolve(HERE, '../montage.mjs'), themeDir, '--cols', '2', '--out', 'themes-montage.png'],
      { stdio: 'inherit' },
    );
    t.log(`${THEME_DIR}/themes-montage.png`);
  }
}
