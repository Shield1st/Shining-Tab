// QA 布局矩阵：1280/2560/3840、整页新增、编辑模式搜索不可交互、无重叠与居中。
const FIXTURES = 'scripts/e2e/fixtures/';
const LAYOUT_KEY = 'shining-layout-storage';
const titles = ['GitHub', 'Bilibili', '知乎', 'Gmail', 'Figma', 'YouTube', 'Notion', 'Linear'];

const shortcuts = titles.map((title, index) => ({
  i: `sc-${index + 1}`,
  x: index,
  y: 3,
  w: 1,
  h: 1,
  type: 'shortcut',
  pinned: false,
  data: { title, url: `https://example.com/${index + 1}` },
}));

const state = (pages, iconSize = 'md') => ({
  pages,
  currentPage: 0,
  general: { searchEngine: 'google', customSearchTemplate: 'https://www.google.com/search?q=%s', openInNewTab: true },
  wallpaper: {
    source: 'color', rotation: 'manual', bingMarket: 'zh-CN', unsplashKey: '', unsplashTopic: 'wallpapers',
    unsplashCustom: '', unsplashOrder: 'popular', wallhavenTopic: 'landscape', wallhavenCustom: '',
    wallhavenRange: '1M', colorId: 'midnight', customColor: '', dim: 15, blur: 0,
  },
  appearance: { labelStyle: 'auto', showLabels: true, iconSize },
  widgets: {
    clock: { hour24: true, showSeconds: false, showLunar: true },
    weather: {
      locationMode: 'city',
      city: { name: '杭州', latitude: 30.29365, longitude: 120.16142, admin: '浙江省', country: '中国' },
    },
    search: { suggest: true },
  },
});

const normalPage = [
  { i: 'clock', x: 2, y: 0, w: 2, h: 2, type: 'clock', pinned: true, data: { variant: 'analog' } },
  { i: 'search', x: 5, y: 0, w: 8, h: 1, type: 'search', pinned: true, data: { variant: 'default' } },
  { i: 'weather', x: 12, y: 0, w: 4, h: 2, type: 'weather', pinned: true, data: { variant: 'forecast' } },
  ...shortcuts,
];

const measure = (page) =>
  page.evaluate(() => {
    const layout = document.querySelector('.layout');
    if (!layout) return null;
    const layoutRect = layout.getBoundingClientRect();
    const items = [...document.querySelectorAll('.react-grid-item')].map((el) => {
      const rect = el.getBoundingClientRect();
      return {
        id: el.dataset.widgetId ?? el.getAttribute('data-widget-id') ?? '',
        type: el.dataset.widgetType ?? el.getAttribute('data-widget-type') ?? '',
        x: rect.x,
        y: rect.y,
        width: rect.width,
        height: rect.height,
        right: rect.right,
        bottom: rect.bottom,
      };
    });
    return {
      viewport: { width: window.innerWidth, height: window.innerHeight },
      layout: { x: layoutRect.x, y: layoutRect.y, width: layoutRect.width, height: layoutRect.height },
      items,
      scrollWidth: document.documentElement.scrollWidth,
      scrollHeight: document.documentElement.scrollHeight,
      clockSquare: (() => {
        const clock = [...document.querySelectorAll('[data-widget-type="clock"]')][0];
        if (!clock) return null;
        const rect = clock.getBoundingClientRect();
        return { width: rect.width, height: rect.height };
      })(),
    };
  });

const overlaps = (a, b) => a.x < b.right - 0.5 && b.x < a.right - 0.5 && a.y < b.bottom - 0.5 && b.y < a.bottom - 0.5;

function assertMatrix(t, label, metrics, expectedWidth, expectedTop) {
  t.assert(Boolean(metrics), `${label}: 没有 .layout`);
  const left = metrics.layout.x;
  const right = metrics.viewport.width - (metrics.layout.x + metrics.layout.width);
  t.assert(Math.abs(metrics.layout.width - expectedWidth) <= 1.5, `${label}: 网格宽应 ${expectedWidth}，实际 ${metrics.layout.width}`);
  t.assert(Math.abs(left - right) <= 1.5, `${label}: 网格未居中 left=${left} right=${right}`);
  t.assert(
    Math.abs(metrics.layout.y - expectedTop) <= 2,
    `${label}: 网格顶部应 ${expectedTop}，实际 ${metrics.layout.y}`,
  );
  t.assert(metrics.scrollWidth <= metrics.viewport.width + 1, `${label}: 出现横向滚动 ${metrics.scrollWidth} > ${metrics.viewport.width}`);
  t.assert(metrics.clockSquare && Math.abs(metrics.clockSquare.width - metrics.clockSquare.height) <= 1, `${label}: 时钟非正方形`);
  t.assert(metrics.items.length === 11, `${label}: 应有 11 个组件，实际 ${metrics.items.length}`);
  for (let a = 0; a < metrics.items.length; a += 1) {
    for (let b = a + 1; b < metrics.items.length; b += 1) {
      t.assert(!overlaps(metrics.items[a], metrics.items[b]), `${label}: ${metrics.items[a].id} 与 ${metrics.items[b].id} 重叠`);
    }
  }
  for (const item of metrics.items) {
    t.assert(
      item.x >= metrics.layout.x - 1 &&
        item.right <= metrics.layout.x + metrics.layout.width + 1 &&
        item.y >= metrics.layout.y - 1 &&
        item.bottom <= metrics.viewport.height + 1,
      `${label}: ${item.id || item.type} 越界 ${JSON.stringify(item)}`,
    );
  }
}

export default async function qaLayoutMatrix(t) {
  await t.route('**/v1/forecast*', () => ({
    path: `${FIXTURES}weather-sunny.json`,
    contentType: 'application/json',
  }));

  const seed = async (pages, iconSize = 'md') => {
    await t.clearAll();
    await t.seedStorage({ [LAYOUT_KEY]: JSON.stringify({ state: state(pages, iconSize), version: 5 }) });
    await t.reload();
    await t.page.waitForSelector('.layout', { state: 'visible' });
    await t.page.waitForTimeout(500);
  };

  // 2560×1440 md: S=123 gap=32 W=2448 top=max(88, (1440-1208)*0.4=93)=93
  await t.page.setViewportSize({ width: 2560, height: 1440 });
  await seed([normalPage]);
  assertMatrix(t, '2560x1440 md', await measure(t.page), 2448, 93);
  await t.shot('50-matrix-2560');

  // 1280×720 md: S=56 gap=15 W=1121 top=max(88, (720-553)*0.4=67)=88
  await t.page.setViewportSize({ width: 1280, height: 720 });
  await t.page.waitForTimeout(500);
  const compact = await measure(t.page);
  t.log('1280 METRICS', JSON.stringify({ layout: compact.layout, scrollWidth: compact.scrollWidth }));
  assertMatrix(t, '1280x720 md', compact, 1121, 88);
  // 设置抽屉在 1280 下也应完整可见
  await t.page.locator('[data-testid="settings-trigger"]').click();
  await t.page.getByTestId('settings-drawer').waitFor({ state: 'visible' });
  const drawer = await t.page.getByTestId('settings-drawer').boundingBox();
  t.log('1280 DRAWER', JSON.stringify(drawer));
  t.assert(drawer.width === 440 && drawer.x >= 840, `1280 下设置抽屉异常: ${JSON.stringify(drawer)}`);
  await t.shot('51-matrix-1280-settings');
  await t.page.keyboard.press('Escape');

  // 3840×2160 md: S=160 gap=40 W=3160 top=max(88, (2160-1560)*0.4=240)=240
  await t.page.setViewportSize({ width: 3840, height: 2160 });
  await t.page.waitForTimeout(600);
  assertMatrix(t, '3840x2160 md', await measure(t.page), 3160, 240);
  await t.shot('52-matrix-3840');

  // 2560 lg: 图标大小只缩放图标，网格仍是 S=123 gap=32 W=2448 top=93
  await t.page.setViewportSize({ width: 2560, height: 1440 });
  await seed([normalPage], 'lg');
  assertMatrix(t, '2560x1440 lg', await measure(t.page), 2448, 93);
  await t.shot('53-matrix-2560-lg');

  // 编辑模式：搜索框不可交互
  await t.page.locator('button[title="编辑布局"]').click();
  await t.page.waitForTimeout(300);
  const searchInput = t.page.locator('[data-search-input]');
  const inputBox = await searchInput.boundingBox();
  if (inputBox) {
    await t.page.mouse.click(inputBox.x + inputBox.width / 2, inputBox.y + inputBox.height / 2);
    const focusedInEdit = await searchInput.evaluate((el) => el === document.activeElement);
    t.log('EDIT SEARCH FOCUSED', focusedInEdit);
    t.assert(!focusedInEdit, '编辑模式下搜索框不应可获得焦点');
  }
  await t.shot('54-edit-search');

  // 整页（16×8）新增组件/快捷方式
  const fullPage = [];
  for (let y = 0; y < 8; y += 1) {
    for (let x = 0; x < 16; x += 1) {
      fullPage.push({ i: `full-${x}-${y}`, x, y, w: 1, h: 1, type: 'shortcut', pinned: false, data: { title: `S${x}-${y}`, url: `https://s${x}-${y}.example` } });
    }
  }
  await seed([fullPage]);
  t.assert((await t.page.locator('[data-widget-type="shortcut"]').count()) === 128, '整页应有 128 个快捷方式');
  await t.shot('55-full-page');
  await t.page.locator('button[title="编辑布局"]').click();
  await t.page.waitForTimeout(300);
  await t.page.mouse.click(20, 1200, { button: 'right' });
  await t.page.getByTestId('context-menu').getByText('添加组件', { exact: true }).click();
  await t.page.waitForTimeout(200);
  await t.page.getByTestId('context-menu').getByText('时钟', { exact: true }).click();
  await t.page.getByText('当前页已满，请新建页面', { exact: true }).waitFor({ timeout: 10_000 });
  const afterAddComponent = await t.evalExt(async (key) => JSON.parse((await chrome.storage.local.get(key))[key]).state.pages[0].length, LAYOUT_KEY);
  t.log('FULL ADD COMPONENT', afterAddComponent);
  t.assert(afterAddComponent === 128, '整页添加组件失败时布局不应变化');
  await t.shot('56-full-add-component');

  await t.page.waitForTimeout(2500);
  await t.page.mouse.click(20, 1200, { button: 'right' });
  await t.page.getByTestId('context-menu').getByText('添加网页快捷方式', { exact: true }).click();
  const dialog = t.page.getByRole('dialog');
  const inputs = dialog.locator('input[type="text"]');
  await inputs.nth(0).fill('overflow.example');
  await inputs.nth(1).fill('Overflow');
  await dialog.getByText('确认添加', { exact: true }).click();
  await t.page.getByText('当前页已满，请新建页面', { exact: true }).waitFor({ timeout: 10_000 });
  const afterAddShortcut = await t.evalExt(async (key) => JSON.parse((await chrome.storage.local.get(key))[key]).state.pages[0].length, LAYOUT_KEY);
  t.log('FULL ADD SHORTCUT', afterAddShortcut);
  t.assert(afterAddShortcut === 128, '整页添加快捷方式失败时布局不应变化');
  await t.shot('57-full-add-shortcut');
  // 对话框在失败后保持打开；先关闭
  await t.page.getByRole('dialog').locator('button').first().click();
  await t.page.getByRole('dialog').waitFor({ state: 'hidden' });
  await t.page.waitForTimeout(300);

  // 新页面后可以添加
  await t.page.locator('button[title="添加新页面"]').click();
  await t.page.getByTestId('workspace-template-blank').click();
  await t.page.waitForTimeout(400);
  await t.page.mouse.click(20, 1200, { button: 'right' });
  await t.page.getByTestId('context-menu').getByText('添加组件', { exact: true }).click();
  await t.page.getByTestId('context-menu').getByText('时钟', { exact: true }).click();
  await t.page.waitForTimeout(600);
  const total = await t.evalExt(async (key) => JSON.parse((await chrome.storage.local.get(key))[key]).state.pages.map((page) => page.length), LAYOUT_KEY);
  t.log('NEW PAGE ADD', JSON.stringify(total));
  t.assert(total.length === 2 && total[1] === 1, `新页面添加组件失败: ${JSON.stringify(total)}`);
  await t.shot('58-new-page-clock');
}
