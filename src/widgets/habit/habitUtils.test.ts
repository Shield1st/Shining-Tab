import { describe, expect, it } from 'vitest';
import {
  computeBestStreak,
  computeCurrentStreak,
  formatLocalDateKey,
  getLast7DayKeys,
  getWeekdayShortLabel,
  isValidDateKey,
  parseLocalDateKey,
  pruneOldCheckIns,
  shiftLocalDate,
} from './habitUtils';

describe('habitUtils', () => {
  describe('local date formatting and parsing', () => {
    it('formats local calendar dates without UTC off-by-one shifts', () => {
      // Early local morning (00:30) and late night (23:59) always stay on local calendar day
      expect(formatLocalDateKey(new Date(2026, 0, 1, 0, 30, 0))).toBe('2026-01-01');
      expect(formatLocalDateKey(new Date(2026, 11, 31, 23, 59, 59))).toBe('2026-12-31');
      expect(formatLocalDateKey(new Date(2024, 1, 29, 12, 0, 0))).toBe('2024-02-29');
    });

    it('validates real calendar dates including leap years and rejects impossible dates', () => {
      expect(isValidDateKey('2024-02-29')).toBe(true);
      expect(isValidDateKey('2028-02-29')).toBe(true);
      expect(isValidDateKey('2026-02-29')).toBe(false);
      expect(isValidDateKey('2026-02-30')).toBe(false);
      expect(isValidDateKey('2026-04-31')).toBe(false);
      expect(isValidDateKey('2026-13-01')).toBe(false);
      expect(isValidDateKey('2026-00-10')).toBe(false);
      expect(isValidDateKey('2026-1-1')).toBe(false);
      expect(isValidDateKey('not-a-date')).toBe(false);

      const parsed = parseLocalDateKey('2024-02-29');
      expect(parsed).not.toBeNull();
      expect(parsed?.getFullYear()).toBe(2024);
      expect(parsed?.getMonth()).toBe(1);
      expect(parsed?.getDate()).toBe(29);
    });

    it('shifts local dates accurately across month, year, and leap-year boundaries', () => {
      expect(formatLocalDateKey(shiftLocalDate(new Date(2024, 1, 28), 1))).toBe('2024-02-29');
      expect(formatLocalDateKey(shiftLocalDate(new Date(2024, 1, 29), 1))).toBe('2024-03-01');
      expect(formatLocalDateKey(shiftLocalDate(new Date(2026, 2, 1), -1))).toBe('2026-02-28');
      expect(formatLocalDateKey(shiftLocalDate(new Date(2026, 0, 1), -1))).toBe('2025-12-31');
    });

    it('builds rolling 7-day local date window ending today', () => {
      // Crosses leap-day boundary: 2024-02-26 .. 2024-03-03
      const window = getLast7DayKeys(new Date(2024, 2, 3, 8, 0, 0));
      expect(window).toEqual([
        '2024-02-26',
        '2024-02-27',
        '2024-02-28',
        '2024-02-29',
        '2024-03-01',
        '2024-03-02',
        '2024-03-03',
      ]);
      // 2024-03-03 is Sunday ('日')
      expect(getWeekdayShortLabel('2024-03-03')).toBe('日');
      expect(getWeekdayShortLabel('2024-02-26')).toBe('一');
      expect(getWeekdayShortLabel('invalid')).toBe('');
    });
  });

  describe('streaks', () => {
    it('computes current streak when today is checked in', () => {
      const now = new Date(2026, 2, 3, 18, 0, 0); // 2026-03-03
      expect(
        computeCurrentStreak(['2026-02-27', '2026-02-28', '2026-03-01', '2026-03-02', '2026-03-03'], now),
      ).toBe(5);
    });

    it('preserves active streak ending yesterday before today is checked in', () => {
      const now = new Date(2026, 2, 3, 8, 0, 0); // 2026-03-03
      expect(computeCurrentStreak(['2026-03-01', '2026-03-02'], now)).toBe(2);
    });

    it('returns 0 current streak when neither today nor yesterday is checked in', () => {
      const now = new Date(2026, 2, 3, 8, 0, 0);
      expect(computeCurrentStreak(['2026-02-28', '2026-03-01'], now)).toBe(0);
      expect(computeCurrentStreak([], now)).toBe(0);
    });

    it('handles leap-year and year-end transitions in current and best streaks', () => {
      const leapNow = new Date(2024, 2, 1, 9, 0, 0);
      const leapCheckIns = ['2024-02-28', '2024-02-29', '2024-03-01'];
      expect(computeCurrentStreak(leapCheckIns, leapNow)).toBe(3);
      expect(computeBestStreak(leapCheckIns)).toBe(3);

      const yearEndCheckIns = [
        '2025-12-30',
        '2025-12-31',
        '2026-01-01',
        '2026-01-02',
        '2026-01-10',
        '2026-01-11',
      ];
      expect(computeBestStreak(yearEndCheckIns)).toBe(4);
      expect(computeBestStreak(['2026-01-01', '2026-01-01', 'invalid'])).toBe(1);
      expect(computeBestStreak([])).toBe(0);
    });
  });

  describe('pruneOldCheckIns', () => {
    it('deduplicates, sorts, removes invalid dates, and prunes entries older than 365 days', () => {
      const now = new Date(2026, 4, 15, 10, 0, 0); // 2026-05-15 -> cutoff 2025-05-15
      const result = pruneOldCheckIns(
        [
          '2025-05-14', // 366 days ago -> pruned
          '2025-05-15', // exactly 365 days ago -> kept
          '2026-05-15',
          '2026-05-10',
          '2026-05-10', // duplicate
          '2026-02-30', // invalid
          'bad-key',
        ],
        now,
      );
      expect(result).toEqual(['2025-05-15', '2026-05-10', '2026-05-15']);
    });
  });
});
