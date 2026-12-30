// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, renderHook } from '@testing-library/react';
import { useLayoutStore } from '../store/layoutStore';
import { ClockWidget } from './clock/ClockWidget';
import { useNow } from './useNow';

const START = new Date(2026, 10, 16, 12, 0, 15, 250);

function setVisibilityState(state: DocumentVisibilityState) {
  Object.defineProperty(document, 'visibilityState', {
    configurable: true,
    value: state,
  });
}

function dispatchVisibilityChange(state: DocumentVisibilityState) {
  setVisibilityState(state);
  act(() => {
    document.dispatchEvent(new Event('visibilitychange'));
  });
}

const advance = (ms: number) => {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
};

describe('useNow', () => {
  const initialState = useLayoutStore.getState();

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(START);
    setVisibilityState('visible');
  });

  afterEach(() => {
    cleanup();
    useLayoutStore.setState({
      pages: initialState.pages,
      widgets: initialState.widgets,
    });
    setVisibilityState('visible');
    vi.useRealTimers();
  });

  it('aligns 60_000 ms ticks to whole minute boundaries', () => {
    const { result, unmount } = renderHook(() => useNow(60_000));

    expect(result.current.getTime()).toBe(START.getTime());
    expect(vi.getTimerCount()).toBe(1);

    // 44_750 ms from 12:00:15.250 reaches 12:01:00.000
    advance(44_749);
    expect(result.current.getTime()).toBe(START.getTime());

    advance(1);
    expect(result.current.getTime()).toBe(new Date(2026, 10, 16, 12, 1, 0, 0).getTime());

    advance(59_999);
    expect(result.current.getTime()).toBe(new Date(2026, 10, 16, 12, 1, 0, 0).getTime());

    advance(1);
    expect(result.current.getTime()).toBe(new Date(2026, 10, 16, 12, 2, 0, 0).getTime());

    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('pauses active timers when hidden and syncs immediately when visible again', () => {
    const { result, unmount } = renderHook(() => useNow(1000));

    expect(vi.getTimerCount()).toBe(1);

    dispatchVisibilityChange('hidden');
    expect(vi.getTimerCount()).toBe(0);

    advance(15_000);
    expect(result.current.getTime()).toBe(START.getTime());
    expect(vi.getTimerCount()).toBe(0);

    dispatchVisibilityChange('visible');
    expect(result.current.getTime()).toBe(START.getTime() + 15_000);
    expect(vi.getTimerCount()).toBe(1);

    // Next 1s boundary from .250 is +750 ms
    advance(750);
    expect(result.current.getTime()).toBe(START.getTime() + 15_750);

    unmount();
  });

  it('skips initial timeout scheduling when mounted on a hidden tab', () => {
    setVisibilityState('hidden');

    const { result, unmount } = renderHook(() => useNow(60_000));

    expect(vi.getTimerCount()).toBe(0);

    advance(120_000);
    expect(result.current.getTime()).toBe(START.getTime());
    expect(vi.getTimerCount()).toBe(0);

    dispatchVisibilityChange('visible');
    expect(result.current.getTime()).toBe(START.getTime() + 120_000);
    expect(vi.getTimerCount()).toBe(1);

    unmount();
  });

  it('refreshes now immediately when intervalMs changes on a visible tab', () => {
    const { result, rerender, unmount } = renderHook(
      ({ intervalMs }) => useNow(intervalMs),
      { initialProps: { intervalMs: 60_000 } },
    );

    advance(15_000);
    expect(result.current.getTime()).toBe(START.getTime());

    rerender({ intervalMs: 1000 });
    expect(result.current.getTime()).toBe(START.getTime() + 15_000);

    advance(750);
    expect(result.current.getTime()).toBe(START.getTime() + 15_750);

    unmount();
  });

  it('ClockWidget switches between minute and second cadence by variant and showSeconds', () => {
    const setTimeoutSpy = vi.spyOn(window, 'setTimeout');

    useLayoutStore.setState((state) => ({
      pages: [
        [
          {
            i: 'clock-1',
            x: 0,
            y: 0,
            w: 2,
            h: 2,
            type: 'widget',
            data: { widgetType: 'clock', variant: 'default' },
          },
        ],
      ],
      widgets: {
        ...state.widgets,
        clock: { ...state.widgets.clock, hour24: true, showSeconds: false, showLunar: true },
      },
    }));

    const view = render(<ClockWidget id="clock-1" />);
    expect(view.getByTestId('clock-minimal').textContent).toContain('12:00');
    // Scheduled for the minute boundary (44_750 ms), not 1s (750 ms)
    expect(setTimeoutSpy).toHaveBeenCalledWith(expect.any(Function), 44_750);

    // Advance 15s (to 12:00:30.250): no minute tick yet
    advance(15_000);
    expect(view.getByTestId('clock-minimal').textContent).toContain('12:00');

    // Enable showSeconds: refreshes immediately to :30 and schedules 1s ticks (750 ms)
    setTimeoutSpy.mockClear();
    act(() => {
      useLayoutStore.setState((state) => ({
        widgets: {
          ...state.widgets,
          clock: { ...state.widgets.clock, showSeconds: true },
        },
      }));
    });
    expect(view.getByTestId('clock-minimal').textContent).toContain('12:0030');
    expect(setTimeoutSpy).toHaveBeenCalledWith(expect.any(Function), 750);

    advance(750);
    expect(view.getByTestId('clock-minimal').textContent).toContain('12:0031');

    // Switch to analog with showSeconds: true -> keeps 1s ticks (second hand advances 31s -> 32s)
    act(() => {
      useLayoutStore.setState((state) => ({
        pages: [
          [
            {
              i: 'clock-1',
              x: 0,
              y: 0,
              w: 2,
              h: 2,
              type: 'widget',
              data: { widgetType: 'clock', variant: 'analog' },
            },
          ],
        ],
        widgets: {
          ...state.widgets,
          clock: { ...state.widgets.clock, showSeconds: true },
        },
      }));
    });
    const analog = view.getByTestId('clock-analog');
    expect(analog.innerHTML).toContain('rotate(186deg)');

    advance(1000);
    expect(analog.innerHTML).toContain('rotate(192deg)');

    // Disable showSeconds on analog -> hides second hand and switches to minute alignment (28_000 ms to 12:01:00)
    setTimeoutSpy.mockClear();
    act(() => {
      useLayoutStore.setState((state) => ({
        widgets: {
          ...state.widgets,
          clock: { ...state.widgets.clock, showSeconds: false },
        },
      }));
    });
    expect(analog.querySelector('[data-hand="second"]')).toBeNull();
    expect(setTimeoutSpy).toHaveBeenCalledWith(expect.any(Function), 28_000);

    // Switch to wide with showSeconds: false -> keeps the existing minute-aligned timer (28_000 ms to 12:01:00)
    act(() => {
      useLayoutStore.setState({
        pages: [
          [
            {
              i: 'clock-1',
              x: 0,
              y: 0,
              w: 4,
              h: 2,
              type: 'widget',
              data: { widgetType: 'clock', variant: 'wide' },
            },
          ],
        ],
      });
    });
    expect(view.getByTestId('clock-wide').textContent).toContain('12:00');

    advance(27_999);
    expect(view.getByTestId('clock-wide').textContent).toContain('12:00');

    advance(1);
    expect(view.getByTestId('clock-wide').textContent).toContain('12:01');

    view.unmount();
    setTimeoutSpy.mockRestore();
  });

  it('aligns default 1000 ms ticks to whole seconds and calls clearTimeout on unmount and interval change', () => {
    const clearTimeoutSpy = vi.spyOn(window, 'clearTimeout');
    try {
      const { result, rerender, unmount } = renderHook(
        ({ intervalMs }: { intervalMs?: number }) => useNow(intervalMs),
        { initialProps: { intervalMs: undefined as number | undefined } },
      );

      expect(result.current.getTime()).toBe(START.getTime());

      // From .250, next whole second is +750 ms
      advance(749);
      expect(result.current.getTime()).toBe(START.getTime());

      advance(1);
      expect(result.current.getTime()).toBe(new Date(2026, 10, 16, 12, 0, 16, 0).getTime());

      // Changing intervalMs clears the pending timeout before scheduling the new one
      clearTimeoutSpy.mockClear();
      rerender({ intervalMs: 5000 });
      expect(clearTimeoutSpy).toHaveBeenCalledTimes(1);

      // Unmounting clears the active timeout and leaves zero timers
      clearTimeoutSpy.mockClear();
      unmount();
      expect(clearTimeoutSpy).toHaveBeenCalledTimes(1);
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      clearTimeoutSpy.mockRestore();
    }
  });

  it('does not refresh now or schedule timers when intervalMs changes while hidden', () => {
    setVisibilityState('hidden');

    const { result, rerender, unmount } = renderHook(
      ({ intervalMs }) => useNow(intervalMs),
      { initialProps: { intervalMs: 60_000 } },
    );

    advance(10_000);
    rerender({ intervalMs: 1000 });

    expect(result.current.getTime()).toBe(START.getTime());
    expect(vi.getTimerCount()).toBe(0);

    unmount();
  });
});
