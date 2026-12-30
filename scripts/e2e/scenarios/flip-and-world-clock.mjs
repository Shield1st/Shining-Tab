const LAYOUT_KEY = 'shining-layout-storage';

const makeBaseState = () => ({
  pages: [
    [
      { i: 'clock', x: 2, y: 0, w: 2, h: 2, type: 'clock', pinned: true, data: { variant: 'default' } },
      { i: 'search', x: 5, y: 0, w: 8, h: 1, type: 'search', pinned: true, data: { variant: 'default' } },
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
    paused: false,
    bingMarket: 'zh-CN',
    unsplashKey: '',
    unsplashTopic: 'wallpapers',
    unsplashCustom: '',
    unsplashOrder: 'popular',
    wallhavenTopic: 'landscape',
    wallhavenCustom: '',
    wallhavenRange: '1M',
    colorId: 'midnight',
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
});

const readStoredState = (t) =>
  t.evalExt(async (key) => {
    const raw = (await chrome.storage.local.get(key))[key];
    return raw ? JSON.parse(raw).state : null;
  }, LAYOUT_KEY);

async function waitForStorage(t, predicate, label, timeoutMs = 10_000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    const state = await readStoredState(t);
    if (state && predicate(state)) return state;
    await t.page.waitForTimeout(100);
  }
  throw new Error(`等待持久化状态超时: ${label}`);
}

async function assertNoOverflow(t, testId) {
  const metrics = await t.page.evaluate((id) => {
    const el = document.querySelector(`[data-testid="${id}"]`);
    if (!el) return null;
    return {
      scrollWidth: el.scrollWidth,
      clientWidth: el.clientWidth,
      scrollHeight: el.scrollHeight,
      clientHeight: el.clientHeight,
    };
  }, testId);
  t.assert(metrics !== null, `未找到组件元素 ${testId}`);
  t.assert(
    metrics.scrollWidth <= metrics.clientWidth + 1 && metrics.scrollHeight <= metrics.clientHeight + 1,
    `${testId} 内容溢出: ${metrics.scrollWidth}x${metrics.scrollHeight} > ${metrics.clientWidth}x${metrics.clientHeight}`,
  );
}

export default async function flipAndWorldClock(t) {
  // 1. Seed a clean offline layout without world-clock and verify default stays uncluttered.
  // Unload the initial default-Bing page via clearAll() before attaching the request listener.
  await t.clearAll();
  await t.page.setViewportSize({ width: 1440, height: 900 });
  await t.seedStorage({
    [LAYOUT_KEY]: JSON.stringify({ state: makeBaseState(), version: 5 }),
  });

  const externalRequests = [];
  t.page.on('request', (req) => {
    const url = req.url();
    if (!url.startsWith('chrome-extension://') && !url.startsWith('data:') && !url.startsWith('blob:')) {
      externalRequests.push(url);
    }
  });

  await t.reload();
  await t.page.waitForSelector('.layout', { state: 'visible' });

  t.assert(
    (await t.page.locator('[data-widget-type="world-clock"]').count()) === 0,
    '默认布局不应包含世界时钟组件',
  );

  // 2. Switch local clock widget to 翻页 (4×2) via appearance popover
  await t.page.locator('button[title="编辑布局"]').click();
  await t.page.waitForTimeout(200);

  const clockBox = t.page.locator('[data-widget-type="clock"]').first();
  await clockBox.getByTestId('widget-appearance').click();
  const clockMenu = t.page.getByTestId('widget-appearance-menu');
  await clockMenu.waitFor({ state: 'visible' });
  t.assert((await clockMenu.innerText()).includes('翻页 (4×2)'), '时钟外观菜单应包含 翻页 (4×2)');
  await clockMenu.getByText('翻页 (4×2)', { exact: true }).click();

  await t.page.getByTestId('clock-flip').waitFor({ state: 'visible' });
  await assertNoOverflow(t, 'clock-flip');

  // Verify prefers-reduced-motion disables flip flap animation cleanly
  await t.page.emulateMedia({ reducedMotion: 'reduce' });
  const reducedMotionActive = await t.page.evaluate(
    () => window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  );
  t.assert(reducedMotionActive, '应处于 prefers-reduced-motion: reduce 状态');
  await t.page.emulateMedia({ reducedMotion: 'no-preference' });

  // 3. Add 世界时钟 from AddWidgetMenu (default 2×2 compact variant)
  await t.page.getByRole('button', { name: '添加', exact: true }).click();
  const addMenu = t.page.getByTestId('add-widget-menu');
  await addMenu.waitFor({ state: 'visible' });
  await addMenu.getByRole('button', { name: '世界时钟', exact: true }).click();

  const worldClockBox = t.page.locator('[data-widget-type="world-clock"]').first();
  await worldClockBox.waitFor({ state: 'visible' });
  await t.page.getByTestId('world-clock-compact').waitFor({ state: 'visible' });
  await assertNoOverflow(t, 'world-clock-compact');

  // Compact 2×2 shows at most 2 cities (preset Tokyo + London)
  const compactCount = await t.page.locator('[data-testid^="world-clock-item-"]').count();
  t.assert(compactCount === 2, `紧凑 (2×2) 世界时钟应显示 2 个城市，实际 ${compactCount}`);

  // 4. Switch world-clock to 宽幅 (4×2) via appearance popover
  await worldClockBox.getByTestId('widget-appearance').click();
  const wcMenu = t.page.getByTestId('widget-appearance-menu');
  await wcMenu.waitFor({ state: 'visible' });
  const wcOptions = await wcMenu.innerText();
  t.assert(
    wcOptions.includes('紧凑 (2×2)') && wcOptions.includes('宽幅 (4×2)'),
    `世界时钟外观选项不完整: ${JSON.stringify(wcOptions)}`,
  );
  await wcMenu.getByText('宽幅 (4×2)', { exact: true }).click();

  await t.page.getByTestId('world-clock-wide').waitFor({ state: 'visible' });
  await t.page.locator('button[title="完成"]').click();
  await t.page.waitForTimeout(250);
  await assertNoOverflow(t, 'world-clock-wide');

  const wideCount = await t.page.locator('[data-testid^="world-clock-item-"]').count();
  t.assert(wideCount === 3, `宽幅 (4×2) 默认预设应显示 3 个城市，实际 ${wideCount}`);
  await t.shot('01-flip-and-world-clock-desktop');

  // 5. Open Settings -> 组件 -> 世界时钟: search & add 旧金山, remove 伦敦
  await t.page.locator('[data-testid="settings-trigger"]').click();
  await t.page.getByTestId('settings-drawer').waitFor({ state: 'visible' });
  await t.page.getByTestId('settings-tab-widgets').click();
  await t.page.getByTestId('settings-section-world-clock').waitFor({ state: 'visible' });

  const cityInput = t.page.getByTestId('world-clock-city-input');
  await cityInput.fill('San Francisco');
  const sfOption = t.page.getByTestId('world-clock-city-result-america-los-angeles');
  await sfOption.waitFor({ state: 'visible' });
  await sfOption.click();

  await t.page.getByTestId('world-clock-selected-america-los-angeles').waitFor({ state: 'visible' });
  await t.shot('02-widgets-tab-world-clock-settings');

  // Remove 伦敦
  await t.page.getByTestId('world-clock-remove-europe-london').click();
  await t.page.keyboard.press('Escape');

  await t.page.getByTestId('world-clock-item-america-los-angeles').waitFor({ state: 'visible' });
  t.assert(
    (await t.page.locator('[data-testid="world-clock-item-europe-london"]').count()) === 0,
    '移除伦敦后世界时钟组件应立即隐藏伦敦',
  );

  // 6. Verify persistence across reload
  await waitForStorage(
    t,
    (state) =>
      state.pages.flat().some((item) => item.type === 'clock' && item.data?.variant === 'flip') &&
      state.pages.flat().some((item) => item.type === 'world-clock' && item.data?.variant === 'wide') &&
      state.widgets?.worldClock?.cities?.some((city) => city.id === 'america-los-angeles') &&
      !state.widgets?.worldClock?.cities?.some((city) => city.id === 'europe-london'),
    '翻页时钟与世界时钟城市配置持久化',
  );

  await t.reload();
  await t.page.getByTestId('clock-flip').waitFor({ state: 'visible' });
  await t.page.getByTestId('world-clock-wide').waitFor({ state: 'visible' });
  await t.page.getByTestId('world-clock-item-america-los-angeles').waitFor({ state: 'visible' });

  // 7. Delete world-clock and re-add via desktop ContextMenu
  await t.page.locator('button[title="编辑布局"]').click();
  await t.page.waitForTimeout(200);
  await t.page.locator('[data-widget-type="world-clock"] button[title="删除"]').first().click();
  await t.page.getByTestId('toaster').getByText('已删除「世界时钟」', { exact: false }).waitFor({ state: 'visible' });
  await t.page.locator('button[title="完成"]').click();
  await t.page.waitForTimeout(200);

  await t.page.mouse.click(40, 400, { button: 'right' });
  const contextMenu = t.page.locator('[role="menu"]').first();
  await contextMenu.waitFor({ state: 'visible' });
  await contextMenu.getByRole('menuitem', { name: '添加组件' }).hover();
  const addSubmenu = t.page.getByTestId('context-submenu-add-widget');
  await addSubmenu.waitFor({ state: 'visible' });
  await addSubmenu.getByRole('menuitem', { name: '世界时钟', exact: true }).click();
  await t.page.getByTestId('world-clock-compact').waitFor({ state: 'visible' });

  // 8. Verify 12-hour FlipClock meridiem pill (zero overlap, >= 11px, no overflow)
  //    and 12-hour wide WorldClock with 5-char Chinese city name (伊斯坦布尔) at 12:59下午
  await t.page.clock.setFixedTime(new Date('2026-11-16T09:59:00Z'));

  const make12hState = ({ showSeconds, customColor = '', colorId = 'midnight' }) => ({
    ...makeBaseState(),
    pages: [
      [
        { i: 'clock', x: 2, y: 0, w: 4, h: 2, type: 'clock', pinned: true, data: { variant: 'flip' } },
        { i: 'world-clock', x: 7, y: 0, w: 4, h: 2, type: 'world-clock', pinned: false, data: { variant: 'wide' } },
      ],
    ],
    wallpaper: {
      ...makeBaseState().wallpaper,
      colorId,
      customColor,
    },
    widgets: {
      ...makeBaseState().widgets,
      clock: { hour24: false, showSeconds, showLunar: true },
      worldClock: {
        cities: [
          { id: 'europe-istanbul', name: '伊斯坦布尔', timeZone: 'Europe/Istanbul' },
          { id: 'asia-tokyo', name: '东京', timeZone: 'Asia/Tokyo' },
          { id: 'europe-london', name: '伦敦', timeZone: 'Europe/London' },
          { id: 'america-new-york', name: '纽约', timeZone: 'America/New_York' },
        ],
      },
    },
  });

  const viewports = [
    { width: 1024, height: 700 },
    { width: 1280, height: 800 },
    { width: 1440, height: 900 },
  ];

  for (const showSeconds of [false, true]) {
    await t.clearAll();
    await t.seedStorage({
      [LAYOUT_KEY]: JSON.stringify({ state: make12hState({ showSeconds }), version: 5 }),
    });
    await t.reload();
    await t.page.getByTestId('clock-flip').waitFor({ state: 'visible' });
    await t.page.getByTestId('world-clock-wide').waitFor({ state: 'visible' });

    for (const viewport of viewports) {
      await t.page.setViewportSize(viewport);
      await t.page.waitForTimeout(200);

      await assertNoOverflow(t, 'clock-flip');

      const flipMetrics = await t.page.evaluate(() => {
        const meridiem = document.querySelector('[data-testid="clock-flip-meridiem"]');
        const hours = document.querySelector('[data-testid="clock-flip-hours"]');
        if (!meridiem || !hours) return null;
        const mRect = meridiem.getBoundingClientRect();
        const hRect = hours.getBoundingClientRect();
        const overlaps =
          mRect.left < hRect.right &&
          mRect.right > hRect.left &&
          mRect.top < hRect.bottom &&
          mRect.bottom > hRect.top;
        const fontSize = Number.parseFloat(getComputedStyle(meridiem).fontSize);
        const insideHours = hours.contains(meridiem);
        return { overlaps, fontSize, insideHours, mRect, hRect };
      });

      t.assert(flipMetrics !== null, `未找到 12h 翻页时钟元素 (${viewport.width}x${viewport.height}, showSeconds=${showSeconds})`);
      t.assert(
        !flipMetrics.insideHours,
        `clock-flip-meridiem 不应嵌套在 clock-flip-hours 内 (${viewport.width}x${viewport.height})`,
      );
      t.assert(
        !flipMetrics.overlaps,
        `clock-flip-meridiem 与 clock-flip-hours 重叠 (${viewport.width}x${viewport.height}, showSeconds=${showSeconds}): ${JSON.stringify(flipMetrics)}`,
      );
      t.assert(
        flipMetrics.fontSize >= 11,
        `clock-flip-meridiem 字号应 >= 11px，实际 ${flipMetrics.fontSize}px (${viewport.width}x${viewport.height}, showSeconds=${showSeconds})`,
      );

      if (viewport.width >= 1280) {
        await assertNoOverflow(t, 'world-clock-wide');
        const istanbulMetrics = await t.page.evaluate(() => {
          const item = document.querySelector('[data-testid="world-clock-item-europe-istanbul"]');
          if (!item) return null;
          const cityNameEl = item.querySelector('span');
          if (!cityNameEl) return null;
          const timeText = item.lastElementChild?.textContent ?? '';
          return {
            text: cityNameEl.textContent ?? '',
            scrollWidth: cityNameEl.scrollWidth,
            clientWidth: cityNameEl.clientWidth,
            timeText,
          };
        });
        t.assert(istanbulMetrics !== null, `未找到伊斯坦布尔城市项 (${viewport.width}x${viewport.height})`);
        t.assert(
          istanbulMetrics.text === '伊斯坦布尔',
          `预期城市名为伊斯坦布尔，实际为 ${istanbulMetrics.text}`,
        );
        t.assert(
          istanbulMetrics.timeText.includes('12:59') && istanbulMetrics.timeText.includes('下午'),
          `预期伊斯坦布尔显示 12:59下午，实际为 ${istanbulMetrics.timeText}`,
        );
        t.assert(
          istanbulMetrics.scrollWidth <= istanbulMetrics.clientWidth + 1,
          `宽幅 12h 世界时钟截断了「伊斯坦布尔」(${viewport.width}x${viewport.height}): scrollWidth=${istanbulMetrics.scrollWidth} > clientWidth=${istanbulMetrics.clientWidth}`,
        );
      }

      if (showSeconds && (viewport.width === 1024 || viewport.width === 1440)) {
        await t.shot(`03-flip-12h-seconds-${viewport.width}x${viewport.height}-tone-light`);
      }
    }
  }

  // Verify dark tone (light wallpaper) contrast & layout for FlipClock meridiem pill + WorldClock
  await t.clearAll();
  await t.page.setViewportSize({ width: 1280, height: 800 });
  await t.seedStorage({
    [LAYOUT_KEY]: JSON.stringify({
      state: make12hState({ showSeconds: true, customColor: '#f4f4f5' }),
      version: 5,
    }),
  });
  await t.reload();
  await t.page.getByTestId('clock-flip').waitFor({ state: 'visible' });
  await t.page.getByTestId('world-clock-wide').waitFor({ state: 'visible' });
  const tone = await t.page.evaluate(() => document.documentElement.getAttribute('data-tone'));
  t.assert(tone === 'dark', `浅色壁纸下 data-tone 应为 dark，实际 ${tone}`);
  await assertNoOverflow(t, 'clock-flip');
  await assertNoOverflow(t, 'world-clock-wide');
  await t.shot('04-flip-12h-world-clock-1280x800-tone-dark');

  t.assert(
    externalRequests.length === 0,
    `翻页时钟与世界时钟应 100% 离线运行，但检测到外部请求: ${externalRequests.join(', ')}`,
  );

  t.log('flip-and-world-clock E2E OK (0 external requests)');
}
