import { describe, expect, it } from 'vitest';
import { beaufort, relativeDayLabel, round } from './weatherFormat';

describe('weatherFormat', () => {
  it('maps wind speeds in km/h across all Beaufort scale thresholds (0 to 12)', () => {
    const cases: Array<[number, number]> = [
      [0, 0],
      [0.9, 0],
      [1, 1],
      [5.9, 1],
      [6, 2],
      [11.9, 2],
      [12, 3],
      [19.9, 3],
      [20, 4],
      [28.9, 4],
      [29, 5],
      [38.9, 5],
      [39, 6],
      [49.9, 6],
      [50, 7],
      [61.9, 7],
      [62, 8],
      [74.9, 8],
      [75, 9],
      [88.9, 9],
      [89, 10],
      [102.9, 10],
      [103, 11],
      [117.9, 11],
      [118, 12],
      [220, 12],
    ];

    for (const [kmh, expected] of cases) {
      expect(beaufort(kmh), `beaufort(${kmh})`).toBe(expected);
    }
  });

  it('rounds numeric values to nearest integer', () => {
    expect(round(0)).toBe(0);
    expect(round(12.4)).toBe(12);
    expect(round(12.5)).toBe(13);
    expect(round(-1.4)).toBe(-1);
    expect(round(-1.5)).toBe(-1);
    expect(round(-1.6)).toBe(-2);
  });

  it('formats relativeDayLabel for today, yesterday, year boundaries, and weekdays', () => {
    // 2026-11-16 is a Monday (周一)
    const now = new Date(2026, 10, 16, 14, 30, 0);
    expect(relativeDayLabel('2026-11-16', now)).toBe('今天');
    expect(relativeDayLabel('2026-11-15', now)).toBe('昨天');
    expect(relativeDayLabel('2026-11-17', now)).toBe('周二');
    expect(relativeDayLabel('2026-11-18', now)).toBe('周三');
    expect(relativeDayLabel('2026-11-14', now)).toBe('周六');

    // Rollover across Jan 1 -> Dec 31 of the previous year
    const newYearsDay = new Date(2027, 0, 1, 8, 0, 0);
    expect(relativeDayLabel('2027-01-01', newYearsDay)).toBe('今天');
    expect(relativeDayLabel('2026-12-31', newYearsDay)).toBe('昨天');
    expect(relativeDayLabel('2027-01-02', newYearsDay)).toBe('周六');
  });
});
