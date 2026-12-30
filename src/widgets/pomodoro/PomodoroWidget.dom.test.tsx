// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { useLayoutStore } from '../../store/layoutStore';
import { DEFAULT_POMODORO_SETTINGS, DEFAULT_PRODUCTIVITY_STATE } from '../../store/migrations';
import { PRODUCTIVITY_TAB_EVENT } from '../../components/productivityNavigation';
import { PomodoroWidget } from './PomodoroWidget';

function resetStore() {
  useLayoutStore.setState({
    hasHydrated: true,
    pages: [
      [
        { i: 'pomo-compact', x: 0, y: 0, w: 2, h: 2, type: 'pomodoro', data: { variant: 'default' } },
        { i: 'pomo-wide', x: 2, y: 0, w: 4, h: 2, type: 'pomodoro', data: { variant: 'wide' } },
      ],
    ],
    currentPage: 0,
    isEditMode: false,
    isProductivityOpen: false,
    widgets: {
      ...useLayoutStore.getState().widgets,
      pomodoro: { ...DEFAULT_POMODORO_SETTINGS, calmMode: false },
    },
    productivity: {
      ...DEFAULT_PRODUCTIVITY_STATE,
      dailyFocus: '',
      pomodoro: {
        ...DEFAULT_PRODUCTIVITY_STATE.pomodoro,
        completedToday: 3,
        completedDate: '2099-01-01',
      },
    },
  });
}

describe('PomodoroWidget', () => {
  beforeEach(() => {
    resetStore();
  });

  afterEach(() => {
    cleanup();
  });

  it('renders countdown, phase badge, and controls in 2×2 and 4×2 (with completed count)', () => {
    const compact = render(<PomodoroWidget id="pomo-compact" />);
    expect(compact.getByTestId('pomodoro-widget-compact')).toBeTruthy();
    expect(compact.getByTestId('pomodoro-widget-phase').textContent).toBe('专注');
    expect(compact.getByTestId('pomodoro-widget-display').textContent).toBe('25:00');
    expect(compact.queryByTestId('pomodoro-widget-completed')).toBeNull();
    compact.unmount();

    const wide = render(<PomodoroWidget id="pomo-wide" />);
    expect(wide.getByTestId('pomodoro-widget-wide')).toBeTruthy();
    expect(wide.getByTestId('pomodoro-widget-completed').textContent).toContain('今日完成');

    act(() => {
      useLayoutStore.getState().switchPomodoroPhase('shortBreak');
    });
    expect(wide.getByTestId('pomodoro-widget-phase').textContent).toBe('短休');
    expect(wide.getByTestId('pomodoro-widget-display').textContent).toBe('05:00');
  });

  it('starts, pauses, and resets the shared Pomodoro timer in layoutStore', () => {
    const { getByTestId } = render(<PomodoroWidget id="pomo-compact" />);

    fireEvent.click(getByTestId('pomodoro-widget-toggle'));
    expect(useLayoutStore.getState().productivity.pomodoro.status).toBe('running');
    expect(getByTestId('pomodoro-widget-toggle').textContent).toContain('暂停');

    fireEvent.click(getByTestId('pomodoro-widget-toggle'));
    expect(useLayoutStore.getState().productivity.pomodoro.status).toBe('paused');
    expect(getByTestId('pomodoro-widget-toggle').textContent).toContain('继续');

    fireEvent.click(getByTestId('pomodoro-widget-reset'));
    expect(useLayoutStore.getState().productivity.pomodoro.status).toBe('idle');
    expect(getByTestId('pomodoro-widget-toggle').textContent).toContain('开始');
  });

  it('opens the pomodoro tab in ProductivityDrawer and stops pointer-down bubbling', () => {
    const tabListener = vi.fn();
    window.addEventListener(PRODUCTIVITY_TAB_EVENT, tabListener);

    const parentMouseDown = vi.fn();
    const { getByTestId } = render(
      <div onMouseDown={parentMouseDown}>
        <PomodoroWidget id="pomo-compact" />
      </div>,
    );

    const toggleBtn = getByTestId('pomodoro-widget-toggle');
    expect(toggleBtn.className).toContain('no-drag');
    fireEvent.mouseDown(toggleBtn);
    expect(parentMouseDown).not.toHaveBeenCalled();

    const openBtn = getByTestId('pomodoro-widget-open-drawer');
    expect(openBtn.className).toContain('no-drag');
    fireEvent.mouseDown(openBtn);
    expect(parentMouseDown).not.toHaveBeenCalled();

    fireEvent.click(openBtn);
    expect(useLayoutStore.getState().isProductivityOpen).toBe(true);
    expect(tabListener).toHaveBeenCalledTimes(1);
    expect((tabListener.mock.calls[0][0] as CustomEvent).detail).toBe('pomodoro');

    window.removeEventListener(PRODUCTIVITY_TAB_EVENT, tabListener);
  });

  it('enables containerType size and keeps toggle buttons single-line with responsive wide badge', () => {
    const compact = render(<PomodoroWidget id="pomo-compact" />);
    expect(compact.getByTestId('pomodoro-widget-compact').style.containerType).toBe('size');
    expect(compact.getByTestId('pomodoro-widget-toggle').className).toContain('whitespace-nowrap');
    compact.unmount();

    const wide = render(<PomodoroWidget id="pomo-wide" />);
    expect(wide.getByTestId('pomodoro-widget-wide').style.containerType).toBe('size');
    expect(wide.getByTestId('pomodoro-widget-toggle').className).toContain('whitespace-nowrap');
    expect(wide.getByTestId('pomodoro-widget-completed').className).toContain('whitespace-nowrap');
  });
});
