// 离线视觉完整性门禁：五大效率卡片在 1024×700、1280×800、1440×900 视口下的容器响应密度、零溢出与 4×4 大卡片切换。
import { waitForVisualSettle } from '../helpers/visualAssertions.mjs';

const LAYOUT_KEY = 'shining-layout-storage';

const formatTodayKey = () => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const makeDensityState = () => {
  const today = formatTodayKey();
  return {
    pages: [
      [
        // Row 0-1: compact (2×2) variants of all 5 widgets
        { i: 'habit-c', x: 0, y: 0, w: 2, h: 2, type: 'habit', data: { variant: 'default' } },
        { i: 'todo-c', x: 2, y: 0, w: 2, h: 2, type: 'todo', data: { variant: 'default' } },
        { i: 'note-c', x: 4, y: 0, w: 2, h: 2, type: 'note', data: { variant: 'default' } },
        { i: 'pomo-c', x: 6, y: 0, w: 2, h: 2, type: 'pomodoro', data: { variant: 'default' } },
        { i: 'tp-c', x: 8, y: 0, w: 2, h: 2, type: 'time-progress', data: { variant: 'default' } },
        // Row 2-3 & 4-5: wide (4×2) variants of all 5 widgets
        { i: 'habit-w', x: 0, y: 2, w: 4, h: 2, type: 'habit', data: { variant: 'wide' } },
        { i: 'todo-w', x: 4, y: 2, w: 4, h: 2, type: 'todo', data: { variant: 'wide' } },
        { i: 'note-w', x: 8, y: 2, w: 4, h: 2, type: 'note', data: { variant: 'wide' } },
        { i: 'pomo-w', x: 0, y: 4, w: 4, h: 2, type: 'pomodoro', data: { variant: 'wide' } },
        { i: 'tp-w', x: 4, y: 4, w: 4, h: 2, type: 'time-progress', data: { variant: 'wide' } },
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
      calendar: { weekStartsOn: 'monday', showLunar: true, showHolidays: true },
      pomodoro: { focusMinutes: 25, shortBreakMinutes: 5, longBreakMinutes: 15, calmMode: false },
    },
    productivity: {
      dailyFocus: '完成版本发布前全面回归检查',
      dailyFocusCompleted: false,
      todos: [
        { id: 't1', text: '核对五大组件响应密度', completed: false, createdAt: 1 },
        { id: 't2', text: '验证 4×4 大卡片切换持久化', completed: true, createdAt: 2 },
        { id: 't3', text: '检查暗色模式文字对比度', completed: false, createdAt: 3 },
      ],
      notes: '上线备忘录\n- [ ] 检查打包产物\n- [x] 通过离线 E2E 门禁',
      habits: [
        { id: 'h1', name: '早起喝水', icon: '💧', checkIns: [today], createdAt: 1 },
        { id: 'h2', name: '晚间阅读三十分钟', icon: '📚', checkIns: [today], createdAt: 2 },
      ],
      pomodoro: {
        phase: 'focus',
        status: 'running',
        remainingMs: 25 * 60 * 1000,
        endTime: Date.now() + 25 * 60 * 1000,
        completedToday: 3,
        completedDate: today,
        focusLabel: '深度工作冲刺',
      },
    },
  };
};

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

export default async function visualGateWidgetDensity(t) {
  await t.clearAll();

  const externalRequests = [];
  t.page.on('request', (req) => {
    const url = req.url();
    if (!url.startsWith('chrome-extension://') && !url.startsWith('data:') && !url.startsWith('blob:')) {
      externalRequests.push(url);
    }
  });

  await t.seedStorage({
    [LAYOUT_KEY]: JSON.stringify({ state: makeDensityState(), version: 6 }),
  });
  await t.reload();
  await t.page.waitForSelector('.layout', { state: 'visible' });

  const viewports = [
    { width: 1024, height: 700, name: '1024x700' },
    { width: 1280, height: 800, name: '1280x800' },
    { width: 1440, height: 900, name: '1440x900' },
  ];

  for (const vp of viewports) {
    await t.page.setViewportSize({ width: vp.width, height: vp.height });
    await waitForVisualSettle(t.page, 300);
    await t.shot(`01-widgets-density-${vp.name}`);

    const audit = await t.page.evaluate(() => {
      const rectOf = (sel) => {
        const el = document.querySelector(sel);
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return {
          width: r.width,
          height: r.height,
          top: r.top,
          bottom: r.bottom,
          left: r.left,
          right: r.right,
          clientWidth: el.clientWidth,
          clientHeight: el.clientHeight,
          scrollWidth: el.scrollWidth,
          scrollHeight: el.scrollHeight,
          display: getComputedStyle(el).display,
        };
      };

      // Habit name widths
      const habitCompactName = rectOf('[data-testid="habit-widget-compact"] [data-testid="habit-name-h1"]');
      const habitWideName = rectOf('[data-testid="habit-widget-wide"] [data-testid="habit-name-h1"]');

      // Todo wide checklist scroll area height
      const todoWideScroll = rectOf('[data-testid="todo-widget-wide"] [data-testid="todo-widget-scroll"]');

      // TimeProgress compact overflow & wide remaining-time bounds
      const tpCompactInner = rectOf('[data-testid="time-progress-compact"] > div');
      const tpWideOuter = rectOf('[data-testid="time-progress-wide"]');
      const tpWideRemainings = ['day', 'week', 'month', 'year'].map((k) =>
        rectOf(`[data-testid="time-progress-wide"] [data-testid="time-progress-remaining-${k}"]`),
      );

      // Pomodoro compact toggle button single-line & wide header title
      const pomoCompactToggle = rectOf('[data-testid="pomodoro-widget-compact"] [data-testid="pomodoro-widget-toggle"]');
      const pomoCompactToggleSpan = rectOf(
        '[data-testid="pomodoro-widget-compact"] [data-testid="pomodoro-widget-toggle"] span',
      );
      const pomoWideTitle = rectOf('[data-testid="pomodoro-widget-wide"] [data-testid="pomodoro-widget-title"]');

      // Note compact header title & active textarea pane height
      const noteCompactTitle = rectOf('[data-testid="note-widget-compact"] [data-testid="note-widget-title"]');
      const noteCompactTextarea = rectOf('[data-testid="note-widget-compact"] [data-testid="note-widget-textarea"]');
      const noteCompactModeToggle = rectOf(
        '[data-testid="note-widget-compact"] [data-testid="note-widget-mode-toggle"]',
      );

      return {
        habitCompactName,
        habitWideName,
        todoWideScroll,
        tpCompactInner,
        tpWideOuter,
        tpWideRemainings,
        pomoCompactToggle,
        pomoCompactToggleSpan,
        pomoWideTitle,
        noteCompactTitle,
        noteCompactTextarea,
        noteCompactModeToggle,
      };
    });

    // 1. HabitWidget: compact name >= 48px, wide name >= 72px across all 3 viewports
    t.assert(
      audit.habitCompactName && audit.habitCompactName.width >= 48,
      `${vp.name}: HabitWidget compact 习惯名宽度应 >= 48px，实际 ${audit.habitCompactName?.width?.toFixed(1)}px`,
    );
    t.assert(
      audit.habitWideName && audit.habitWideName.width >= 72,
      `${vp.name}: HabitWidget wide 习惯名宽度应 >= 72px，实际 ${audit.habitWideName?.width?.toFixed(1)}px`,
    );

    // 2. TodoWidget wide with dailyFocus: checklist clientHeight >= 36px at 1280x800 (and >= 30px at 1024x700)
    const minTodoHeight = vp.width >= 1280 ? 36 : 30;
    t.assert(
      audit.todoWideScroll && audit.todoWideScroll.clientHeight >= minTodoHeight,
      `${vp.name}: TodoWidget wide 列表高度应 >= ${minTodoHeight}px，实际 ${audit.todoWideScroll?.clientHeight}px`,
    );

    // 3. TimeProgressWidget compact: zero vertical overflow; wide remaining-time labels unclipped
    t.assert(
      audit.tpCompactInner && audit.tpCompactInner.scrollHeight <= audit.tpCompactInner.clientHeight + 1,
      `${vp.name}: TimeProgressWidget compact 纵向溢出: ${audit.tpCompactInner?.scrollHeight} > ${audit.tpCompactInner?.clientHeight}`,
    );
    for (const rem of audit.tpWideRemainings) {
      t.assert(
        rem &&
          audit.tpWideOuter &&
          rem.bottom <= audit.tpWideOuter.bottom + 1 &&
          rem.scrollWidth <= rem.clientWidth + 1,
        `${vp.name}: TimeProgressWidget wide 剩余时间标签被裁剪: ${JSON.stringify(rem)}`,
      );
    }

    // 4. PomodoroWidget compact toggle single-line & wide header title readable
    t.assert(
      audit.pomoCompactToggle &&
        audit.pomoCompactToggleSpan &&
        audit.pomoCompactToggleSpan.height <= 20,
      `${vp.name}: PomodoroWidget compact 按钮文字应单行显示，实际高度 ${audit.pomoCompactToggleSpan?.height?.toFixed(1)}px`,
    );
    t.assert(
      audit.pomoWideTitle &&
        audit.pomoWideTitle.width >= 30 &&
        audit.pomoWideTitle.scrollWidth <= audit.pomoWideTitle.clientWidth + 1,
      `${vp.name}: PomodoroWidget wide 标题被挤压: width=${audit.pomoWideTitle?.width?.toFixed(1)}, scrollWidth=${audit.pomoWideTitle?.scrollWidth}`,
    );

    // 5. NoteWidget compact header title visible & textarea usable height
    t.assert(
      audit.noteCompactTitle &&
        audit.noteCompactTitle.width >= 20 &&
        audit.noteCompactTitle.scrollWidth <= audit.noteCompactTitle.clientWidth + 1,
      `${vp.name}: NoteWidget compact 标题被挤压: width=${audit.noteCompactTitle?.width?.toFixed(1)}, scrollWidth=${audit.noteCompactTitle?.scrollWidth}`,
    );
    t.assert(
      audit.noteCompactTextarea && audit.noteCompactTextarea.height >= 44,
      `${vp.name}: NoteWidget compact 编辑区高度不足: ${audit.noteCompactTextarea?.height?.toFixed(1)}px`,
    );

    // On 1024x700 (short card), verify mode toggle switches cleanly to full-height checklist and back
    if (vp.width === 1024) {
      t.assert(
        audit.noteCompactModeToggle && audit.noteCompactModeToggle.display !== 'none',
        '1024x700: NoteWidget compact 短卡片应显示视图切换按钮',
      );
      await t.page.locator('[data-testid="note-widget-compact"] [data-testid="note-widget-mode-toggle"]').click();
      await waitForVisualSettle(t.page, 120);
      const checklistHeight = await t.page.evaluate(() => {
        const el = document.querySelector('[data-testid="note-widget-compact"] [data-testid="note-widget-checklist"]');
        return el ? el.getBoundingClientRect().height : 0;
      });
      t.assert(
        checklistHeight >= 44,
        `1024x700: NoteWidget compact 切换清单视图后高度不足: ${checklistHeight.toFixed(1)}px`,
      );
      await t.page.locator('[data-testid="note-widget-compact"] [data-testid="note-widget-mode-toggle"]').click();
    }
  }

  // 6. Switch todo, note, and habit to 4×4 full variant (edit-mode popover for todo & habit, right-click menu for note)
  await t.page.setViewportSize({ width: 1280, height: 800 });
  await t.clearAll();
  const switchState = makeDensityState();
  switchState.pages = [
    [
      { i: 'todo-switch', x: 0, y: 0, w: 4, h: 2, type: 'todo', data: { variant: 'wide' } },
      { i: 'note-switch', x: 4, y: 0, w: 4, h: 2, type: 'note', data: { variant: 'wide' } },
      { i: 'habit-switch', x: 8, y: 0, w: 4, h: 2, type: 'habit', data: { variant: 'wide' } },
    ],
  ];
  await t.seedStorage({
    [LAYOUT_KEY]: JSON.stringify({ state: switchState, version: 6 }),
  });
  await t.reload();
  await t.page.waitForSelector('.layout', { state: 'visible' });

  // Switch todo & habit to 4×4 via edit-mode appearance popover
  await t.page.locator('button[title="编辑布局"]').click();
  await waitForVisualSettle(t.page, 200);

  for (const { id, testId } of [
    { id: 'todo-switch', testId: 'todo-widget-full' },
    { id: 'habit-switch', testId: 'habit-widget-full' },
  ]) {
    const card = t.page.locator(`[data-widget-id="${id}"]`).first();
    await card.getByTestId('widget-appearance').click();
    const menu = t.page.getByTestId('widget-appearance-menu');
    await menu.waitFor({ state: 'visible' });
    await menu.getByText('大卡片 (4×4)', { exact: true }).click();
    await t.page.getByTestId(testId).waitFor({ state: 'visible' });
  }

  await t.page.locator('button[title="完成"]').click();
  await waitForVisualSettle(t.page, 200);

  // Switch note to 4×4 via right-click context menu (click header area outside textarea)
  const noteCard = t.page.locator('[data-widget-id="note-switch"]').first();
  await noteCard.click({ button: 'right', position: { x: 24, y: 18 } });
  const itemMenu = t.page.locator('[role="menu"]').first();
  await itemMenu.waitFor({ state: 'visible' });
  await itemMenu.getByRole('menuitem', { name: '更改外观' }).hover();
  await t.page.getByRole('menuitem', { name: '大卡片 (4×4)' }).click();
  await t.page.getByTestId('note-widget-full').waitFor({ state: 'visible' });

  await waitForVisualSettle(t.page, 250);
  await t.shot('02-widgets-full-4x4-1280x800');

  // Verify persistence across reload
  await waitForStorage(
    t,
    (state) => {
      const items = state.pages.flat();
      return (
        items.some((item) => item.i === 'todo-switch' && item.data?.variant === 'full' && item.w === 4 && item.h === 4) &&
        items.some((item) => item.i === 'note-switch' && item.data?.variant === 'full' && item.w === 4 && item.h === 4) &&
        items.some((item) => item.i === 'habit-switch' && item.data?.variant === 'full' && item.w === 4 && item.h === 4)
      );
    },
    '三个 4×4 大卡片切换持久化',
  );

  await t.reload();
  await t.page.getByTestId('todo-widget-full').waitFor({ state: 'visible' });
  await t.page.getByTestId('note-widget-full').waitFor({ state: 'visible' });
  await t.page.getByTestId('habit-widget-full').waitFor({ state: 'visible' });

  t.assert(
    externalRequests.length === 0,
    `效率组件密度门禁应 100% 离线运行，但检测到外部请求: ${externalRequests.join(', ')}`,
  );
  t.assert(t.pageErrors.length === 0, `页面存在未捕获错误: ${t.pageErrors.map(String).join('; ')}`);

  t.log('visual-gate-widget-density E2E OK (0 external requests)');
}
