// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render } from '@testing-library/react';
import { useLayoutStore } from '../../store/layoutStore';
import { TimeProgressWidget } from './TimeProgressWidget';

describe('TimeProgressWidget', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    // 2026-03-01 is a Sunday at 12:00:00 local time
    vi.setSystemTime(new Date(2026, 2, 1, 12, 0, 0, 0));

    useLayoutStore.setState((state) => ({
      ...state,
      pages: [
        [
          {
            i: 'tp-compact',
            x: 0,
            y: 0,
            w: 2,
            h: 2,
            type: 'time-progress',
            data: { variant: 'default' },
          },
          {
            i: 'tp-wide',
            x: 2,
            y: 0,
            w: 4,
            h: 2,
            type: 'time-progress',
            data: { variant: 'wide' },
          },
        ],
      ],
      currentPage: 0,
      widgets: {
        ...state.widgets,
        calendar: {
          ...state.widgets.calendar,
          weekStartsOn: 'monday',
        },
      },
    }));
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('renders compact (2×2) layout with four labeled progress bars and accessibility attributes', () => {
    const { getByTestId, queryByTestId, getAllByRole, getByText } = render(
      <TimeProgressWidget id="tp-compact" />,
    );

    expect(getByTestId('time-progress-compact')).toBeTruthy();
    expect(getByText('今日')).toBeTruthy();
    expect(getByText('本周')).toBeTruthy();
    expect(getByText('本月')).toBeTruthy();
    expect(getByText('今年')).toBeTruthy();

    expect(getByTestId('time-progress-percent-day').textContent).toBe('50%');
    expect(getByTestId('time-progress-percent-week').textContent).toBe('93%');
    expect(queryByTestId('time-progress-remaining-day')).toBeNull();

    const bars = getAllByRole('progressbar');
    expect(bars).toHaveLength(4);
    expect(bars[0].getAttribute('aria-label')).toBe('今日进度');
    expect(bars[0].getAttribute('aria-valuemin')).toBe('0');
    expect(bars[0].getAttribute('aria-valuemax')).toBe('100');
    expect(bars[0].getAttribute('aria-valuenow')).toBe('50');
    expect(bars[0].getAttribute('aria-valuetext')).toBe('50%');
  });

  it('renders wide (4×2) layout with remaining hours and days summaries', () => {
    const { getByTestId, getAllByRole } = render(<TimeProgressWidget id="tp-wide" />);

    expect(getByTestId('time-progress-wide')).toBeTruthy();
    expect(getByTestId('time-progress-remaining-day').textContent).toBe('剩余 12 小时');
    expect(getByTestId('time-progress-remaining-week').textContent).toBe('剩余 0 天');
    expect(getByTestId('time-progress-remaining-month').textContent).toBe('剩余 30 天');
    expect(getByTestId('time-progress-remaining-year').textContent).toBe('剩余 305 天');

    const bars = getAllByRole('progressbar');
    expect(bars).toHaveLength(4);
    expect(bars[0].getAttribute('aria-valuetext')).toBe('50%，剩余 12 小时');
  });

  it('reactively updates week progress when widgets.calendar.weekStartsOn changes', () => {
    const { getByTestId } = render(<TimeProgressWidget id="tp-wide" />);

    expect(getByTestId('time-progress-percent-week').textContent).toBe('93%');
    expect(getByTestId('time-progress-remaining-week').textContent).toBe('剩余 0 天');

    act(() => {
      useLayoutStore.setState((state) => ({
        ...state,
        widgets: {
          ...state.widgets,
          calendar: {
            ...state.widgets.calendar,
            weekStartsOn: 'sunday',
          },
        },
      }));
    });

    expect(getByTestId('time-progress-percent-week').textContent).toBe('7%');
    expect(getByTestId('time-progress-remaining-week').textContent).toBe('剩余 6 天');
  });

  it('refreshes via useNow(60_000) across minute boundaries', () => {
    // 11:59:00 -> day elapsed = 719/1440 = 49.93% (rounds to 50%), remaining = 13 hours
    vi.setSystemTime(new Date(2026, 2, 1, 11, 59, 0, 0));
    const { getByTestId } = render(<TimeProgressWidget id="tp-wide" />);
    expect(getByTestId('time-progress-remaining-day').textContent).toBe('剩余 13 小时');

    // Advance 1 minute to 12:00:00 -> remaining drops to 12 hours
    act(() => {
      vi.advanceTimersByTime(60_000);
    });

    expect(getByTestId('time-progress-remaining-day').textContent).toBe('剩余 12 小时');
  });

  it('sets containerType size on the outer wrapper in both compact and wide variants', () => {
    const compact = render(<TimeProgressWidget id="tp-compact" />);
    expect(compact.getByTestId('time-progress-compact').style.containerType).toBe('size');
    compact.unmount();

    const wide = render(<TimeProgressWidget id="tp-wide" />);
    expect(wide.getByTestId('time-progress-wide').style.containerType).toBe('size');
  });

  it('uses an --accent-anchored color-mix tonal ramp with zero indigo-* classes in compact and wide layouts', () => {
    for (const widgetId of ['tp-compact', 'tp-wide']) {
      cleanup();
      const { container, getAllByRole } = render(<TimeProgressWidget id={widgetId} />);

      expect(container.innerHTML).not.toMatch(/\bindigo-/);

      const bars = getAllByRole('progressbar');
      expect(bars).toHaveLength(4);

      const fillClasses = bars.map((bar) => {
        const fill = bar.firstElementChild as HTMLElement | null;
        expect(fill).not.toBeNull();
        expect(fill!.className).toContain('var(--accent)');
        expect(fill!.className).toContain('color-mix(');
        expect(fill!.className).not.toMatch(/\bindigo-/);
        return fill!.className;
      });

      expect(new Set(fillClasses).size).toBe(4);
    }
  });
});
