// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { useLayoutStore } from '../../store/layoutStore';
import { DEFAULT_PRODUCTIVITY_STATE } from '../../store/migrations';
import { formatLocalDateKey, getLast7DayKeys, shiftLocalDate } from './habitUtils';
import { HabitWidget } from './HabitWidget';

function resetStore() {
  useLayoutStore.setState({
    pages: [
      [
        { i: 'habit-compact', x: 0, y: 0, w: 2, h: 2, type: 'habit', data: { variant: 'default' } },
        { i: 'habit-wide', x: 2, y: 0, w: 4, h: 2, type: 'habit', data: { variant: 'wide' } },
      ],
    ],
    currentPage: 0,
    isEditMode: false,
    isProductivityOpen: false,
    productivity: {
      ...DEFAULT_PRODUCTIVITY_STATE,
      todos: [],
      habits: [],
      pomodoro: { ...DEFAULT_PRODUCTIVITY_STATE.pomodoro },
    },
  });
}

describe('HabitWidget', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 4, 15, 10, 0, 0));
    resetStore();
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('renders compact (2×2) and wide (4×2) variants and switches cleanly', () => {
    const compact = render(<HabitWidget id="habit-compact" />);
    expect(compact.getByTestId('habit-widget-compact')).toBeTruthy();
    expect(compact.getByTestId('habit-widget-empty')).toBeTruthy();
    expect(compact.getByTestId('habit-preset-喝水')).toBeTruthy();
    expect(compact.getByTestId('habit-preset-早睡')).toBeTruthy();
    compact.unmount();

    const wide = render(<HabitWidget id="habit-wide" />);
    expect(wide.getByTestId('habit-widget-wide')).toBeTruthy();

    act(() => {
      useLayoutStore.getState().changeVariant('habit-wide', 'default', 2, 2);
    });
    expect(wide.getByTestId('habit-widget-compact')).toBeTruthy();
  });

  it('adds habits via preset chips and inline form, toggles check-ins, and updates streak & 7-day dots', () => {
    const now = new Date(2026, 4, 15, 10, 0, 0);
    const todayKey = formatLocalDateKey(now);
    const yesterdayKey = formatLocalDateKey(shiftLocalDate(now, -1));
    const twoDaysAgoKey = formatLocalDateKey(shiftLocalDate(now, -2));

    const { getByTestId } = render(<HabitWidget id="habit-wide" />);

    // Click preset chip
    fireEvent.click(getByTestId('habit-preset-喝水'));
    let habits = useLayoutStore.getState().productivity.habits;
    expect(habits).toHaveLength(1);
    expect(habits[0].name).toBe('喝水');
    expect(habits[0].icon).toBe('💧');
    expect(getByTestId('habit-widget-progress').textContent).toBe('0/1');

    // Seed prior 2 days on first habit to verify streak continuity + 7-day dots
    act(() => {
      useLayoutStore.getState().toggleHabitCheckIn(habits[0].id, twoDaysAgoKey);
      useLayoutStore.getState().toggleHabitCheckIn(habits[0].id, yesterdayKey);
    });
    expect(getByTestId(`habit-streak-${habits[0].id}`).textContent).toContain('2天');

    // Toggle today's check-in by clicking the habit row
    fireEvent.click(getByTestId(`habit-row-${habits[0].id}`));
    expect(getByTestId('habit-widget-progress').textContent).toBe('1/1');
    expect(getByTestId(`habit-streak-${habits[0].id}`).textContent).toContain('3天');

    // Verify all 7 daily dots are rendered and reflect check-in dates
    const last7 = getLast7DayKeys(now);
    expect(last7).toHaveLength(7);
    for (const dayKey of last7) {
      const dot = getByTestId(`habit-dot-${habits[0].id}-${dayKey}`);
      const expected = [twoDaysAgoKey, yesterdayKey, todayKey].includes(dayKey) ? 'true' : 'false';
      expect(dot.getAttribute('data-checked')).toBe(expected);
    }

    // Add a custom habit via inline form
    const input = getByTestId('habit-widget-input') as HTMLInputElement;
    fireEvent.change(input, { target: { value: '冥想 10 分钟' } });
    fireEvent.submit(input.form!);
    expect(input.value).toBe('');

    habits = useLayoutStore.getState().productivity.habits;
    expect(habits).toHaveLength(2);
    expect(habits[1].name).toBe('冥想 10 分钟');
    expect(getByTestId('habit-widget-progress').textContent).toBe('1/2');
  });

  it('supports inline rename and delete in manage mode', () => {
    useLayoutStore.getState().addHabit('喝水', '💧');
    useLayoutStore.getState().addHabit('运动', '🏃');
    const [first, second] = useLayoutStore.getState().productivity.habits;

    const { getByTestId } = render(<HabitWidget id="habit-compact" />);

    fireEvent.click(getByTestId('habit-widget-manage-toggle'));
    const renameInput = getByTestId(`habit-rename-input-${first.id}`) as HTMLInputElement;
    fireEvent.change(renameInput, { target: { value: '每天喝8杯水' } });
    fireEvent.keyDown(renameInput, { key: 'Enter' });
    expect(useLayoutStore.getState().productivity.habits[0].name).toBe('每天喝8杯水');

    fireEvent.click(getByTestId(`habit-delete-${second.id}`));
    expect(useLayoutStore.getState().productivity.habits).toHaveLength(1);
    expect(useLayoutStore.getState().productivity.habits[0].id).toBe(first.id);
  });

  it('applies no-drag and stops pointer-down bubbling on interactive controls', () => {
    const parentMouseDown = vi.fn();
    const { getByTestId } = render(
      <div onMouseDown={parentMouseDown}>
        <HabitWidget id="habit-compact" />
      </div>,
    );

    const presetBtn = getByTestId('habit-preset-喝水');
    expect(presetBtn.className).toContain('no-drag');
    fireEvent.mouseDown(presetBtn);
    expect(parentMouseDown).not.toHaveBeenCalled();

    const input = getByTestId('habit-widget-input');
    expect(input.className).toContain('no-drag');
    fireEvent.mouseDown(input);
    expect(parentMouseDown).not.toHaveBeenCalled();

    fireEvent.click(presetBtn);
    const habit = useLayoutStore.getState().productivity.habits[0];
    const rowBtn = getByTestId(`habit-row-${habit.id}`);
    expect(rowBtn.className).toContain('no-drag');
    fireEvent.mouseDown(rowBtn);
    expect(parentMouseDown).not.toHaveBeenCalled();
  });

  it('renders full (4×4) variant with daily completion summary, containerType size, and responsive columns', () => {
    useLayoutStore.setState((state) => ({
      ...state,
      pages: [
        [
          ...state.pages[0],
          { i: 'habit-full', x: 6, y: 0, w: 4, h: 4, type: 'habit', data: { variant: 'full' } },
        ],
      ],
    }));
    useLayoutStore.getState().addHabit('喝水', '💧');
    const habit = useLayoutStore.getState().productivity.habits[0];

    const { getByTestId } = render(<HabitWidget id="habit-full" />);
    const root = getByTestId('habit-widget-full');
    expect(root.style.containerType).toBe('size');
    expect(getByTestId('habit-widget-full-summary').textContent).toContain('0%');

    const dots = getByTestId(`habit-dots-${habit.id}`);
    expect(dots.className).toContain('hidden');
    expect(dots.className).toContain('@[240px]:grid');

    fireEvent.click(getByTestId(`habit-row-${habit.id}`));
    expect(getByTestId('habit-widget-full-summary').textContent).toContain('100%');
  });
});
