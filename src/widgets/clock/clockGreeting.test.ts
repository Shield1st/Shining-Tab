import { describe, expect, it } from 'vitest';
import { formatGreeting, getTimeOfDayGreeting } from './clockGreeting';
import {
  DAILY_QUOTES,
  formatQuoteCopyText,
  getDailyQuote,
  getDailyQuoteIndex,
  resolveClockQuote,
} from './dailyQuotes';

const atHour = (hour: number, minute = 0) => new Date(2026, 10, 16, hour, minute, 0);

describe('clockGreeting', () => {
  it('maps all 24 local hours to natural Simplified Chinese time-of-day buckets', () => {
    const cases: Array<[number, string]> = [
      [0, '凌晨好'],
      [4, '凌晨好'],
      [5, '早上好'],
      [8, '早上好'],
      [9, '上午好'],
      [11, '上午好'],
      [12, '中午好'],
      [13, '中午好'],
      [14, '下午好'],
      [17, '下午好'],
      [18, '晚上好'],
      [23, '晚上好'],
    ];

    for (const [hour, expected] of cases) {
      expect(getTimeOfDayGreeting(atHour(hour))).toBe(expected);
    }
  });

  it('formats greeting with optional trimmed nickname', () => {
    expect(formatGreeting(atHour(9))).toBe('上午好');
    expect(formatGreeting(atHour(9), '')).toBe('上午好');
    expect(formatGreeting(atHour(9), '   ')).toBe('上午好');
    expect(formatGreeting(atHour(15), ' 林深 ')).toBe('下午好，林深');
    expect(formatGreeting(atHour(21), '小光')).toBe('晚上好，小光');
  });
});

describe('dailyQuotes', () => {
  it('bundles at least 60 unique, non-empty Simplified Chinese quotes offline', () => {
    expect(DAILY_QUOTES.length).toBeGreaterThanOrEqual(60);
    const texts = DAILY_QUOTES.map((q) => q.text.trim());
    expect(texts.every((text) => text.length > 0)).toBe(true);
    expect(new Set(texts).size).toBe(DAILY_QUOTES.length);
  });

  it('selects daily quotes deterministically by local calendar date and supports cycling offsets', () => {
    const morning = new Date(2026, 10, 16, 8, 0, 0);
    const evening = new Date(2026, 10, 16, 22, 30, 0);
    expect(getDailyQuoteIndex(morning)).toBe(getDailyQuoteIndex(evening));
    expect(getDailyQuote(morning)).toEqual(getDailyQuote(evening));

    const baseIndex = getDailyQuoteIndex(morning, 0);
    const nextIndex = getDailyQuoteIndex(morning, 1);
    expect(nextIndex).toBe((baseIndex + 1) % DAILY_QUOTES.length);
    expect(getDailyQuote(morning, 1)).not.toEqual(getDailyQuote(morning, 0));

    // Full wrap-around returns to the starting quote
    expect(getDailyQuoteIndex(morning, DAILY_QUOTES.length)).toBe(baseIndex);
    // Negative offset wraps safely into [0, length)
    expect(getDailyQuoteIndex(morning, -1)).toBe(
      (baseIndex - 1 + DAILY_QUOTES.length) % DAILY_QUOTES.length,
    );
  });

  it('overrides curated quote with customMotto when trimmed motto is non-empty and restores daily quote when cleared', () => {
    const date = new Date(2026, 10, 16, 10, 0, 0);
    const daily = getDailyQuote(date, 2);

    expect(resolveClockQuote(date, '', 2)).toEqual({ ...daily, isCustom: false });
    expect(resolveClockQuote(date, '   ', 2)).toEqual({ ...daily, isCustom: false });
    expect(resolveClockQuote(date, '  保持专注，日拱一卒  ', 2)).toEqual({
      text: '保持专注，日拱一卒',
      isCustom: true,
    });
  });

  it('formats copy text with optional author label', () => {
    expect(formatQuoteCopyText({ text: '慢慢来，比较快。' })).toBe('慢慢来，比较快。');
    expect(formatQuoteCopyText({ text: '人间有味是清欢。', author: '苏轼' })).toBe(
      '人间有味是清欢。 —— 苏轼',
    );
  });
});
