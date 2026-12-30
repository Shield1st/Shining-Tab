// E2E：效率面板抽屉（待办 / 便签 / 专注番茄钟）间距、字号、控件与 24px 边距规范（DESIGN §7.0）。
// 全离线运行，复用 scripts/e2e/lib/spacing-audit.mjs，在浅色与深色主题下校验全部 3 个分栏的空态与填充/运行态。
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  PRODUCTIVITY_DRAWER_SELECTORS,
  assertControls,
  assertLayout,
  formatMetricsSummary,
  formatThemeSummary,
  measureDrawer,
  shotDrawer,
  waitForDrawerSettled,
} from '../lib/spacing-audit.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const LAYOUT_KEY = 'shining-layout-storage';
const THEME_DIR = 'themes';
const CAPTURE_SCREENSHOTS = process.env.E2E_SCREENSHOTS === '1';

const THEMES = {
  light: { tone: 'dark', colorId: 'mist' },
  dark: { tone: 'light', colorId: 'midnight' },
};

const makeState = (colorId, productivityOverrides = {}, pomodoroWidgetOverrides = {}) => ({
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
    colorId,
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
    pomodoro: {
      focusMinutes: 25,
      shortBreakMinutes: 5,
      longBreakMinutes: 15,
      calmMode: true,
      ...pomodoroWidgetOverrides,
    },
  },
  productivity: {
    dailyFocus: '',
    dailyFocusCompleted: false,
    todos: [],
    notes: '',
    pomodoro: {
      phase: 'focus',
      status: 'idle',
      remainingMs: 25 * 60 * 1000,
      endAt: null,
      focusLabel: '',
      completedToday: 0,
      completedDate: '2026-11-18',
    },
    ...productivityOverrides,
  },
});

const CASES = [
  {
    id: 'todo-empty',
    tab: 'todo',
    title: '待办 · 空态',
    prepare: async (t) => {
      await t.page.getByTestId('todo-empty-state').waitFor({ state: 'visible', timeout: 10_000 });
    },
  },
  {
    id: 'todo-populated',
    tab: 'todo',
    title: '待办 · 已填充',
    productivity: {
      dailyFocus: '完成 §7.0 间距审计扩展',
      dailyFocusCompleted: false,
      todos: [
        { id: 'todo-1', text: '核对设置抽屉条件态间距', completed: false, createdAt: 1700000000000 },
        { id: 'todo-2', text: '核对效率面板浅色与深色主题', completed: true, createdAt: 1700000001000 },
      ],
    },
    prepare: async (t) => {
      await t.page.getByTestId('todo-list').waitFor({ state: 'visible', timeout: 10_000 });
      await t.page.getByTestId('todo-clear-completed').waitFor({ state: 'visible', timeout: 10_000 });
    },
  },
  {
    id: 'notes-empty',
    tab: 'notes',
    title: '便签 · 空态',
    productivity: {
      notes: '',
    },
    prepare: async (t) => {
      await t.page.getByTestId('notes-textarea').waitFor({ state: 'visible', timeout: 10_000 });
      t.assert(
        (await t.page.getByTestId('notes-checklist-section').count()) === 0,
        '便签 · 空态不应显示清单快捷勾选节',
      );
      t.assert(
        (await t.page.getByTestId('notes-insert-checkbox').count()) === 0,
        '便签 · 空态不应显示插入清单项按钮',
      );
    },
  },
  {
    id: 'notes-plain',
    tab: 'notes',
    title: '便签 · 纯文本',
    productivity: {
      notes: '记录今天的灵感与设计走查要点。\n- [x] 检查待办与番茄钟布局\n- [ ] 检查浅色与深色主题对比度',
    },
    prepare: async (t) => {
      await t.page.getByTestId('notes-textarea').waitFor({ state: 'visible', timeout: 10_000 });
      t.assert(
        (await t.page.getByTestId('notes-checklist-section').count()) === 0,
        '便签 · 纯文本态不应显示清单快捷勾选节',
      );
      t.assert(
        (await t.page.getByTestId('notes-insert-checkbox').count()) === 0,
        '便签 · 纯文本态不应显示插入清单项按钮',
      );
    },
  },
  {
    id: 'pomodoro-idle',
    tab: 'pomodoro',
    title: '专注 · 待机态',
    productivity: {
      pomodoro: {
        phase: 'focus',
        status: 'idle',
        remainingMs: 25 * 60 * 1000,
        endAt: null,
        focusLabel: '深度编码',
        completedToday: 2,
        completedDate: '2026-11-18',
      },
    },
    prepare: async (t) => {
      await t.page.getByTestId('pomodoro-display').waitFor({ state: 'visible', timeout: 10_000 });
      const btnText = (await t.page.getByTestId('pomodoro-toggle-btn').textContent()) ?? '';
      t.assert(btnText.includes('开始专注'), `专注待机态按钮应为开始专注，实测：${btnText}`);
    },
  },
  {
    id: 'pomodoro-running',
    tab: 'pomodoro',
    title: '专注 · 运行态',
    productivity: {
      pomodoro: {
        phase: 'focus',
        status: 'idle',
        remainingMs: 25 * 60 * 1000,
        endAt: null,
        focusLabel: '间距规范走查',
        completedToday: 3,
        completedDate: '2026-11-18',
      },
    },
    prepare: async (t) => {
      await t.page.getByTestId('pomodoro-toggle-btn').click();
      await t.page.waitForFunction(
        () => document.querySelector('[data-testid="pomodoro-toggle-btn"]')?.textContent?.includes('暂停'),
        undefined,
        { timeout: 10_000 },
      );
    },
  },
];

export default async function productivityDrawerSpacing(t) {
  const openDrawer = async (tab) => {
    await t.page.getByTestId('productivity-trigger').click();
    await t.page.getByTestId('productivity-drawer').waitFor({ state: 'visible' });
    await t.page.getByTestId(`productivity-tab-${tab}`).click();
    await t.page.getByTestId(`productivity-panel-${tab}`).waitFor({ state: 'visible' });
    await waitForDrawerSettled(t, PRODUCTIVITY_DRAWER_SELECTORS.drawerSelector);
  };

  const themeDir = path.join(t.outDir, THEME_DIR);
  if (CAPTURE_SCREENSHOTS) fs.mkdirSync(themeDir, { recursive: true });

  const rows = [];
  let shotIndex = 0;

  for (const item of CASES) {
    for (const theme of ['light', 'dark']) {
      const spec = THEMES[theme];
      await t.clearAll();
      await t.seedStorage({
        [LAYOUT_KEY]: JSON.stringify({
          state: makeState(spec.colorId, item.productivity, item.pomodoroWidget),
          version: 5,
        }),
      });
      await t.reload();
      await t.page.setViewportSize({ width: 1280, height: 900 });
      await t.page.getByTestId('wallpaper-color').waitFor({ state: 'visible', timeout: 20_000 });
      await t.page.waitForFunction(
        (tone) => document.documentElement.dataset.tone === tone,
        spec.tone,
        { timeout: 20_000 },
      );
      await t.page.waitForTimeout(200);

      await openDrawer(item.tab);
      if (item.prepare) {
        await item.prepare(t);
        await waitForDrawerSettled(t, PRODUCTIVITY_DRAWER_SELECTORS.drawerSelector);
      }

      const label = `${theme} / ${item.title}`;
      const metrics = await t.evalExt(measureDrawer, PRODUCTIVITY_DRAWER_SELECTORS);
      t.assert(metrics.theme === theme, `${label} 抽屉主题：实测 ${metrics.theme}，期望 ${theme}`);
      assertLayout(t, label, metrics);
      assertControls(t, label, metrics);

      rows.push({ title: label, theme, itemTitle: item.title, metrics });

      if (CAPTURE_SCREENSHOTS) {
        shotIndex += 1;
        const file = path.join(themeDir, `${String(shotIndex).padStart(2, '0')}-${item.id}-${theme}.png`);
        await shotDrawer(t, file, PRODUCTIVITY_DRAWER_SELECTORS);
        t.log(`截图 ${THEME_DIR}/${path.basename(file)}`);
      }
    }
  }

  for (const row of rows) {
    t.log(formatMetricsSummary(row.title, row.metrics));
    t.log(formatThemeSummary(row.theme, row.itemTitle, row.metrics));
  }

  if (CAPTURE_SCREENSHOTS) {
    execFileSync(
      process.execPath,
      [path.resolve(HERE, '../montage.mjs'), themeDir, '--cols', '2', '--out', 'productivity-themes-montage.png'],
      { stdio: 'inherit' },
    );
    t.log(`${THEME_DIR}/productivity-themes-montage.png`);
  }
}
