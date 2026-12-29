import { describe, expect, it } from 'vitest';
import { weatherInfo } from './weatherCodes';

describe('weatherCodes', () => {
  it('WE-01 maps codes to labels and groups', () => {
    expect(weatherInfo(0)).toMatchObject({ label: '晴', group: 'clear' });
    expect(weatherInfo(3)).toMatchObject({ label: '阴', group: 'cloudy' });
    expect(weatherInfo(61)).toMatchObject({ label: '小雨', group: 'rain' });
    expect(weatherInfo(75)).toMatchObject({ label: '大雪', group: 'snow' });
    expect(weatherInfo(95)).toMatchObject({ label: '雷阵雨', group: 'thunder' });
  });

});

import { beaufort } from './weatherFormat';

describe('beaufort', () => {
  it('maps km/h to 中国风力等级', () => {
    expect(beaufort(0)).toBe(0);
    expect(beaufort(5)).toBe(1);
    expect(beaufort(15)).toBe(3);
    expect(beaufort(40)).toBe(6);
    expect(beaufort(130)).toBe(12);
  });
});

import { relativeDayLabel } from './weatherFormat';

describe('relativeDayLabel', () => {
  it('WE-08 labels forecast rows relative to the current local date (cached data from yesterday)', () => {
    const now = new Date(2026, 10, 18, 9, 0, 0); // 2026-11-18 (Wed) local
    const cachedDays = ['2026-11-17', '2026-11-18', '2026-11-19', '2026-11-20', '2026-11-21'];
    expect(cachedDays.map((day) => relativeDayLabel(day, now))).toEqual(['昨天', '今天', '周四', '周五', '周六']);
    const freshDays = ['2026-11-18', '2026-11-19'];
    expect(freshDays.map((day) => relativeDayLabel(day, now))).toEqual(['今天', '周四']);
  });
});
