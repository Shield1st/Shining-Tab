import type { CalendarWeekStart } from '../../store/migrations';

export type TimeProgressKey = 'day' | 'week' | 'month' | 'year';

export interface TimeProgressEntry {
  key: TimeProgressKey;
  label: string;
  /** Clamped elapsed ratio in [0, 1]. */
  ratio: number;
  /** Exact clamped elapsed percentage in [0, 100]. */
  percent: number;
  /** Rounded integer percentage in [0, 100] for compact display and aria-valuenow. */
  displayPercent: number;
  /** Remaining whole hours (for `day`) or remaining full days after today (for `week`, `month`, `year`). */
  remainingValue: number;
  remainingUnit: '小时' | '天';
  remainingText: string;
}

const MS_PER_HOUR = 3_600_000;
const MS_PER_DAY = 86_400_000;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function getDaysInMonth(year: number, monthIndex: number): number {
  return new Date(year, monthIndex + 1, 0).getDate();
}

export function getDayOfYearIndex(year: number, monthIndex: number, dayOfMonth: number): number {
  const startOfYearUtc = Date.UTC(year, 0, 1);
  const currentDayUtc = Date.UTC(year, monthIndex, dayOfMonth);
  return Math.round((currentDayUtc - startOfYearUtc) / MS_PER_DAY);
}

/**
 * Pure local date-progress calculator for day, week, month, and year.
 * Uses local calendar boundaries and UTC day deltas so DST transitions
 * do not distort week, month, or year ratios.
 */
export function calculateTimeProgress(
  now: Date,
  weekStartsOn: CalendarWeekStart = 'monday',
): TimeProgressEntry[] {
  const year = now.getFullYear();
  const monthIndex = now.getMonth();
  const dayOfMonth = now.getDate();

  const startOfDay = new Date(year, monthIndex, dayOfMonth, 0, 0, 0, 0);
  const startOfNextDay = new Date(year, monthIndex, dayOfMonth + 1, 0, 0, 0, 0);
  const totalDayMs = Math.max(1, startOfNextDay.getTime() - startOfDay.getTime());
  const elapsedDayMs = clamp(now.getTime() - startOfDay.getTime(), 0, totalDayMs);
  const dayRatio = clamp(elapsedDayMs / totalDayMs, 0, 1);
  const remainingHours = Math.max(0, Math.ceil((totalDayMs - elapsedDayMs) / MS_PER_HOUR));

  const dayOfWeek = now.getDay();
  const weekDayOffset = weekStartsOn === 'sunday' ? dayOfWeek : (dayOfWeek + 6) % 7;
  const weekRatio = clamp((weekDayOffset + dayRatio) / 7, 0, 1);
  const remainingWeekDays = Math.max(0, 6 - weekDayOffset);

  const daysInMonth = getDaysInMonth(year, monthIndex);
  const monthRatio = clamp((dayOfMonth - 1 + dayRatio) / daysInMonth, 0, 1);
  const remainingMonthDays = Math.max(0, daysInMonth - dayOfMonth);

  const daysInYear = isLeapYear(year) ? 366 : 365;
  const dayOfYearIndex = getDayOfYearIndex(year, monthIndex, dayOfMonth);
  const yearRatio = clamp((dayOfYearIndex + dayRatio) / daysInYear, 0, 1);
  const remainingYearDays = Math.max(0, daysInYear - 1 - dayOfYearIndex);

  const buildEntry = (
    key: TimeProgressKey,
    label: string,
    ratio: number,
    remainingValue: number,
    remainingUnit: '小时' | '天',
  ): TimeProgressEntry => {
    const percent = clamp(ratio * 100, 0, 100);
    const displayPercent = ratio < 1 ? Math.min(99, Math.round(percent)) : 100;
    return {
      key,
      label,
      ratio,
      percent,
      displayPercent,
      remainingValue,
      remainingUnit,
      remainingText: `剩余 ${remainingValue} ${remainingUnit}`,
    };
  };

  return [
    buildEntry('day', '今日', dayRatio, remainingHours, '小时'),
    buildEntry('week', '本周', weekRatio, remainingWeekDays, '天'),
    buildEntry('month', '本月', monthRatio, remainingMonthDays, '天'),
    buildEntry('year', '今年', yearRatio, remainingYearDays, '天'),
  ];
}
