// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen } from '@testing-library/react';
import {
  DEFAULT_POMODORO_SETTINGS,
  DEFAULT_PRODUCTIVITY_STATE,
  useLayoutStore,
} from '../store/layoutStore';
import { useToastStore } from '../store/toastStore';
import * as pomodoroAudio from '../widgets/pomodoro/pomodoroAudio';
import { usePomodoroTicker } from './usePomodoroTicker';

const initialLayoutState = useLayoutStore.getState();

function resetStore(overrides: Partial<ReturnType<typeof useLayoutStore.getState>> = {}) {
  useLayoutStore.setState(
    {
      ...initialLayoutState,
      hasHydrated: true,
      widgets: {
        ...initialLayoutState.widgets,
        pomodoro: { ...DEFAULT_POMODORO_SETTINGS },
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

function clearToasts() {
  useToastStore.getState().toasts.forEach((item) => useToastStore.getState().remove(item.id));
  useToastStore.setState({ toasts: [] });
}

function TickerHarness() {
  const remainingMs = usePomodoroTicker();
  return <div data-testid="remaining-ms">{remainingMs}</div>;
}

const BASE_TIME = new Date(2026, 4, 15, 10, 0, 0).getTime();

describe('usePomodoroTicker', () => {
  let visibilityState: DocumentVisibilityState;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(BASE_TIME);
    visibilityState = 'visible';
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => visibilityState,
    });
    clearToasts();
    resetStore();
  });

  afterEach(() => {
    cleanup();
    clearToasts();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('skips reconciliation, interval setup, and toasts while hasHydrated is false', () => {
    const setIntervalSpy = vi.spyOn(window, 'setInterval');
    resetStore({
      hasHydrated: false,
      productivity: {
        ...DEFAULT_PRODUCTIVITY_STATE,
        pomodoro: {
          ...DEFAULT_PRODUCTIVITY_STATE.pomodoro,
          phase: 'focus',
          status: 'running',
          remainingMs: 10_000,
          endAt: BASE_TIME - 5_000,
        },
      },
    });

    render(<TickerHarness />);

    act(() => {
      vi.advanceTimersByTime(5_000);
      document.dispatchEvent(new Event('visibilitychange'));
    });

    expect(setIntervalSpy).not.toHaveBeenCalled();
    expect(useLayoutStore.getState().productivity.pomodoro.status).toBe('running');
    expect(useToastStore.getState().toasts).toEqual([]);
  });

  it('runs a 1-second interval only while status is running', () => {
    const setIntervalSpy = vi.spyOn(window, 'setInterval');

    // Idle: no interval created
    render(<TickerHarness />);
    expect(setIntervalSpy).not.toHaveBeenCalled();
    expect(screen.getByTestId('remaining-ms').textContent).toBe(String(25 * 60_000));

    // Paused: still no interval created
    act(() => {
      useLayoutStore.setState((state) => ({
        productivity: {
          ...state.productivity,
          pomodoro: {
            ...state.productivity.pomodoro,
            status: 'paused',
            remainingMs: 120_000,
            endAt: null,
          },
        },
      }));
    });
    expect(setIntervalSpy).not.toHaveBeenCalled();
    expect(screen.getByTestId('remaining-ms').textContent).toBe('120000');

    // Running: creates 1000ms interval and ticks remainingMs down every second
    act(() => {
      useLayoutStore.getState().startPomodoroTimer(BASE_TIME);
    });
    expect(setIntervalSpy).toHaveBeenCalledTimes(1);
    expect(setIntervalSpy).toHaveBeenCalledWith(expect.any(Function), 1000);

    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(screen.getByTestId('remaining-ms').textContent).toBe('119000');

    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(screen.getByTestId('remaining-ms').textContent).toBe('117000');
  });

  it('dispatches exact focus completion toast once when running focus timer expires', () => {
    resetStore({
      productivity: {
        ...DEFAULT_PRODUCTIVITY_STATE,
        pomodoro: {
          ...DEFAULT_PRODUCTIVITY_STATE.pomodoro,
          phase: 'focus',
          status: 'running',
          remainingMs: 2_000,
          endAt: BASE_TIME + 2_000,
        },
      },
    });

    render(<TickerHarness />);

    act(() => {
      vi.advanceTimersByTime(1_000);
    });
    expect(useToastStore.getState().toasts).toEqual([]);
    expect(useLayoutStore.getState().productivity.pomodoro.status).toBe('running');

    act(() => {
      vi.advanceTimersByTime(1_000);
    });
    expect(useLayoutStore.getState().productivity.pomodoro).toMatchObject({
      phase: 'shortBreak',
      status: 'idle',
      completedToday: 1,
    });
    expect(useToastStore.getState().toasts).toHaveLength(1);
    expect(useToastStore.getState().toasts[0]).toMatchObject({
      message: '专注完成，休息一下吧',
      tone: 'info',
    });

    // Additional time and visibilitychange events must not emit duplicate toasts
    act(() => {
      vi.advanceTimersByTime(2_000);
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(useToastStore.getState().toasts).toHaveLength(1);
  });

  it('dispatches exact break completion toast once for shortBreak and longBreak', () => {
    for (const phase of ['shortBreak', 'longBreak'] as const) {
      clearToasts();
      resetStore({
        productivity: {
          ...DEFAULT_PRODUCTIVITY_STATE,
          pomodoro: {
            ...DEFAULT_PRODUCTIVITY_STATE.pomodoro,
            phase,
            status: 'running',
            remainingMs: 1_000,
            endAt: Date.now() + 1_000,
          },
        },
      });

      const { unmount } = render(<TickerHarness />);

      act(() => {
        vi.advanceTimersByTime(1_000);
      });

      expect(useLayoutStore.getState().productivity.pomodoro).toMatchObject({
        phase: 'focus',
        status: 'idle',
      });
      expect(useToastStore.getState().toasts).toHaveLength(1);
      expect(useToastStore.getState().toasts[0]).toMatchObject({
        message: '休息结束，准备开始下一轮专注',
        tone: 'info',
      });

      act(() => {
        vi.advanceTimersByTime(1_000);
      });
      expect(useToastStore.getState().toasts).toHaveLength(1);

      unmount();
    }
  });

  it('reconciles on document visibilitychange to visible without duplicates', () => {
    resetStore({
      productivity: {
        ...DEFAULT_PRODUCTIVITY_STATE,
        pomodoro: {
          ...DEFAULT_PRODUCTIVITY_STATE.pomodoro,
          phase: 'focus',
          status: 'running',
          remainingMs: 60_000,
          endAt: BASE_TIME + 60_000,
        },
      },
    });

    render(<TickerHarness />);

    // Simulate background tab sleeping past endAt without firing intervals
    vi.setSystemTime(BASE_TIME + 90_000);
    visibilityState = 'hidden';
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(useLayoutStore.getState().productivity.pomodoro.status).toBe('running');
    expect(useToastStore.getState().toasts).toEqual([]);

    // Returning to visible triggers reconciliation and exactly one toast
    visibilityState = 'visible';
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(useLayoutStore.getState().productivity.pomodoro).toMatchObject({
      phase: 'shortBreak',
      status: 'idle',
      completedToday: 1,
    });
    expect(useToastStore.getState().toasts).toHaveLength(1);
    expect(useToastStore.getState().toasts[0].message).toBe('专注完成，休息一下吧');

    // Firing visibilitychange again does not duplicate the toast
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(useToastStore.getState().toasts).toHaveLength(1);
  });

  it('cleans up interval and visibilitychange listener on unmount', () => {
    const clearIntervalSpy = vi.spyOn(window, 'clearInterval');
    const removeListenerSpy = vi.spyOn(document, 'removeEventListener');

    resetStore({
      productivity: {
        ...DEFAULT_PRODUCTIVITY_STATE,
        pomodoro: {
          ...DEFAULT_PRODUCTIVITY_STATE.pomodoro,
          phase: 'focus',
          status: 'running',
          remainingMs: 5_000,
          endAt: BASE_TIME + 5_000,
        },
      },
    });

    const { unmount } = render(<TickerHarness />);
    unmount();

    expect(clearIntervalSpy).toHaveBeenCalled();
    expect(removeListenerSpy).toHaveBeenCalledWith('visibilitychange', expect.any(Function));

    // After unmount, advancing past endAt and firing visibilitychange must not reconcile or toast
    vi.setSystemTime(BASE_TIME + 10_000);
    act(() => {
      vi.advanceTimersByTime(10_000);
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(useLayoutStore.getState().productivity.pomodoro.status).toBe('running');
    expect(useToastStore.getState().toasts).toEqual([]);
  });

  it('plays completion chime with configured volume when soundEnabled is true and stays silent when false', () => {
    const chimeSpy = vi.spyOn(pomodoroAudio, 'playPomodoroChime').mockReturnValue(true);

    resetStore({
      widgets: {
        ...initialLayoutState.widgets,
        pomodoro: {
          ...DEFAULT_POMODORO_SETTINGS,
          soundEnabled: true,
          audioVolume: 75,
        },
      },
      productivity: {
        ...DEFAULT_PRODUCTIVITY_STATE,
        pomodoro: {
          ...DEFAULT_PRODUCTIVITY_STATE.pomodoro,
          phase: 'focus',
          status: 'running',
          remainingMs: 1_000,
          endAt: BASE_TIME + 1_000,
        },
      },
    });

    const first = render(<TickerHarness />);
    act(() => {
      vi.advanceTimersByTime(1_000);
    });
    expect(chimeSpy).toHaveBeenCalledTimes(1);
    expect(chimeSpy).toHaveBeenCalledWith('focus', 75);
    first.unmount();

    chimeSpy.mockClear();
    resetStore({
      widgets: {
        ...initialLayoutState.widgets,
        pomodoro: {
          ...DEFAULT_POMODORO_SETTINGS,
          soundEnabled: false,
          audioVolume: 75,
        },
      },
      productivity: {
        ...DEFAULT_PRODUCTIVITY_STATE,
        pomodoro: {
          ...DEFAULT_PRODUCTIVITY_STATE.pomodoro,
          phase: 'shortBreak',
          status: 'running',
          remainingMs: 1_000,
          endAt: Date.now() + 1_000,
        },
      },
    });

    render(<TickerHarness />);
    act(() => {
      vi.advanceTimersByTime(1_000);
    });
    expect(chimeSpy).not.toHaveBeenCalled();
  });
});
