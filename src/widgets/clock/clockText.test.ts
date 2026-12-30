import { describe, expect, it, vi } from 'vitest';
import {
  formatDate,
  formatRelativeOffset,
  formatTime,
  formatTimeInZone,
  hourAngle,
  isHourHandWrapping,
  isMinuteHandWrapping,
  isSecondHandWrapping,
  isValidTimeZone,
  lunarDayName,
  lunarText,
  minimalClockTimeFontSize,
  minuteAngle,
  secondAngle,
  weekdayLong,
  weekdayShort,
  wideClockTimeFontSize,
} from './clockText';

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

  it('computes mode-aware cqw font sizes for MinimalClock and WideClock', () => {
    expect(minimalClockTimeFontSize({ hour24: true, showSeconds: false })).toBe('min(34cqw, 40cqh)');
    expect(minimalClockTimeFontSize({ hour24: true, showSeconds: true })).toBe('min(28cqw, 40cqh)');
    expect(minimalClockTimeFontSize({ hour24: false, showSeconds: false })).toBe(
      'min(26cqw, 40cqh)',
    );
    expect(minimalClockTimeFontSize({ hour24: false, showSeconds: true })).toBe('min(23cqw, 40cqh)');

    expect(wideClockTimeFontSize({ hour24: true, showSeconds: false })).toBe('min(21cqw, 70cqh)');
    expect(wideClockTimeFontSize({ hour24: true, showSeconds: true })).toBe('min(18cqw, 70cqh)');
    expect(wideClockTimeFontSize({ hour24: false, showSeconds: false })).toBe(
      'min(16.5cqw, 70cqh)',
    );
    expect(wideClockTimeFontSize({ hour24: false, showSeconds: true })).toBe('min(14.5cqw, 70cqh)');

    // Compact step-down when greeting or quote is active on 2×2 MinimalClock
    expect(minimalClockTimeFontSize({ hour24: true, showSeconds: false, showGreeting: true })).toBe(
      'min(30cqw, 32cqh)',
    );
    expect(minimalClockTimeFontSize({ hour24: false, showSeconds: true, showQuote: true })).toBe(
      'min(21cqw, 32cqh)',
    );
    expect(
      minimalClockTimeFontSize({
        hour24: true,
        showSeconds: false,
        showGreeting: true,
        showQuote: true,
        showLunar: false,
      }),
    ).toBe('min(26cqw, 28cqh)');
    expect(
      minimalClockTimeFontSize({
        hour24: false,
        showSeconds: true,
        showGreeting: true,
        showQuote: true,
        showLunar: true,
      }),
    ).toBe('min(20cqw, 26cqh)');
  });

  it('detects analog hand wrap boundaries at zero angles', () => {
    expect(isHourHandWrapping(at(0, 0, 0))).toBe(true);
    expect(isHourHandWrapping(at(12, 0, 0))).toBe(true);
    expect(isHourHandWrapping(at(11, 59, 59))).toBe(false);
    expect(isHourHandWrapping(at(12, 1, 0))).toBe(false);
    expect(isHourHandWrapping(at(3, 0, 0))).toBe(false);

    expect(isMinuteHandWrapping(at(0, 0, 0))).toBe(true);
    expect(isMinuteHandWrapping(at(12, 0, 0))).toBe(true);
    expect(isMinuteHandWrapping(at(5, 0, 0))).toBe(true);
    expect(isMinuteHandWrapping(at(5, 0, 1))).toBe(false);
    expect(isMinuteHandWrapping(at(5, 59, 59))).toBe(false);

    expect(isSecondHandWrapping(at(5, 10, 0))).toBe(true);
    expect(isSecondHandWrapping(at(5, 10, 1))).toBe(false);
    expect(isSecondHandWrapping(at(5, 10, 59))).toBe(false);
  });

  it('computes hourAngle, minuteAngle, and secondAngle accurately', () => {
    expect(hourAngle(at(0, 0, 0))).toBe(0);
    expect(hourAngle(at(12, 0, 0))).toBe(0);
    expect(hourAngle(at(3, 0, 0))).toBe(90);
    expect(hourAngle(at(15, 0, 0))).toBe(90);
    expect(hourAngle(at(6, 30, 0))).toBe(195);
    expect(hourAngle(at(11, 59, 0))).toBe(359.5);

    expect(minuteAngle(at(0, 0, 0))).toBe(0);
    expect(minuteAngle(at(0, 15, 0))).toBe(90);
    expect(minuteAngle(at(0, 30, 30))).toBe(183);
    expect(minuteAngle(at(0, 59, 59))).toBeCloseTo(359.9);

    expect(secondAngle(at(0, 0, 0))).toBe(0);
    expect(secondAngle(at(0, 0, 15))).toBe(90);
    expect(secondAngle(at(0, 0, 30))).toBe(180);
    expect(secondAngle(at(0, 0, 59))).toBe(354);
  });

  it('formats 12-hour noon and boundary hours with the right meridiem', () => {
    expect(formatTime(at(12, 0, 0), false)).toEqual({
      main: '12:00',
      seconds: '00',
      meridiem: '下午',
    });
    expect(formatTime(at(12, 30, 5), false)).toEqual({
      main: '12:30',
      seconds: '05',
      meridiem: '下午',
    });
    expect(formatTime(at(11, 59, 59), false)).toEqual({
      main: '11:59',
      seconds: '59',
      meridiem: '上午',
    });
    expect(formatTime(at(13, 0, 0), false)).toEqual({
      main: '1:00',
      seconds: '00',
      meridiem: '下午',
    });
  });

  it('returns empty string for invalid lunarDayName inputs and formats boundary days', () => {
    expect(lunarDayName(1)).toBe('初一');
    expect(lunarDayName(30)).toBe('三十');

    expect(lunarDayName(0)).toBe('');
    expect(lunarDayName(-1)).toBe('');
    expect(lunarDayName(31)).toBe('');
    expect(lunarDayName(1.5)).toBe('');
    expect(lunarDayName(Number.NaN)).toBe('');
    expect(lunarDayName(Number.POSITIVE_INFINITY)).toBe('');
    expect(lunarDayName(Number.NEGATIVE_INFINITY)).toBe('');
  });

  it('validates IANA timezones offline via Intl.DateTimeFormat', () => {
    expect(isValidTimeZone('Asia/Tokyo')).toBe(true);
    expect(isValidTimeZone('America/New_York')).toBe(true);
    expect(isValidTimeZone('Europe/London')).toBe(true);
    expect(isValidTimeZone('UTC')).toBe(true);
    expect(isValidTimeZone('')).toBe(false);
    expect(isValidTimeZone('   ')).toBe(false);
    expect(isValidTimeZone('Mars/Olympus_Mons')).toBe(false);
    expect(isValidTimeZone('Not_A_Zone')).toBe(false);
  });

  it('formats DST-aware time in remote timezones and falls back on invalid IANA zones', () => {
    // Winter: 2026-01-15T12:05:09Z -> Tokyo 21:05, New York 07:05 (EST, UTC-5)
    const winter = new Date('2026-01-15T12:05:09Z');
    expect(formatTimeInZone(winter, true, 'Asia/Tokyo')).toEqual({
      main: '21:05',
      seconds: '09',
      meridiem: '',
    });
    expect(formatTimeInZone(winter, false, 'Asia/Tokyo')).toEqual({
      main: '9:05',
      seconds: '09',
      meridiem: '下午',
    });
    expect(formatTimeInZone(winter, true, 'America/New_York')).toEqual({
      main: '07:05',
      seconds: '09',
      meridiem: '',
    });
    expect(formatTimeInZone(winter, false, 'America/New_York')).toEqual({
      main: '7:05',
      seconds: '09',
      meridiem: '上午',
    });

    // Summer DST: 2026-07-15T12:05:09Z -> New York 08:05 (EDT, UTC-4), London 13:05 (BST, UTC+1)
    const summer = new Date('2026-07-15T12:05:09Z');
    expect(formatTimeInZone(summer, true, 'America/New_York').main).toBe('08:05');
    expect(formatTimeInZone(summer, true, 'Europe/London').main).toBe('13:05');

    // Invalid timezone falls back to local browser time
    expect(formatTimeInZone(winter, true, 'Invalid/Timezone')).toEqual(formatTime(winter, true));
  });

  it('computes relative day rollover and hour offsets including DST and half-hour zones', () => {
    // 2026-01-15T16:30:00Z -> Shanghai 2026-01-16 00:30 (+8), Tokyo 2026-01-16 01:30 (+9),
    // New York 2026-01-15 11:30 (-5, -13h from Shanghai, yesterday)
    const winterInstant = new Date('2026-01-15T16:30:00Z');
    expect(formatRelativeOffset(winterInstant, 'Asia/Shanghai', 'Asia/Shanghai')).toEqual({
      dayLabel: '今天',
      offsetLabel: '本地',
      summary: '本地',
      isLocal: true,
      diffMinutes: 0,
    });
    expect(formatRelativeOffset(winterInstant, 'Asia/Tokyo', 'Asia/Shanghai')).toEqual({
      dayLabel: '今天',
      offsetLabel: '+1 小时',
      summary: '今天 +1 小时',
      isLocal: false,
      diffMinutes: 60,
    });
    expect(formatRelativeOffset(winterInstant, 'America/New_York', 'Asia/Shanghai')).toEqual({
      dayLabel: '昨天',
      offsetLabel: '-13 小时',
      summary: '昨天 -13 小时',
      isLocal: false,
      diffMinutes: -780,
    });

    // Next-day rollover: 2026-01-15T15:30:00Z -> Shanghai 23:30 (Jan 15), Tokyo 00:30 (Jan 16, 明天 +1 小时)
    const rolloverInstant = new Date('2026-01-15T15:30:00Z');
    expect(formatRelativeOffset(rolloverInstant, 'Asia/Tokyo', 'Asia/Shanghai')).toEqual({
      dayLabel: '明天',
      offsetLabel: '+1 小时',
      summary: '明天 +1 小时',
      isLocal: false,
      diffMinutes: 60,
    });

    // Half-hour zone: Asia/Kolkata (UTC+5:30) vs Asia/Shanghai (UTC+8) = -2.5 小时
    expect(formatRelativeOffset(rolloverInstant, 'Asia/Kolkata', 'Asia/Shanghai')).toEqual({
      dayLabel: '今天',
      offsetLabel: '-2.5 小时',
      summary: '今天 -2.5 小时',
      isLocal: false,
      diffMinutes: -150,
    });

    // Summer DST: New York (UTC-4) vs Shanghai (UTC+8) = -12 小时
    const summerInstant = new Date('2026-07-15T12:00:00Z');
    expect(formatRelativeOffset(summerInstant, 'America/New_York', 'Asia/Shanghai')).toEqual({
      dayLabel: '今天',
      offsetLabel: '-12 小时',
      summary: '今天 -12 小时',
      isLocal: false,
      diffMinutes: -720,
    });
  });
});
