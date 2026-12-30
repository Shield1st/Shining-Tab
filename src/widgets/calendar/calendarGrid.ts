import type { CalendarWeekStart } from '../../store/migrations';
import { getHolidayBadge, type HolidayBadge } from './holidays';
import { dateToKey, getLunarDateInfo, type LunarDateInfo } from './lunar';
import { getSolarTerm, type SolarTermName } from './solarTerms';

export interface CalendarCell {
  key: string;
  date: Date;
  day: number;
  isCurrentMonth: boolean;
  isToday: boolean;
  isWeekend: boolean;
  lunar: LunarDateInfo | null;
  solarTerm: SolarTermName | null;
  holiday: HolidayBadge | null;
  /** Resolved secondary label for the cell (solar term > festival > lunar day/month). */
  subLabel: string;
  /** Highlight the sub-label when it represents a solar term or festival. */
  isHighlightLabel: boolean;
}

const WEEKDAYS_MONDAY = ['一', '二', '三', '四', '五', '六', '日'] as const;
const WEEKDAYS_SUNDAY = ['日', '一', '二', '三', '四', '五', '六'] as const;

export function getWeekdayHeaders(weekStartsOn: CalendarWeekStart): readonly string[] {
  return weekStartsOn === 'sunday' ? WEEKDAYS_SUNDAY : WEEKDAYS_MONDAY;
}

/**
 * Builds the 7-column month grid for `year` and 0-indexed `month` (0–11).
 * Always spans complete weeks (5 or 6 rows, 35 or 42 cells).
 */
export function buildMonthGrid(
  year: number,
  month: number,
  today: Date,
  weekStartsOn: CalendarWeekStart,
): CalendarCell[] {
  const firstOfMonth = new Date(year, month, 1, 12, 0, 0);
  const firstDayOfWeek = firstOfMonth.getDay(); // 0 = Sun .. 6 = Sat
  const leadingDays = weekStartsOn === 'sunday' ? firstDayOfWeek : (firstDayOfWeek + 6) % 7;

  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const totalCells = Math.ceil((leadingDays + daysInMonth) / 7) * 7;
  const todayKey = dateToKey(today);

  const cells: CalendarCell[] = [];
  for (let offset = 0; offset < totalCells; offset += 1) {
    const dayOffset = offset - leadingDays;
    const date = new Date(year, month, 1 + dayOffset, 12, 0, 0);
    const key = dateToKey(date);
    const dayOfWeek = date.getDay();
    const isCurrentMonth = date.getMonth() === month && date.getFullYear() === year;
    const lunar = getLunarDateInfo(date);
    const solarTerm = getSolarTerm(date);
    const holiday = getHolidayBadge(date);

    let subLabel = '';
    let isHighlightLabel = false;
    if (solarTerm) {
      subLabel = solarTerm;
      isHighlightLabel = true;
    } else if (lunar?.festival) {
      subLabel = lunar.festival;
      isHighlightLabel = true;
    } else if (lunar?.shortLabel) {
      subLabel = lunar.shortLabel;
    }

    cells.push({
      key,
      date,
      day: date.getDate(),
      isCurrentMonth,
      isToday: key === todayKey,
      isWeekend: dayOfWeek === 0 || dayOfWeek === 6,
      lunar,
      solarTerm,
      holiday,
      subLabel,
      isHighlightLabel,
    });
  }

  return cells;
}
