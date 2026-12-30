import { describe, expect, it } from 'vitest';
import {
  calculateTimeProgress,
  getDayOfYearIndex,
  getDaysInMonth,
  isLeapYear,
} from './timeProgress';

function byKey(entries: ReturnType<typeof calculateTimeProgress>) {
  return Object.fromEntries(entries.map((entry) => [entry.key, entry]));
}

describe('timeProgress calculator', () => {
  it('identifies leap years and month lengths for 28/29/30/31-day months', () => {
    expect(isLeapYear(2024)).toBe(true);
    expect(isLeapYear(2000)).toBe(true);
    expect(isLeapYear(1900)).toBe(false);
    expect(isLeapYear(2026)).toBe(false);

    expect(getDaysInMonth(2026, 1)).toBe(28); // Feb 2026
    expect(getDaysInMonth(2024, 1)).toBe(29); // Feb 2024 (leap)
    expect(getDaysInMonth(2026, 3)).toBe(30); // Apr 2026
    expect(getDaysInMonth(2026, 0)).toBe(31); // Jan 2026

    expect(getDayOfYearIndex(2024, 2, 1)).toBe(60); // Mar 1 in leap year (31 + 29)
    expect(getDayOfYearIndex(2026, 2, 1)).toBe(59); // Mar 1 in non-leap year (31 + 28)
  });

  it('handles midnight start-of-day and start-of-year boundaries accurately', () => {
    // 2026-01-01 is a Thursday
    const startOfYear = new Date(2026, 0, 1, 0, 0, 0, 0);
    const result = byKey(calculateTimeProgress(startOfYear, 'monday'));

    expect(result.day.ratio).toBe(0);
    expect(result.day.displayPercent).toBe(0);
    expect(result.day.remainingValue).toBe(24);
    expect(result.day.remainingText).toBe('剩余 24 小时');

    expect(result.month.ratio).toBe(0);
    expect(result.month.displayPercent).toBe(0);
    expect(result.month.remainingValue).toBe(30);
    expect(result.month.remainingText).toBe('剩余 30 天');

    expect(result.year.ratio).toBe(0);
    expect(result.year.displayPercent).toBe(0);
    expect(result.year.remainingValue).toBe(364);
    expect(result.year.remainingText).toBe('剩余 364 天');
  });

  it('handles midday and near-midnight end-of-day/year boundaries accurately', () => {
    const midday = new Date(2026, 5, 15, 12, 0, 0, 0); // Jun 15 (30-day month)
    const middayRes = byKey(calculateTimeProgress(midday, 'monday'));
    expect(middayRes.day.ratio).toBeCloseTo(0.5, 6);
    expect(middayRes.day.displayPercent).toBe(50);
    expect(middayRes.day.remainingValue).toBe(12);
    expect(middayRes.month.ratio).toBeCloseTo(14.5 / 30, 6);
    expect(middayRes.month.remainingValue).toBe(15);

    const endOfYear = new Date(2026, 11, 31, 23, 59, 0, 0);
    const endRes = byKey(calculateTimeProgress(endOfYear, 'monday'));
    expect(endRes.day.ratio).toBeCloseTo(1439 / 1440, 6);
    expect(endRes.day.remainingValue).toBe(1);
    expect(endRes.day.remainingText).toBe('剩余 1 小时');
    expect(endRes.month.remainingValue).toBe(0);
    expect(endRes.year.remainingValue).toBe(0);
    expect(endRes.year.displayPercent).toBe(99);
  });

  it('computes leap year February 29 and 366-day year progress accurately', () => {
    const leapDayNoon = new Date(2024, 1, 29, 12, 0, 0, 0);
    const res = byKey(calculateTimeProgress(leapDayNoon, 'monday'));

    expect(res.month.ratio).toBeCloseTo(28.5 / 29, 6);
    expect(res.month.remainingValue).toBe(0);
    expect(res.year.ratio).toBeCloseTo(59.5 / 366, 6);
    expect(res.year.remainingValue).toBe(306);
  });

  it('respects both monday and sunday week-start modes', () => {
    // 2026-03-01 is a Sunday
    const sundayNoon = new Date(2026, 2, 1, 12, 0, 0, 0);

    const mondayMode = byKey(calculateTimeProgress(sundayNoon, 'monday'));
    expect(mondayMode.week.ratio).toBeCloseTo(6.5 / 7, 6);
    expect(mondayMode.week.displayPercent).toBe(93);
    expect(mondayMode.week.remainingValue).toBe(0);
    expect(mondayMode.week.remainingText).toBe('剩余 0 天');

    const sundayMode = byKey(calculateTimeProgress(sundayNoon, 'sunday'));
    expect(sundayMode.week.ratio).toBeCloseTo(0.5 / 7, 6);
    expect(sundayMode.week.displayPercent).toBe(7);
    expect(sundayMode.week.remainingValue).toBe(6);
    expect(sundayMode.week.remainingText).toBe('剩余 6 天');

    // 2026-03-02 is a Monday
    const mondayMidnight = new Date(2026, 2, 2, 0, 0, 0, 0);
    const monStartOnMon = byKey(calculateTimeProgress(mondayMidnight, 'monday'));
    expect(monStartOnMon.week.ratio).toBe(0);
    expect(monStartOnMon.week.remainingValue).toBe(6);

    const sunStartOnMon = byKey(calculateTimeProgress(mondayMidnight, 'sunday'));
    expect(sunStartOnMon.week.ratio).toBeCloseTo(1 / 7, 6);
    expect(sunStartOnMon.week.remainingValue).toBe(5);
  });
});
