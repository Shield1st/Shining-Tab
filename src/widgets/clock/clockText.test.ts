import { describe, expect, it, vi } from 'vitest';
import { formatDate, formatTime, lunarDayName, lunarText, weekdayLong, weekdayShort } from './clockText';

const at = (hour: number, minute = 0, second = 0) =>
  new Date(2026, 10, 16, hour, minute, second);

describe('clockText', () => {
  it('C-01 lunar text has no year and includes the month marker', () => {
    const lunar = lunarText(at(12));
    expect(lunar).not.toBeNull();
    expect(lunar).not.toContain('年');
    expect(lunar).toContain('月');
  });

  it('C-01 lunar day uses traditional Chinese names', () => {
    const noon = (iso: string) => new Date(`${iso}T12:00:00`);
    expect(lunarText(noon('2026-11-17'))).toBe('十月初九');
    expect(lunarText(noon('2026-02-17'))).toBe('正月初一');
    expect(lunarText(noon('2025-07-25'))).toBe('闰六月初一');
    expect(lunarText(noon('2026-12-08'))).toBe('十月三十');
    expect(lunarDayName(10)).toBe('初十');
    expect(lunarDayName(15)).toBe('十五');
    expect(lunarDayName(20)).toBe('二十');
    expect(lunarDayName(21)).toBe('廿一');
  });

  it('C-02 12-hour time shows 3:05 and 下午', () => {
    const text = formatTime(at(15, 5, 7), false);
    expect(text.main).toBe('3:05');
    expect(text.meridiem).toBe('下午');
    expect(text.seconds).toBe('07');
  });

  it('C-02 24-hour time and midnight fallbacks', () => {
    expect(formatTime(at(15, 5), true)).toMatchObject({ main: '15:05', meridiem: '' });
    expect(formatTime(at(0, 5), false)).toMatchObject({ main: '12:05', meridiem: '上午' });
    expect(formatTime(at(0, 5), true).main).toBe('00:05');
  });


  it('formats the date line as 11月16日 周一', () => {
    expect(formatDate(at(9))).toBe('11月16日');
    expect(weekdayShort(at(9))).toBe('周一');
    expect(weekdayLong(at(9))).toBe('星期一');
  });

  it('caches lunar text within the same local day and recomputes after midnight', () => {
    const spy = vi.spyOn(Intl.DateTimeFormat.prototype, 'formatToParts');
    try {
      const morning = new Date(2026, 10, 18, 0, 0, 1);
      const lateNight = new Date(2026, 10, 18, 23, 59, 59);
      const nextDay = new Date(2026, 10, 19, 0, 0, 0);

      expect(lunarText(morning)).toBe('十月初十');
      expect(spy).toHaveBeenCalledTimes(1);

      expect(lunarText(lateNight)).toBe('十月初十');
      expect(spy).toHaveBeenCalledTimes(1);

      expect(lunarText(nextDay)).toBe('十月十一');
      expect(spy).toHaveBeenCalledTimes(2);
    } finally {
      spy.mockRestore();
    }
  });

  it('returns null for invalid Date inputs without overwriting the cached day', () => {
    const day = new Date(2026, 10, 20, 10, 0, 0);
    const sameDayLater = new Date(2026, 10, 20, 18, 30, 0);

    expect(lunarText(day)).toBe('十月十二');

    const spy = vi.spyOn(Intl.DateTimeFormat.prototype, 'formatToParts');
    try {
      expect(lunarText(new Date('invalid'))).toBeNull();
      expect(spy).not.toHaveBeenCalled();

      expect(lunarText(sameDayLater)).toBe('十月十二');
      expect(spy).not.toHaveBeenCalled();
    } finally {
      spy.mockRestore();
    }
  });
});
