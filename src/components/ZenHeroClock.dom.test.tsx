// @vitest-environment jsdom
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import {
  DEFAULT_PRODUCTIVITY_STATE,
  DEFAULT_WIDGET_SETTINGS,
  useLayoutStore,
} from '../store/layoutStore';
import { useToastStore } from '../store/toastStore';
import { formatDate, lunarText, weekdayShort } from '../widgets/clock/clockText';
import { resolveClockTypography } from '../widgets/clock/clockTypography';
import { formatQuoteCopyText, getDailyQuote } from '../widgets/clock/dailyQuotes';

const reducedMotionMock = vi.fn<() => boolean>(() => false);
const motionDivPropsSpy = vi.fn();

vi.mock('framer-motion', () => ({
  AnimatePresence: ({ children }: { children?: ReactNode }) => <>{children}</>,
  motion: {
    div: ({
      children,
      initial,
      animate,
      exit,
      transition,
      className,
    }: {
      children?: ReactNode;
      initial?: unknown;
      animate?: unknown;
      exit?: unknown;
      transition?: unknown;
      className?: string;
    }) => {
      motionDivPropsSpy({ initial, animate, exit, transition, className });
      return (
        <div data-testid="zen-hero-clock-motion" className={className}>
          {children}
        </div>
      );
    },
  },
  useReducedMotion: () => reducedMotionMock(),
}));

import { ZenHeroClock } from './ZenHeroClock';

const initialLayoutState = useLayoutStore.getState();

function resetStore(clockOverrides: Partial<typeof DEFAULT_WIDGET_SETTINGS.clock> = {}) {
  useLayoutStore.setState(
    {
      ...initialLayoutState,
      hasHydrated: true,
      widgets: {
        ...DEFAULT_WIDGET_SETTINGS,
        clock: {
          ...DEFAULT_WIDGET_SETTINGS.clock,
          ...clockOverrides,
        },
        weather: { ...DEFAULT_WIDGET_SETTINGS.weather },
        search: { ...DEFAULT_WIDGET_SETTINGS.search },
        calendar: { ...DEFAULT_WIDGET_SETTINGS.calendar },
        pomodoro: { ...DEFAULT_WIDGET_SETTINGS.pomodoro },
      },
      productivity: {
        ...DEFAULT_PRODUCTIVITY_STATE,
        todos: [],
        pomodoro: { ...DEFAULT_PRODUCTIVITY_STATE.pomodoro },
      },
    },
    true,
  );
}

describe('ZenHeroClock', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 10, 16, 15, 4, 5));
    reducedMotionMock.mockReset();
    reducedMotionMock.mockReturnValue(false);
    motionDivPropsSpy.mockClear();
    useToastStore.setState({ toasts: [] });
    resetStore();
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('mounts and unmounts when the visible prop changes', () => {
    const { rerender } = render(<ZenHeroClock visible={false} />);
    expect(screen.queryByTestId('zen-hero-clock')).toBeNull();

    rerender(<ZenHeroClock visible={true} />);
    expect(screen.getByTestId('zen-hero-clock')).toBeTruthy();

    rerender(<ZenHeroClock visible={false} />);
    expect(screen.queryByTestId('zen-hero-clock')).toBeNull();
  });

  it('formats 24-hour and 12-hour time with meridiem rendering', () => {
    resetStore({ hour24: true, showSeconds: false, showLunar: false });
    render(<ZenHeroClock visible={true} />);

    expect(screen.getByText('15:04')).toBeTruthy();
    expect(screen.queryByText('上午')).toBeNull();
    expect(screen.queryByText('下午')).toBeNull();

    act(() => {
      useLayoutStore.getState().setWidgetSettings({ clock: { hour24: false } });
    });

    expect(screen.getByText('3:04')).toBeTruthy();
    expect(screen.getByText('下午')).toBeTruthy();

    // Advance to morning (09:04:05 next day) to verify 上午
    act(() => {
      vi.setSystemTime(new Date(2026, 10, 17, 9, 4, 5));
      vi.advanceTimersByTime(60_000);
    });

    expect(screen.getByText('9:05')).toBeTruthy();
    expect(screen.getByText('上午')).toBeTruthy();
  });

  it('toggles showSeconds and switches tick interval between 1000ms and 60000ms', () => {
    vi.setSystemTime(new Date(2026, 10, 16, 15, 4, 0, 0));
    const setTimeoutSpy = vi.spyOn(window, 'setTimeout');
    resetStore({ hour24: true, showSeconds: true, showLunar: false });

    render(<ZenHeroClock visible={true} />);
    expect(screen.getByText('15:04')).toBeTruthy();
    expect(screen.getByText('00')).toBeTruthy();
    expect(setTimeoutSpy).toHaveBeenLastCalledWith(expect.any(Function), 1000);

    // With showSeconds=true, advances every 1000ms
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(screen.getByText('01')).toBeTruthy();
    expect(setTimeoutSpy).toHaveBeenLastCalledWith(expect.any(Function), 1000);

    // Switching showSeconds=false hides seconds and switches interval to 60000ms
    act(() => {
      useLayoutStore.getState().setWidgetSettings({ clock: { showSeconds: false } });
    });
    expect(screen.queryByText('01')).toBeNull();
    // At 15:04:01, next 60_000ms boundary is 59_000ms away
    expect(setTimeoutSpy).toHaveBeenLastCalledWith(expect.any(Function), 59_000);

    // Advancing 1000ms does not trigger a minute change (still 15:04)
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(screen.getByText('15:04')).toBeTruthy();

    // Advancing to the next minute boundary (58_000ms remaining in minute 15:04) updates the clock and schedules 60_000ms
    act(() => {
      vi.advanceTimersByTime(58_000);
    });
    expect(screen.getByText('15:05')).toBeTruthy();
    expect(setTimeoutSpy).toHaveBeenLastCalledWith(expect.any(Function), 60_000);

    // Switching showSeconds=true again immediately restores seconds and 1000ms ticks
    act(() => {
      useLayoutStore.getState().setWidgetSettings({ clock: { showSeconds: true } });
    });
    expect(screen.getByText('00')).toBeTruthy();
    expect(setTimeoutSpy).toHaveBeenLastCalledWith(expect.any(Function), 1000);

    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(screen.getByText('01')).toBeTruthy();
  });

  it('conditionally renders lunar date based on showLunar alongside date and weekday', () => {
    const fixedDate = new Date(2026, 10, 16, 15, 4, 5);
    const expectedDateRow = `${formatDate(fixedDate)} ${weekdayShort(fixedDate)}`;
    const expectedLunar = lunarText(fixedDate);
    expect(expectedLunar).toBeTruthy();

    resetStore({ showLunar: true });
    render(<ZenHeroClock visible={true} />);

    expect(screen.getByText(expectedDateRow)).toBeTruthy();
    expect(screen.getByText(expectedLunar!)).toBeTruthy();

    act(() => {
      useLayoutStore.getState().setWidgetSettings({ clock: { showLunar: false } });
    });

    expect(screen.getByText(expectedDateRow)).toBeTruthy();
    expect(screen.queryByText(expectedLunar!)).toBeNull();
  });

  it('uses zero-duration transition and static scale when prefers-reduced-motion is enabled', () => {
    reducedMotionMock.mockReturnValue(false);
    const { rerender } = render(<ZenHeroClock visible={true} />);

    expect(motionDivPropsSpy).toHaveBeenLastCalledWith(
      expect.objectContaining({
        initial: { opacity: 0, scale: 0.985 },
        animate: { opacity: 1, scale: 1 },
        exit: { opacity: 0, scale: 0.985 },
        transition: { duration: 0.25, ease: 'easeOut' },
      }),
    );

    reducedMotionMock.mockReturnValue(true);
    rerender(<ZenHeroClock visible={true} />);

    expect(motionDivPropsSpy).toHaveBeenLastCalledWith(
      expect.objectContaining({
        initial: { opacity: 0, scale: 1 },
        animate: { opacity: 1, scale: 1 },
        exit: { opacity: 0, scale: 1 },
        transition: { duration: 0, ease: 'easeOut' },
      }),
    );
  });

  it('stays minimal when pomodoro is idle and dailyFocus is empty, and shows dailyFocus or active Pomodoro countdown when present', () => {
    render(<ZenHeroClock visible={true} />);
    expect(screen.queryByTestId('zen-hero-focus-subtitle')).toBeNull();
    expect(screen.getByTestId('zen-hero-clock').className).toContain('pointer-events-none');

    // Setting dailyFocus while Pomodoro is idle shows dailyFocus subtitle
    act(() => {
      useLayoutStore.getState().setDailyFocus('整理季度复盘文档');
    });
    const dailySubtitle = screen.getByTestId('zen-hero-focus-subtitle');
    expect(dailySubtitle.className).toContain('pointer-events-none');
    expect(dailySubtitle.className).toContain('bg-white/65');
    expect(dailySubtitle.className).toContain('border-black/15');
    expect(dailySubtitle.className).toContain('dark:bg-black/25');
    expect(dailySubtitle.className).toContain('dark:border-white/25');
    expect(dailySubtitle.className).not.toContain('bg-black/20');
    expect(screen.getByTestId('zen-hero-daily-focus').textContent).toBe('整理季度复盘文档');

    // Starting Pomodoro shows countdown + focus label (inherited from dailyFocus)
    act(() => {
      useLayoutStore.getState().startPomodoroTimer(Date.now());
    });
    expect(screen.getByTestId('zen-hero-pomodoro-countdown').textContent).toContain('专注 25m');
    expect(screen.getByTestId('zen-hero-focus-label').textContent).toBe('整理季度复盘文档');

    // Pausing Pomodoro shows paused status
    act(() => {
      useLayoutStore.getState().pausePomodoroTimer(Date.now());
    });
    expect(screen.getByTestId('zen-hero-pomodoro-countdown').textContent).toContain('专注已暂停 25m');
  });

  it('hides greeting and quote by default and renders greeting, cycling quote, copy toast, and custom motto when enabled', async () => {
    const fixedDate = new Date(2026, 10, 16, 15, 4, 5);
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });

    render(<ZenHeroClock visible={true} />);
    expect(screen.queryByTestId('zen-hero-greeting')).toBeNull();
    expect(screen.queryByTestId('zen-hero-quote')).toBeNull();

    act(() => {
      useLayoutStore.getState().setWidgetSettings({
        clock: { showGreeting: true, greetingName: '林深', showQuote: true },
      });
    });

    expect(screen.getByTestId('zen-hero-greeting').textContent).toBe('下午好，林深');
    expect(screen.getByTestId('zen-hero-clock').className).toContain('pointer-events-none');
    expect(screen.getByTestId('zen-hero-quote').className).toContain('pointer-events-auto');

    const firstQuote = getDailyQuote(fixedDate, 0);
    const secondQuote = getDailyQuote(fixedDate, 1);
    expect(screen.getByTestId('zen-hero-quote-text').textContent).toContain(firstQuote.text);

    // Cycle to next quote offline
    fireEvent.click(screen.getByTestId('zen-quote-next'));
    expect(screen.getByTestId('zen-hero-quote-text').textContent).toContain(secondQuote.text);

    // Copy quote to clipboard and emit toast
    await act(async () => {
      fireEvent.click(screen.getByTestId('zen-quote-copy'));
      await Promise.resolve();
    });
    expect(writeText).toHaveBeenCalledWith(formatQuoteCopyText(secondQuote));
    expect(useToastStore.getState().toasts.at(-1)?.message).toBe('已复制一言');

    // Setting custom motto overrides daily quote and hides cycle button
    act(() => {
      useLayoutStore.getState().setWidgetSettings({
        clock: { customMotto: '慢慢来，比较快' },
      });
    });
    expect(screen.getByTestId('zen-hero-quote-text').textContent).toBe('慢慢来，比较快');
    expect(screen.queryByTestId('zen-quote-next')).toBeNull();

    await act(async () => {
      fireEvent.click(screen.getByTestId('zen-quote-copy'));
      await Promise.resolve();
    });
    expect(writeText).toHaveBeenLastCalledWith('慢慢来，比较快');
    expect(useToastStore.getState().toasts.at(-1)?.message).toBe('已复制座右铭');

    // Clearing custom motto immediately restores daily quote
    act(() => {
      useLayoutStore.getState().setWidgetSettings({
        clock: { customMotto: '' },
      });
    });
    expect(screen.getByTestId('zen-quote-next')).toBeTruthy();
    expect(screen.getByTestId('zen-hero-quote-text').textContent).toContain(secondQuote.text);
  });

  it('applies --clock-font-family and --clock-font-weight and updates live when clock typography changes', () => {
    render(<ZenHeroClock visible={true} />);

    const root = screen.getByTestId('zen-hero-clock');
    const timeRow = screen.getByTestId('zen-hero-time');
    expect(root.style.getPropertyValue('--clock-font-family')).toBe(
      resolveClockTypography({ fontStyle: 'sans', fontWeight: 'thin' }).fontFamily,
    );
    expect(root.style.getPropertyValue('--clock-font-weight')).toBe('250');
    expect(timeRow.style.fontFamily).toBe('var(--clock-font-family)');
    expect(timeRow.style.fontWeight).toBe('var(--clock-font-weight)');
    expect(timeRow.style.fontVariantNumeric).toBe('tabular-nums');

    act(() => {
      useLayoutStore.getState().setWidgetSettings({
        clock: { fontStyle: 'rounded', fontWeight: 'bold' },
      });
    });

    expect(root.style.getPropertyValue('--clock-font-family')).toBe(
      resolveClockTypography({ fontStyle: 'rounded', fontWeight: 'bold' }).fontFamily,
    );
    expect(root.style.getPropertyValue('--clock-font-weight')).toBe('600');
  });
});
