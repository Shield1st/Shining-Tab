// 离线 E2E：工作区模板创建、内联/弹窗页面重排、固定组件跨页保持、视口边界与重载持久化。
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const LAYOUT_KEY = 'shining-layout-storage';
const FIXTURES_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../fixtures');
const ICON_FIXTURE = path.join(FIXTURES_DIR, 'test-wallpaper.png');
const VIEWPORT_MARGIN = 8;

const makeState = (pages, pageMeta, pageSwitcherPosition = 'bottom') => ({
  pages,
  ...(pageMeta ? { pageMeta } : {}),
  general: {
    searchEngine: 'google',
    activeCustomEngineId: null,
    customSearchEngines: [],
    openInNewTab: true,
  },
  wallpaper: {
    source: 'color',
    rotation: 'manual',
    paused: false,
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
  },
  appearance: {
    labelStyle: 'auto',
    showLabels: true,
    iconSize: 'md',
    pageSwitcherPosition,
  },
  widgets: {
    clock: { hour24: true, showSeconds: false, showLunar: true },
    weather: { locationMode: 'city', city: null },
    search: { suggest: false },
  },
});

async function readStoredState(page) {
  return page.evaluate(async (key) => {
    const result = await chrome.storage.local.get(key);
    const raw = result[key];
    if (!raw) return null;
    return typeof raw === 'string' ? JSON.parse(raw) : raw;
  }, LAYOUT_KEY);
}

async function waitForStoredState(page, predicate, timeout = 8_000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    const parsed = await readStoredState(page);
    if (parsed?.state && predicate(parsed.state)) return parsed;
    await page.waitForTimeout(80);
  }
  const last = await readStoredState(page);
  throw new Error(
    `等待持久化状态超时，最后读取 pageMeta=${JSON.stringify(last?.state?.pageMeta ?? null)}`,
  );
}

async function assertWithinViewport(t, locator, label) {
  const box = await locator.boundingBox();
  const viewport = t.page.viewportSize();
  t.assert(box !== null, `${label} 应可见`);
  t.assert(
    box.x >= VIEWPORT_MARGIN - 0.5 &&
      box.y >= VIEWPORT_MARGIN - 0.5 &&
      box.x + box.width <= viewport.width - VIEWPORT_MARGIN + 0.5 &&
      box.y + box.height <= viewport.height - VIEWPORT_MARGIN + 0.5,
    `${label} 越界: box=${JSON.stringify(box)}, viewport=${JSON.stringify(viewport)}`,
  );
  return box;
}

export default async function workspaceTemplatesAndReorder(t) {
  await t.page.setViewportSize({ width: 1280, height: 800 });

  await t.route('**/faviconV2*', () => ({
    path: ICON_FIXTURE,
    contentType: 'image/png',
  }));
  await t.route('**/favicon.ico', () => ({
    path: ICON_FIXTURE,
    contentType: 'image/png',
  }));

  const page0 = [
    { i: 'clock-1', x: 2, y: 0, w: 2, h: 2, type: 'clock', pinned: true, data: { variant: 'default' } },
    { i: 'search-1', x: 5, y: 0, w: 8, h: 1, type: 'search', pinned: true, data: { variant: 'default' } },
    {
      i: 'sc-home',
      x: 2,
      y: 2,
      w: 1,
      h: 1,
      type: 'shortcut',
      data: { title: 'HomeSite', url: 'https://home.test', iconMode: 'letter' },
    },
  ];

  // 1. Calm single-page default stays hidden outside edit mode
  await t.clearAll();
  await t.seedStorage({
    [LAYOUT_KEY]: JSON.stringify({ state: makeState([page0], [{ name: '' }], 'bottom'), version: 6 }),
  });
  await t.reload();
  await t.page.locator('[data-widget-id="sc-home"]').waitFor({ state: 'visible' });
  t.assert(
    (await t.page.getByTestId('workspace-switcher').count()) === 0,
    '单页未命名且非编辑模式时应隐藏工作区切换栏',
  );

  // 2. Enter edit mode, open WorkspaceTemplatePopover in bottom position, verify viewport bounds
  await t.page.locator('button[title="编辑布局"]').click();
  const addPageBtn = t.page.getByTestId('add-workspace-page');
  await addPageBtn.waitFor({ state: 'visible' });
  await addPageBtn.click();

  const templatePopover = t.page.getByTestId('workspace-template-popover');
  await templatePopover.waitFor({ state: 'visible' });
  await assertWithinViewport(t, templatePopover, '底部切换栏模板弹窗');
  await t.shot('01-template-popover-bottom');

  // Escape closes popover without exiting edit mode
  await t.page.keyboard.press('Escape');
  await templatePopover.waitFor({ state: 'hidden' });
  t.assert(await t.page.locator('button[title="完成"]').isVisible(), '按 Escape 关闭模板弹窗后应保持编辑模式');

  // Create 「AI 灵感」 from starter template
  await addPageBtn.click();
  await templatePopover.waitFor({ state: 'visible' });
  await t.page.getByTestId('workspace-template-ai').click();
  await templatePopover.waitFor({ state: 'hidden' });

  await t.page.getByTestId('workspace-tab-1').waitFor({ state: 'visible' });
  t.assert(
    (await t.page.getByTestId('workspace-tab-1').textContent())?.includes('AI 灵感'),
    '新页面标签应显示 AI 灵感',
  );
  // Pinned clock remains visible and template widgets/shortcuts render
  await t.page.locator('[data-widget-id="clock-1"]').waitFor({ state: 'visible' });
  await t.page.locator('[data-widget-type="note"]').first().waitFor({ state: 'visible' });
  await t.shot('02-ai-template-created');

  // Create 「研发工作台」 and 「空白页」
  await addPageBtn.click();
  await t.page.getByTestId('workspace-template-dev').click();
  await templatePopover.waitFor({ state: 'hidden' });
  t.assert(
    (await t.page.getByTestId('workspace-tab-2').textContent())?.includes('研发工作台'),
    '第 3 页标签应显示 研发工作台',
  );

  await addPageBtn.click();
  await t.page.getByTestId('workspace-template-blank').click();
  await templatePopover.waitFor({ state: 'hidden' });
  t.assert(
    (await t.page.getByTestId('workspace-tab-3').textContent())?.includes('第 4 页'),
    '空白页应保持默认未命名标签 第 4 页',
  );

  // 3. Inline reorder in PageIndicator edit bar: move 「AI 灵感」(index 1) left to index 0
  await t.page.getByTestId('workspace-tab-1').click();
  const moveLeftBtn = t.page.getByTestId('move-page-left');
  const moveRightBtn = t.page.getByTestId('move-page-right');
  await moveLeftBtn.waitFor({ state: 'visible' });
  await moveLeftBtn.click();

  t.assert(
    (await t.page.getByTestId('workspace-tab-0').textContent())?.includes('AI 灵感'),
    '左移后 AI 灵感 应位于第 1 页 (index 0)',
  );
  t.assert(await moveLeftBtn.isDisabled(), '位于第 1 页时左移按钮应禁用');
  t.assert(await moveRightBtn.isEnabled(), '位于第 1 页时右移按钮应可用');
  await t.page.locator('[data-widget-id="clock-1"]').waitFor({ state: 'visible' });

  // 4. Reorder from WorkspaceMetaPopover 「页面顺序」 row: open on 「研发工作台」(index 2) and move left to index 1
  await t.page.getByTestId('workspace-tab-2').click();
  await t.page.getByTestId('edit-workspace-meta').click();
  const metaPopover = t.page.getByTestId('workspace-meta-popover');
  await metaPopover.waitFor({ state: 'visible' });
  await t.shot('03-meta-popover-reorder-row');

  await t.page.getByTestId('workspace-meta-move-left').click();
  t.assert(await metaPopover.isVisible(), '在弹窗内重排页面后弹窗应保持打开并跟随移动后的索引');
  t.assert(
    (await t.page.getByTestId('workspace-tab-1').textContent())?.includes('研发工作台'),
    '左移后 研发工作台 应位于第 2 页 (index 1)',
  );
  await metaPopover.getByRole('button', { name: '完成' }).click();
  await metaPopover.waitFor({ state: 'hidden' });

  // Exit edit mode and wait for persistence
  await t.page.locator('button[title="完成"]').click();

  await waitForStoredState(
    t.page,
    (state) =>
      Array.isArray(state.pages) &&
      state.pages.length === 4 &&
      state.pageMeta?.[0]?.name === 'AI 灵感' &&
      state.pageMeta?.[1]?.name === '研发工作台' &&
      state.pages[0].some((item) => item.i === 'clock-1' && item.pinned === true),
  );

  // 5. Reload and verify persisted order, pinned clock visibility across pages, and Alt+1..3 shortcuts
  await t.reload();
  await t.page.getByTestId('workspace-switcher').waitFor({ state: 'visible' });
  t.assert(
    (await t.page.getByTestId('workspace-tab-0').textContent())?.includes('AI 灵感'),
    '重载后第 1 页应保持 AI 灵感',
  );
  t.assert(
    (await t.page.getByTestId('workspace-tab-1').textContent())?.includes('研发工作台'),
    '重载后第 2 页应保持 研发工作台',
  );
  await t.page.locator('[data-widget-id="clock-1"]').waitFor({ state: 'visible' });

  await t.page.keyboard.press('Alt+3');
  await t.page.locator('[data-widget-id="sc-home"]').waitFor({ state: 'visible' });
  await t.page.locator('[data-widget-id="clock-1"]').waitFor({ state: 'visible' });

  // 6. Verify WorkspaceTemplatePopover viewport bounds in `top` switcher position
  await t.page.locator('[data-testid="settings-trigger"]').click();
  const settingsDrawer = t.page.getByTestId('settings-drawer');
  await settingsDrawer.waitFor({ state: 'visible' });
  await settingsDrawer.getByRole('tab', { name: '外观' }).click();
  await t.page.getByTestId('page-switcher-position-top').click();
  await t.page.keyboard.press('Escape');
  await settingsDrawer.waitFor({ state: 'hidden' });

  await t.page.locator('button[title="编辑布局"]').click();
  await addPageBtn.click();
  await templatePopover.waitFor({ state: 'visible' });
  await assertWithinViewport(t, templatePopover, '顶部切换栏模板弹窗');
  await t.shot('04-template-popover-top');

  // Create 「专注学习」 to reach MAX_PAGES (5)
  await t.page.getByTestId('workspace-template-study').click();
  await templatePopover.waitFor({ state: 'hidden' });
  t.assert(await addPageBtn.isDisabled(), '达到 5 页上限时添加按钮应禁用');
  t.assert(
    (await t.page.getByTestId('workspace-tab-4').textContent())?.includes('专注学习'),
    '第 5 页标签应显示 专注学习',
  );

  t.assert(t.pageErrors.length === 0, `页面出现 pageerror: ${t.pageErrors[0]}`);
}
