// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import {
  DEFAULT_PRODUCTIVITY_STATE,
  DEFAULT_WIDGET_SETTINGS,
  useLayoutStore,
} from '../store/layoutStore';
import { FocusGlanceBar } from './FocusGlanceBar';
import { PRODUCTIVITY_TAB_EVENT, PRODUCTIVITY_TAB_KEY } from './productivityNavigation';

const initialLayoutState = useLayoutStore.getState();

function resetStore(overrides: Partial<ReturnType<typeof useLayoutStore.getState>> = {}) {
  useLayoutStore.setState(
    {
      ...initialLayoutState,
      hasHydrated: true,
      isEditMode: false,
      isProductivityOpen: false,
      widgets: {
        ...DEFAULT_WIDGET_SETTINGS,
        clock: { ...DEFAULT_WIDGET_SETTINGS.clock },
        weather: { ...DEFAULT_WIDGET_SETTINGS.weather },
        search: { ...DEFAULT_WIDGET_SETTINGS.search },
        pomodoro: { ...DEFAULT_WIDGET_SETTINGS.pomodoro },
      },
      productivity: {
        ...DEFAULT_PRODUCTIVITY_STATE,
        todos: [],
        pomodoro: { ...DEFAULT_PRODUCTIVITY_STATE.pomodoro },
      },
      ...overrides,
    },
    true,
  );
}

describe('FocusGlanceBar', () => {
  beforeEach(() => {
    localStorage.clear();
    resetStore();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('stays hidden by default when showFocusGlance is false', () => {
    resetStore({
      productivity: {
        ...DEFAULT_PRODUCTIVITY_STATE,
        dailyFocus: '完成代码评审',
        todos: [{ id: 't1', text: '补充测试', completed: false, createdAt: 1 }],
      },
    });

    render(<FocusGlanceBar />);
    expect(screen.queryByTestId('focus-glance-bar')).toBeNull();
  });

  it('renders a clickable empty-state pill when enabled with empty dailyFocus and zero pending todos', () => {
    resetStore({
      widgets: { ...DEFAULT_WIDGET_SETTINGS, showFocusGlance: true },
      productivity: {
        ...DEFAULT_PRODUCTIVITY_STATE,
        dailyFocus: '   ',
        todos: [{ id: 't1', text: '已完成任务', completed: true, createdAt: 1 }],
      },
    });

    const dispatchedTabs: string[] = [];
    const listener = (event: Event) => {
      dispatchedTabs.push((event as CustomEvent<string>).detail);
    };
    window.addEventListener(PRODUCTIVITY_TAB_EVENT, listener);

    render(<FocusGlanceBar />);
    const bar = screen.getByTestId('focus-glance-bar');
    expect(bar.getAttribute('data-empty')).toBe('true');
    expect(screen.getByTestId('focus-glance-empty-cta').textContent).toBe('写下今日焦点');

    fireEvent.click(bar);
    expect(useLayoutStore.getState().isProductivityOpen).toBe(true);
    expect(localStorage.getItem(PRODUCTIVITY_TAB_KEY)).toBe('todo');
    expect(dispatchedTabs).toEqual(['todo']);

    window.removeEventListener(PRODUCTIVITY_TAB_EVENT, listener);
  });

  it('stays hidden during pure wallpaper mode (isZenMode)', () => {
    resetStore({
      isZenMode: true,
      widgets: { ...DEFAULT_WIDGET_SETTINGS, showFocusGlance: true },
      productivity: {
        ...DEFAULT_PRODUCTIVITY_STATE,
        dailyFocus: '',
      },
    });

    render(<FocusGlanceBar />);
    expect(screen.queryByTestId('focus-glance-bar')).toBeNull();
  });

  it('stays hidden during edit mode so it never blocks grid dragging', () => {
    resetStore({
      isEditMode: true,
      widgets: { ...DEFAULT_WIDGET_SETTINGS, showFocusGlance: true },
      productivity: {
        ...DEFAULT_PRODUCTIVITY_STATE,
        dailyFocus: '整理桌面布局',
      },
    });

    render(<FocusGlanceBar />);
    expect(screen.queryByTestId('focus-glance-bar')).toBeNull();
  });

  it('renders daily focus, toggles completion inline, and opens todo tab on click', () => {
    resetStore({
      widgets: { ...DEFAULT_WIDGET_SETTINGS, showFocusGlance: true },
      productivity: {
        ...DEFAULT_PRODUCTIVITY_STATE,
        dailyFocus: '交付画布专注条',
        dailyFocusCompleted: false,
        todos: [
          { id: 't1', text: '写单测', completed: false, createdAt: 1 },
          { id: 't2', text: '跑构建', completed: true, createdAt: 2 },
          { id: 't3', text: '核对间距', completed: false, createdAt: 3 },
        ],
      },
    });

    const dispatchedTabs: string[] = [];
    const listener = (event: Event) => {
      dispatchedTabs.push((event as CustomEvent<string>).detail);
    };
    window.addEventListener(PRODUCTIVITY_TAB_EVENT, listener);

    render(<FocusGlanceBar />);

    expect(screen.getByTestId('focus-glance-bar')).toBeTruthy();
    expect(screen.getByTestId('focus-glance-text').textContent).toBe('交付画布专注条');
    expect(screen.getByTestId('focus-glance-todo-chip').textContent).toBe('待办 2');

    // Inline toggle marks dailyFocusCompleted without opening the drawer
    const toggle = screen.getByTestId('focus-glance-toggle');
    expect(toggle.getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(toggle);
    expect(useLayoutStore.getState().productivity.dailyFocusCompleted).toBe(true);
    expect(toggle.getAttribute('aria-pressed')).toBe('true');
    expect(useLayoutStore.getState().isProductivityOpen).toBe(false);

    // Clicking focus text opens ProductivityDrawer on the todo tab
    fireEvent.click(screen.getByTestId('focus-glance-open'));
    expect(useLayoutStore.getState().isProductivityOpen).toBe(true);
    expect(localStorage.getItem(PRODUCTIVITY_TAB_KEY)).toBe('todo');
    expect(dispatchedTabs).toEqual(['todo']);

    window.removeEventListener(PRODUCTIVITY_TAB_EVENT, listener);
  });

  it('shows only the pending todo chip when dailyFocus is empty and opens todo tab on click', () => {
    resetStore({
      widgets: { ...DEFAULT_WIDGET_SETTINGS, showFocusGlance: true },
      productivity: {
        ...DEFAULT_PRODUCTIVITY_STATE,
        dailyFocus: '',
        todos: [{ id: 't1', text: '回复消息', completed: false, createdAt: 1 }],
      },
    });

    render(<FocusGlanceBar />);

    expect(screen.getByTestId('focus-glance-bar')).toBeTruthy();
    expect(screen.queryByTestId('focus-glance-toggle')).toBeNull();
    expect(screen.queryByTestId('focus-glance-open')).toBeNull();

    const chip = screen.getByTestId('focus-glance-todo-chip');
    expect(chip.textContent).toBe('待办 1');
    fireEvent.click(chip);
    expect(useLayoutStore.getState().isProductivityOpen).toBe(true);
    expect(localStorage.getItem(PRODUCTIVITY_TAB_KEY)).toBe('todo');
  });

  it('uses CSS theme tokens for glass blur and accent styling without hardcoded indigo classes', () => {
    resetStore({
      widgets: { ...DEFAULT_WIDGET_SETTINGS, showFocusGlance: true },
      productivity: {
        ...DEFAULT_PRODUCTIVITY_STATE,
        dailyFocus: '验证主题令牌',
        dailyFocusCompleted: true,
        todos: [{ id: 't1', text: '核对令牌', completed: false, createdAt: 1 }],
      },
    });

    render(<FocusGlanceBar />);

    const bar = screen.getByTestId('focus-glance-bar');
    expect(bar.className).toContain('backdrop-blur-[length:var(--glass-blur)]');
    expect(bar.className).not.toContain('backdrop-blur-xl');

    const toggle = screen.getByTestId('focus-glance-toggle');
    expect(toggle.className).toContain('border-[var(--accent)]');
    expect(toggle.className).toContain('bg-[var(--accent)]');
    expect(toggle.className).not.toMatch(/\bindigo-/);

    const chip = screen.getByTestId('focus-glance-todo-chip');
    expect(chip.className).toContain('bg-[var(--accent-soft)]');
    expect(chip.className).toContain('text-[var(--accent)]');
    expect(chip.className).not.toMatch(/\bindigo-/);
  });
});
