const shortcutTitles = ['GitHub', 'Bilibili', '知乎', 'Gmail', 'Figma', 'YouTube', 'Notion', 'Linear'];

const shortcuts = shortcutTitles.map((title, index) => ({
  i: `grid-sc-${index + 1}`,
  x: index,
  y: 3,
  w: 1,
  h: 1,
  type: 'shortcut',
  pinned: false,
  data: {
    title,
    url: `https://example.com/${index + 1}`,
  },
}));

const state = {
  pages: [
    [
      { i: 'clock', x: 2, y: 0, w: 2, h: 2, type: 'clock', pinned: true, data: { variant: 'analog' } },
      { i: 'search', x: 5, y: 0, w: 8, h: 1, type: 'search', pinned: true, data: { variant: 'default' } },
      {
        i: 'weather',
        x: 12,
        y: 0,
        w: 4,
        h: 2,
        type: 'weather',
        pinned: true,
        data: { variant: 'forecast' },
      },
      ...shortcuts,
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
    weather: {
      locationMode: 'city',
      city: { name: '杭州', latitude: 30.29365, longitude: 120.16142, admin: '浙江省', country: '中国' },
    },
    search: { suggest: true },
  },
};

async function measure(page) {
  return page.evaluate(() => {
    const layoutElement = document.querySelector('.layout');
    const layoutRect = layoutElement.getBoundingClientRect();
    const items = [...document.querySelectorAll('.react-grid-item')].map((element) => {
      const rect = element.getBoundingClientRect();
      return {
        id: element.dataset.widgetId ?? '',
        type: element.dataset.widgetType ?? '',
        left: rect.left,
        top: rect.top,
        right: rect.right,
        bottom: rect.bottom,
        width: rect.width,
        height: rect.height,
      };
    });

    return {
      viewport: { width: window.innerWidth, height: window.innerHeight },
      layout: {
        left: layoutRect.left,
        right: layoutRect.right,
        width: layoutRect.width,
        top: layoutRect.top,
      },
      items,
    };
  });
}

const intersects = (a, b) =>
  a.left < b.right - 0.5 &&
  b.left < a.right - 0.5 &&
  a.top < b.bottom - 0.5 &&
  b.top < a.bottom - 0.5;

/** DESIGN §10.1 v0.3.1 grid geometry (16 columns); `top` is measured from the viewport (G-08). */
export function computeGridMetrics(vw, vh) {
  const byWidth = (vw - 96) / (16 + 15 * 0.26);
  const byHeight = (vh - 168) / (8 + 7 * 0.26);
  const S = Math.min(160, Math.max(44, Math.floor(Math.min(byWidth, byHeight))));
  const gap = Math.min(40, Math.max(12, Math.round(S * 0.26)));
  const height = 8 * S + 7 * gap;
  return { S, gap, width: 16 * S + 15 * gap, height, top: Math.max(88, Math.round((vh - height) * 0.4)) };
}

function assertGeometry(t, label, metrics, expectedWidth, expectedTop) {
  const leftMargin = metrics.layout.left;
  const rightMargin = metrics.viewport.width - metrics.layout.right;

  t.assert(
    Math.abs(metrics.layout.width - expectedWidth) <= 1,
    `${label}: 网格宽度应为 ${expectedWidth}px，实际 ${metrics.layout.width}px`,
  );
  t.assert(
    Math.abs(leftMargin - rightMargin) <= 1,
    `${label}: 网格未居中 left=${leftMargin} right=${rightMargin}`,
  );

  const clock = metrics.items.find((item) => item.type === 'clock');
  t.assert(Boolean(clock), `${label}: 找不到时钟`);
  t.assert(
    Math.abs(clock.width - clock.height) <= 1,
    `${label}: 时钟元素非正方形 ${clock.width}x${clock.height}`,
  );
  t.assert(
    Math.abs(metrics.layout.top - expectedTop) <= 2,
    `${label}: G-08 网格顶部应为 metrics.top=${expectedTop}±2，实际 ${metrics.layout.top}`,
  );

  for (let a = 0; a < metrics.items.length; a += 1) {
    for (let b = a + 1; b < metrics.items.length; b += 1) {
      t.assert(
        !intersects(metrics.items[a], metrics.items[b]),
        `${label}: ${metrics.items[a].id || metrics.items[a].type} 与 ${
          metrics.items[b].id || metrics.items[b].type
        } 相交`,
      );
    }
  }

  return { leftMargin, rightMargin, width: metrics.layout.width };
}

async function waitForLayoutWidth(page, width) {
  await page.waitForFunction(
    (expected) => {
      const element = document.querySelector('.layout');
      return Boolean(element) && Math.abs(element.getBoundingClientRect().width - expected) <= 1;
    },
    width,
    { timeout: 10_000 },
  );
  await page.waitForTimeout(300);
}

export default async function grid(t) {
  await t.clearAll();
  await t.seedStorage({
    'shining-layout-storage': JSON.stringify({ state, version: 5 }),
  });
  await t.reload();

  await t.page.waitForSelector('[data-widget-type="clock"]', { state: 'visible' });
  await t.page.waitForSelector('[data-widget-type="weather"]', { state: 'visible' });

  await t.page.setViewportSize({ width: 2560, height: 1440 });
  const wideMetrics = computeGridMetrics(2560, 1440);
  await waitForLayoutWidth(t.page, wideMetrics.width);
  const wide = assertGeometry(t, '2560x1440', await measure(t.page), wideMetrics.width, wideMetrics.top);
  await t.shot('grid-2560x1440');

  await t.page.setViewportSize({ width: 1920, height: 1080 });
  const fullMetrics = computeGridMetrics(1920, 1080);
  await waitForLayoutWidth(t.page, 1816);
  const full = assertGeometry(t, '1920x1080', await measure(t.page), 1816, fullMetrics.top);
  await t.shot('grid-1920x1080');

  await t.page.setViewportSize({ width: 1280, height: 720 });
  const compactMetrics = computeGridMetrics(1280, 720);
  await waitForLayoutWidth(t.page, compactMetrics.width);
  const compact = assertGeometry(t, '1280x720', await measure(t.page), compactMetrics.width, compactMetrics.top);
  await t.shot('grid-1280x720');

  t.log(
    `grid OK 2560x1440 margins=${wide.leftMargin}/${wide.rightMargin} width=${wide.width}; ` +
      `1920x1080 margins=${full.leftMargin}/${full.rightMargin} width=${full.width}; ` +
      `1280x720 margins=${compact.leftMargin}/${compact.rightMargin} width=${compact.width}`,
  );
}
