import { describe, expect, it } from 'vitest';
import { buildMonthGrid, getWeekdayHeaders } from './calendarGrid';
import {
  formatHolidayCountdown,
  getHolidayBadge,
  getNextHolidayCountdown,
  isYearCoveredByHolidays,
} from './holidays';
import { getLunarDateInfo } from './lunar';
import { getSolarTerm, getSolarTermsForYear, SOLAR_TERMS } from './solarTerms';

describe('calendar lunar engine', () => {
  it('formats standard lunar dates and traditional festivals accurately', () => {
    const springFestival2025 = getLunarDateInfo(new Date(2025, 0, 29, 12, 0, 0));
    expect(springFestival2025).toMatchObject({
      monthName: '正月',
      monthNumber: 1,
      isLeapMonth: false,
      day: 1,
      dayName: '初一',
      fullText: '正月初一',
      shortLabel: '正月',
      festival: '春节',
    });

    const eve2025 = getLunarDateInfo(new Date(2025, 0, 28, 12, 0, 0));
    expect(eve2025?.fullText).toBe('腊月廿九');
    expect(eve2025?.festival).toBe('除夕');

    const eve2026 = getLunarDateInfo(new Date(2026, 1, 16, 12, 0, 0));
    expect(eve2026?.festival).toBe('除夕');

    const midAutumn2026 = getLunarDateInfo(new Date(2026, 8, 25, 12, 0, 0));
    expect(midAutumn2026?.fullText).toBe('八月十五');
    expect(midAutumn2026?.festival).toBe('中秋');
  });

  it('handles leap months such as 闰六月 cleanly', () => {
    const leapFirst = getLunarDateInfo(new Date(2025, 6, 25, 12, 0, 0));
    expect(leapFirst).toMatchObject({
      monthName: '闰六月',
      monthNumber: 6,
      isLeapMonth: true,
      day: 1,
      dayName: '初一',
      fullText: '闰六月初一',
      shortLabel: '闰六月',
    });

    const leapMid = getLunarDateInfo(new Date(2025, 7, 8, 12, 0, 0));
    expect(leapMid).toMatchObject({
      monthName: '闰六月',
      isLeapMonth: true,
      day: 15,
      dayName: '十五',
      fullText: '闰六月十五',
      shortLabel: '十五',
    });
  });

  it('returns null for invalid dates', () => {
    expect(getLunarDateInfo(new Date('invalid'))).toBeNull();
  });
});

describe('24 solar terms offline calculation', () => {
  it('computes all 24 distinct solar terms for 2025, 2026, and 2027', () => {
    for (const year of [2025, 2026, 2027]) {
      const terms = getSolarTermsForYear(year);
      expect(terms.size).toBe(24);
      expect(new Set(terms.values())).toEqual(new Set(SOLAR_TERMS));
    }
  });

  it('matches known Beijing-time solar term dates for 2025–2027', () => {
    expect(getSolarTerm(new Date(2025, 0, 5, 12, 0, 0))).toBe('小寒');
    expect(getSolarTerm(new Date(2025, 1, 3, 12, 0, 0))).toBe('立春');
    expect(getSolarTerm(new Date(2025, 2, 20, 12, 0, 0))).toBe('春分');
    expect(getSolarTerm(new Date(2025, 3, 4, 12, 0, 0))).toBe('清明');
    expect(getSolarTerm(new Date(2025, 5, 21, 12, 0, 0))).toBe('夏至');
    expect(getSolarTerm(new Date(2025, 8, 23, 12, 0, 0))).toBe('秋分');
    expect(getSolarTerm(new Date(2025, 11, 21, 12, 0, 0))).toBe('冬至');

    expect(getSolarTerm(new Date(2026, 1, 4, 12, 0, 0))).toBe('立春');
    expect(getSolarTerm(new Date(2026, 2, 20, 12, 0, 0))).toBe('春分');
    expect(getSolarTerm(new Date(2026, 3, 5, 12, 0, 0))).toBe('清明');
    expect(getSolarTerm(new Date(2026, 5, 21, 12, 0, 0))).toBe('夏至');
    expect(getSolarTerm(new Date(2026, 11, 22, 12, 0, 0))).toBe('冬至');

    expect(getSolarTerm(new Date(2027, 1, 4, 12, 0, 0))).toBe('立春');
    expect(getSolarTerm(new Date(2027, 3, 5, 12, 0, 0))).toBe('清明');
    expect(getSolarTerm(new Date(2027, 11, 22, 12, 0, 0))).toBe('冬至');
    expect(getSolarTerm(new Date(2026, 5, 10, 12, 0, 0))).toBeNull();
  });
});

describe('statutory holiday badges and countdowns', () => {
  it('returns 休 and 班 badges for covered years', () => {
    expect(isYearCoveredByHolidays(2025)).toBe(true);
    expect(isYearCoveredByHolidays(2026)).toBe(true);
    expect(isYearCoveredByHolidays(2027)).toBe(true);

    expect(getHolidayBadge(new Date(2026, 1, 15, 12, 0, 0))).toEqual({
      type: 'rest',
      label: '休',
      name: '春节',
    });
    expect(getHolidayBadge(new Date(2026, 1, 14, 12, 0, 0))).toEqual({
      type: 'work',
      label: '班',
      name: '春节',
    });
    expect(getHolidayBadge(new Date(2026, 2, 10, 12, 0, 0))).toBeNull();
  });

  it('computes accurate next holiday countdowns and in-holiday state', () => {
    const beforeSpring = getNextHolidayCountdown(new Date(2026, 1, 3, 12, 0, 0));
    expect(beforeSpring).toEqual({ name: '春节', daysUntil: 12, isToday: false });
    expect(formatHolidayCountdown(beforeSpring)).toBe('距春节还有 12 天');

    const duringSpring = getNextHolidayCountdown(new Date(2026, 1, 17, 12, 0, 0));
    expect(duringSpring).toEqual({ name: '春节', daysUntil: 0, isToday: true });
    expect(formatHolidayCountdown(duringSpring)).toBe('春节假期中');

    // Cross-year countdown from late December 2026 to 2027 元旦
    const lateDec = getNextHolidayCountdown(new Date(2026, 11, 29, 12, 0, 0));
    expect(lateDec).toEqual({ name: '元旦', daysUntil: 3, isToday: false });
    expect(formatHolidayCountdown(lateDec)).toBe('距元旦还有 3 天');
  });

  it('degrades gracefully for uncovered years while keeping lunar and solar terms working', () => {
    const futureDate = new Date(2030, 3, 5, 12, 0, 0);
    expect(isYearCoveredByHolidays(2030)).toBe(false);
    expect(getHolidayBadge(futureDate)).toBeNull();
    expect(getNextHolidayCountdown(futureDate)).toBeNull();
    expect(getLunarDateInfo(futureDate)).not.toBeNull();
    expect(getSolarTerm(futureDate)).toBe('清明');
  });
});

describe('buildMonthGrid', () => {
  it('aligns weeks according to monday vs sunday start', () => {
    expect(getWeekdayHeaders('monday')).toEqual(['一', '二', '三', '四', '五', '六', '日']);
    expect(getWeekdayHeaders('sunday')).toEqual(['日', '一', '二', '三', '四', '五', '六']);

    // February 2026 starts on Sunday (2026-02-01)
    const today = new Date(2026, 1, 15, 12, 0, 0);
    const mondayGrid = buildMonthGrid(2026, 1, today, 'monday');
    expect(mondayGrid[0].key).toBe('2026-01-26');
    expect(mondayGrid[6].key).toBe('2026-02-01');
    expect(mondayGrid.find((c) => c.key === '2026-02-15')?.isToday).toBe(true);

    const sundayGrid = buildMonthGrid(2026, 1, today, 'sunday');
    expect(sundayGrid[0].key).toBe('2026-02-01');
    expect(sundayGrid[0].isCurrentMonth).toBe(true);
  });

  it('prioritizes solar term over festival and lunar day in cell subLabel', () => {
    const grid = buildMonthGrid(2026, 1, new Date(2026, 1, 1, 12, 0, 0), 'monday');
    const liChun = grid.find((c) => c.key === '2026-02-04');
    expect(liChun?.subLabel).toBe('立春');
    expect(liChun?.isHighlightLabel).toBe(true);

    const springFestival = grid.find((c) => c.key === '2026-02-17');
    expect(springFestival?.subLabel).toBe('春节');
    expect(springFestival?.isHighlightLabel).toBe(true);
  });
});
