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
  });
});
