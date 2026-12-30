// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/react';
import { DEFAULT_CALENDAR_SETTINGS, type CalendarSettings } from '../../store/migrations';
import { CompactCalendar } from './CompactCalendar';
import { MonthCalendar } from './MonthCalendar';

const makeSettings = (overrides: Partial<CalendarSettings> = {}): CalendarSettings => ({
  ...DEFAULT_CALENDAR_SETTINGS,
  ...overrides,
});

describe('CalendarWidget components', () => {
  afterEach(() => {
    cleanup();
  });

  describe('CompactCalendar (2×2)', () => {
    it('renders today date, lunar text, solar term, and holiday countdown', () => {
      const now = new Date(2026, 1, 4, 10, 0, 0); // 2026-02-04 立春, 11 days before 春节 (Feb 15)
      const { getByTestId } = render(<CompactCalendar now={now} settings={makeSettings()} />);

      expect(getByTestId('calendar-today-day').textContent).toBe('4');
      expect(getByTestId('calendar-today-lunar').textContent).toContain('腊月十七');
      expect(getByTestId('calendar-today-highlight').textContent).toBe('立春');
      expect(getByTestId('calendar-holiday-countdown').textContent).toBe('距春节还有 11 天');
    });

    it('renders statutory rest badge on holiday and respects showLunar/showHolidays toggles', () => {
      const now = new Date(2026, 1, 15, 10, 0, 0); // 春节 rest day
      const view = render(<CompactCalendar now={now} settings={makeSettings()} />);

      expect(view.getByTestId('calendar-today-badge').textContent).toBe('休');
      expect(view.getByTestId('calendar-holiday-countdown').textContent).toBe('春节假期中');

      view.rerender(
        <CompactCalendar
          now={now}
          settings={makeSettings({ showLunar: false, showHolidays: false })}
        />,
      );
      expect(view.queryByTestId('calendar-today-lunar')).toBeNull();
      expect(view.queryByTestId('calendar-today-badge')).toBeNull();
      expect(view.queryByTestId('calendar-holiday-countdown')).toBeNull();
    });
  });

  describe('MonthCalendar (4×2 & 4×4)', () => {
    it('navigates previous/next months and resets with 今天 button', () => {
      const now = new Date(2026, 1, 10, 10, 0, 0); // 2026年2月
      const { getByTestId, queryByTestId } = render(
        <MonthCalendar now={now} settings={makeSettings()} density="full" />,
      );

      expect(getByTestId('calendar-full')).toBeTruthy();
      expect(getByTestId('calendar-month-title').textContent).toBe('2026年2月');
      expect(queryByTestId('calendar-today-button')).toBeNull();

      // Step to next month (2026年3月)
      fireEvent.click(getByTestId('calendar-next-month'));
      expect(getByTestId('calendar-month-title').textContent).toBe('2026年3月');
      expect(getByTestId('calendar-today-button')).toBeTruthy();

      // Step two months back (2026年1月)
      fireEvent.click(getByTestId('calendar-prev-month'));
      fireEvent.click(getByTestId('calendar-prev-month'));
      expect(getByTestId('calendar-month-title').textContent).toBe('2026年1月');

      // Jump back to today
      fireEvent.click(getByTestId('calendar-today-button'));
      expect(getByTestId('calendar-month-title').textContent).toBe('2026年2月');
      expect(queryByTestId('calendar-today-button')).toBeNull();
    });

    it('renders 休/班 badges, weekday start preference, and compact 4×2 mode cleanly', () => {
      const now = new Date(2026, 1, 10, 10, 0, 0);
      const view = render(
        <MonthCalendar
          now={now}
          settings={makeSettings({ weekStartsOn: 'monday', showHolidays: true })}
          density="compact"
        />,
      );

      expect(view.getByTestId('calendar-month')).toBeTruthy();
      expect(view.getByTestId('calendar-weekday-row').textContent).toBe('一二三四五六日');
      expect(view.getByTestId('calendar-badge-2026-02-14').textContent).toBe('班');
      expect(view.getByTestId('calendar-badge-2026-02-15').textContent).toBe('休');

      // Switch to Sunday-first and hide holiday badges
      view.rerender(
        <MonthCalendar
          now={now}
          settings={makeSettings({ weekStartsOn: 'sunday', showHolidays: false })}
          density="compact"
        />,
      );
      expect(view.getByTestId('calendar-weekday-row').textContent).toBe('日一二三四五六');
      expect(view.queryByTestId('calendar-badge-2026-02-15')).toBeNull();
    });

    it('stacks day+badge on top and full-width lunar label below in 4×2 compact mode with legible dark out-of-month contrast', () => {
      const now = new Date(2026, 0, 10, 10, 0, 0); // 2026年1月 (includes 元旦 on Jan 1 with 休 badge and out-of-month dates)
      const view = render(
        <MonthCalendar
          now={now}
          settings={makeSettings({ showLunar: true, showHolidays: true })}
          density="compact"
        />,
      );

      const jan1Cell = view.container.querySelector('[data-calendar-date="2026-01-01"]') as HTMLElement;
      expect(jan1Cell).toBeTruthy();
      expect(jan1Cell.className).toContain('flex-col');
      expect(jan1Cell.className).toContain('items-center');
      expect(jan1Cell.className).toContain('justify-center');
      expect(jan1Cell.className).not.toContain('flex-row');

      // Top line contains day number + 休 badge; second line is full-width sub-label
      const topRow = jan1Cell.firstElementChild as HTMLElement;
      expect(topRow.textContent).toContain('1');
      expect(topRow.querySelector('[data-testid="calendar-badge-2026-01-01"]')?.textContent).toBe('休');

      const subLabel = jan1Cell.querySelector('[data-calendar-sublabel="true"]') as HTMLElement;
      expect(subLabel).toBeTruthy();
      expect(subLabel.textContent).toBe('元旦');
      expect(subLabel.className).toContain('w-full');

      // Out-of-month cell (e.g. 2025-12-29) uses raised dark contrast tokens
      const outOfMonthCell = view.container.querySelector('[data-calendar-date="2025-12-29"]') as HTMLElement;
      expect(outOfMonthCell).toBeTruthy();
      expect(outOfMonthCell.className).toContain('dark:text-zinc-400/75');
      expect(outOfMonthCell.className).not.toContain('dark:text-zinc-500/50');
      const outSubLabel = outOfMonthCell.querySelector('[data-calendar-sublabel="true"]') as HTMLElement;
      expect(outSubLabel.className).toContain('dark:text-zinc-400/65');
      expect(outSubLabel.className).not.toContain('dark:text-zinc-500/40');

      // Disabling showLunar removes sub-label cleanly without leaving empty rows
      view.rerender(
        <MonthCalendar
          now={now}
          settings={makeSettings({ showLunar: false, showHolidays: true })}
          density="compact"
        />,
      );
      const jan1WithoutLunar = view.container.querySelector('[data-calendar-date="2026-01-01"]') as HTMLElement;
      expect(jan1WithoutLunar.querySelector('[data-calendar-sublabel="true"]')).toBeNull();
      expect(jan1WithoutLunar.children).toHaveLength(1);
    });
  });
});
