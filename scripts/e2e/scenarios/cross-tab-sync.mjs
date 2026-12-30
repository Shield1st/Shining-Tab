// 离线 E2E：多标签页实时同步 shining-layout-storage 且各自保持独立的本地 currentPage。
const LAYOUT_KEY = 'shining-layout-storage';

const makeState = (pages) => ({
  pages,
  general: {
    searchEngine: 'google',
    customSearchTemplate: 'https://www.google.com/search?q=%s',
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
    themePreset: 'aurora',
    glassBlur: 24,
    widgetRadius: 'pill',
    accentColor: 'indigo',
  },
  widgets: {
    clock: { hour24: true, showSeconds: false, showLunar: true },
    weather: { locationMode: 'city', city: null },
    search: { suggest: false },
    showFocusGlance: true,
  },
  productivity: {
    dailyFocus: '',
    dailyFocusCompleted: false,
    todos: [],
    notes: '',
    pomodoro: {
      phase: 'focus',
      status: 'idle',
      remainingMs: 25 * 60_000,
      endAt: null,
      focusLabel: '',
      completedToday: 0,
      completedDate: '',
      cycleCount: 0,
    },
  },
});

export default async function crossTabSync(t) {
  await t.page.setViewportSize({ width: 1280, height: 800 });

  const page0 = [
    { i: 'clock-main', x: 2, y: 0, w: 2, h: 2, type: 'clock', pinned: true, data: { variant: 'default' } },
    {
      i: 'sc-p1',
      x: 2,
      y: 2,
      w: 1,
      h: 1,
      type: 'shortcut',
      data: { title: 'TabOneSite', url: 'https://p1.test', iconMode: 'letter' },
    },
  ];
  const page1 = [
    {
      i: 'sc-p2',
      x: 2,
      y: 2,
      w: 1,
      h: 1,
      type: 'shortcut',
      data: { title: 'PageTwoSite', url: 'https://p2.test', iconMode: 'letter' },
    },
  ];
  const page2 = [
    {
      i: 'sc-p3',
      x: 2,
      y: 2,
      w: 1,
      h: 1,
      type: 'shortcut',
      data: { title: 'PageThreeSite', url: 'https://p3.test', iconMode: 'letter' },
    },
  ];

  await t.clearAll();
  await t.seedStorage({
    [LAYOUT_KEY]: JSON.stringify({
      state: makeState([page0, page1, page2]),
      version: 5,
    }),
  });
  await t.reload();
  await t.page.locator('[data-widget-id="sc-p1"]').waitFor({ state: 'visible' });

  // Open Tab B on the same extension New Tab page.
  const tabB = await t.ctx.newPage();
  await tabB.setViewportSize({ width: 1280, height: 800 });
  await tabB.goto(t.page.url(), { waitUntil: 'domcontentloaded' });
  await tabB.locator('[data-widget-id="sc-p1"]').waitFor({ state: 'visible' });

  try {
    // 1. Navigating to page 2 in Tab B must NOT write to storage and must NOT change Tab A's page.
    await tabB.evaluate((key) => {
      window.__layoutWrites = 0;
      const originalSet = chrome.storage.local.set.bind(chrome.storage.local);
      chrome.storage.local.set = (items) => {
        if (items && Object.prototype.hasOwnProperty.call(items, key)) {
          window.__layoutWrites += 1;
        }
        return originalSet(items);
      };
    }, LAYOUT_KEY);

    const tabBIndicator = tabB.locator('.fixed.bottom-8');
    const tabBDots = tabBIndicator.locator('[data-workspace-tab]');
    await tabBDots.nth(1).click();
    await tabB.locator('[data-widget-id="sc-p2"]').waitFor({ state: 'visible' });
    await tabB.waitForTimeout(400);

    const tabBWritesAfterPageSwitch = await tabB.evaluate(() => window.__layoutWrites);
    t.assert(
      tabBWritesAfterPageSwitch === 0,
      `Tab B 切换页码不应写入 shining-layout-storage，实际写入次数: ${tabBWritesAfterPageSwitch}`,
    );
    t.assert(
      await t.page.locator('[data-widget-id="sc-p1"]').isVisible(),
      'Tab B 切换页码不应影响 Tab A 当前停留在第 1 页',
    );

    // 2. Adding a shortcut in Tab A automatically appears in Tab B without reload or write-back.
    await t.page.locator('button[title="Edit Layout"]').click();
    await t.page.locator('header button', { hasText: '添加' }).click();
    await t.page.getByTestId('add-widget-menu').getByRole('button', { name: '网页快捷方式' }).click();
    const modal = t.page.getByRole('dialog');
    await modal.waitFor({ state: 'visible' });
    const inputs = modal.locator('input[type="text"]');
    await inputs.nth(1).fill('SyncedSite');
    await inputs.nth(0).fill('synced.test');
    await modal.getByRole('button', { name: '确认添加' }).click();
    await modal.waitFor({ state: 'hidden' });

    await t.page.getByText('SyncedSite').waitFor({ state: 'visible' });
    // Tab B switches back to page 1 (index 0) and should already display SyncedSite synced from Tab A.
    await tabBDots.nth(0).click();
    await tabB.getByText('SyncedSite').waitFor({ state: 'visible', timeout: 8_000 });
    await tabB.waitForTimeout(400);

    const tabBWritesAfterSync = await tabB.evaluate(() => window.__layoutWrites);
    t.assert(
      tabBWritesAfterSync === 0,
      `Tab B 接收同步并切换页码后不应回写 storage，实际写入次数: ${tabBWritesAfterSync}`,
    );

    await t.shot('01-tab-a-after-add');
    await tabB.screenshot({ path: `${t.outDir}/02-tab-b-synced.png` });

    // 3. Tab B moves to page 3 (index 2); Tab A deletes page 3 -> Tab B clamps to page 2 (index 1).
    await tabBDots.nth(2).click();
    await tabB.locator('[data-widget-id="sc-p3"]').waitFor({ state: 'visible' });

    const tabAIndicator = t.page.locator('.fixed.bottom-8');
    const tabADots = tabAIndicator.locator('[data-workspace-tab]');
    await tabADots.nth(2).click();
    await tabAIndicator.locator('button[title="删除当前页"]').click();
    const deleteDialog = t.page.getByRole('dialog', { name: '删除页面' });
    await deleteDialog.waitFor({ state: 'visible' });
    await deleteDialog.getByRole('button', { name: '删除' }).click();
    await deleteDialog.waitFor({ state: 'hidden' });

    await tabB.locator('[data-widget-id="sc-p2"]').waitFor({ state: 'visible', timeout: 8_000 });
    t.assert(
      (await tabB.locator('[data-widget-id="sc-p3"]').count()) === 0,
      '删除第 3 页后 Tab B 应自动夹紧到第 2 页且不再渲染已删页内容',
    );
    await tabB.screenshot({ path: `${t.outDir}/03-tab-b-clamped-after-delete.png` });

    // Exit edit mode in Tab A before testing appearance, Zen mode, and productivity sync.
    await t.page.locator('button[title="Done"]').click();

    // 4. Live appearance theme token & dark class sync from Tab A to Tab B.
    const tabBInitialDark = await tabB.evaluate(() => document.documentElement.classList.contains('dark'));
    t.assert(!tabBInitialDark, '初始 mist 浅色纯色壁纸下 Tab B 不应包含 dark 类');

    await t.page.locator('button[title="Settings"]').click();
    await t.page.getByTestId('settings-drawer').waitFor({ state: 'visible' });
    await t.page.getByTestId('settings-tab-appearance').click();
    await t.page.getByTestId('theme-preset-jade').click();
    await t.page.getByTestId('label-style-light').click();

    await tabB.waitForFunction(
      () => {
        const root = document.documentElement;
        return (
          root.classList.contains('dark') &&
          root.style.getPropertyValue('--accent').trim() === '#10b981' &&
          root.style.getPropertyValue('--glass-blur').trim() === '28px' &&
          root.style.getPropertyValue('--widget-radius').trim() === '24px'
        );
      },
      undefined,
      { timeout: 8_000 },
    );
    await t.page.locator('button[aria-label="关闭设置"]').click();
    await t.page.getByTestId('settings-drawer').waitFor({ state: 'hidden' });
    await tabB.waitForTimeout(300);

    const tabBWritesAfterAppearance = await tabB.evaluate(() => window.__layoutWrites);
    t.assert(
      tabBWritesAfterAppearance === 0,
      `Tab B 接收外观主题同步后不应回写 storage，实际写入次数: ${tabBWritesAfterAppearance}`,
    );

    // 5. Live isZenMode sync from Tab A to Tab B (enter and exit).
    await t.page.getByTestId('zen-mode-trigger').click();
    await tabB.getByTestId('zen-hero-clock').waitFor({ state: 'visible', timeout: 8_000 });
    t.assert(
      (await tabB.getByTestId('workspace-grid-layer').getAttribute('aria-hidden')) === 'true',
      'Tab A 进入专注模式后 Tab B 网格层应实时同步为 aria-hidden="true"',
    );
    await tabB.screenshot({ path: `${t.outDir}/04-tab-b-zen-synced.png`, animations: 'disabled' });

    await t.page.getByTestId('zen-mode-trigger').click();
    await tabB.getByTestId('zen-hero-clock').waitFor({ state: 'hidden', timeout: 8_000 });
    t.assert(
      (await tabB.getByTestId('workspace-grid-layer').getAttribute('aria-hidden')) === 'false',
      'Tab A 退出专注模式后 Tab B 网格层应实时恢复为 aria-hidden="false"',
    );
    await tabB.waitForTimeout(300);

    const tabBWritesAfterZen = await tabB.evaluate(() => window.__layoutWrites);
    t.assert(
      tabBWritesAfterZen === 0,
      `Tab B 接收专注模式同步后不应回写 storage，实际写入次数: ${tabBWritesAfterZen}`,
    );

    // 6. Live productivity state sync (daily focus + todo) from Tab A to Tab B.
    await t.page.getByTestId('productivity-trigger').click();
    await t.page.getByTestId('daily-focus-input').waitFor({ state: 'visible' });
    await t.page.getByTestId('daily-focus-input').fill('跨标签同步今日专注');
    await t.page.getByTestId('todo-input').fill('验证多标签待办同步');
    await t.page.getByTestId('todo-add-btn').click();

    await tabB.getByTestId('focus-glance-bar').waitFor({ state: 'visible', timeout: 8_000 });
    await tabB.waitForFunction(
      () => {
        const focusText = document.querySelector('[data-testid="focus-glance-text"]')?.textContent?.trim();
        const todoChip = document.querySelector('[data-testid="focus-glance-todo-chip"]')?.textContent?.trim();
        return focusText === '跨标签同步今日专注' && todoChip === '待办 1';
      },
      undefined,
      { timeout: 8_000 },
    );
    await tabB.waitForTimeout(400);

    const tabBWritesAfterProductivity = await tabB.evaluate(() => window.__layoutWrites);
    t.assert(
      tabBWritesAfterProductivity === 0,
      `Tab B 接收效率数据同步后不应回写 storage，实际写入次数: ${tabBWritesAfterProductivity}`,
    );
    await tabB.screenshot({ path: `${t.outDir}/05-tab-b-productivity-synced.png` });

    t.assert(t.pageErrors.length === 0, `页面出现 pageerror: ${t.pageErrors[0]}`);
  } finally {
    await tabB.close().catch(() => {});
  }
}
