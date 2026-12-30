import { lunarDayName } from '../clock/clockText';

export interface LunarDateInfo {
  /** Traditional lunar month name, e.g. `正月`, `六月`, `闰六月`, `腊月`. */
  monthName: string;
  /** 1–12 lunar month number (0 if parsing failed). */
  monthNumber: number;
  isLeapMonth: boolean;
  /** 1–30 lunar day number. */
  day: number;
  /** Traditional lunar day name, e.g. `初一`, `十五`, `廿九`. */
  dayName: string;
  /** Combined traditional lunar string, e.g. `正月初一`, `闰六月十五`. */
  fullText: string;
  /** Compact cell label: month name on 初一 (e.g. `闰六月`), otherwise day name. */
  shortLabel: string;
  /** Traditional Chinese lunar or fixed festival name if this date is one. */
  festival: string | null;
}

const MONTH_NAME_TO_NUMBER: Record<string, number> = {
  正: 1,
  一: 1,
  二: 2,
  三: 3,
  四: 4,
  五: 5,
  六: 6,
  七: 7,
  八: 8,
  九: 9,
  十: 10,
  冬: 11,
  十一: 11,
  腊: 12,
  十二: 12,
};

const LUNAR_FESTIVALS: Record<string, string> = {
  '1-1': '春节',
  '1-15': '元宵',
  '5-5': '端午',
  '7-7': '七夕',
  '8-15': '中秋',
  '9-9': '重阳',
  '12-8': '腊八',
};

const GREGORIAN_FESTIVALS: Record<string, string> = {
  '1-1': '元旦',
  '5-1': '劳动节',
  '10-1': '国庆节',
};

const MAX_CACHE_SIZE = 512;

let lunarFormatter: Intl.DateTimeFormat | null = null;
const rawLunarCache = new Map<string, Omit<LunarDateInfo, 'festival'> | null>();
const fullLunarCache = new Map<string, LunarDateInfo | null>();

export function formatDateKey(year: number, month: number, day: number): string {
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function dateToKey(date: Date): string {
  return formatDateKey(date.getFullYear(), date.getMonth() + 1, date.getDate());
}

function parseMonthNumber(monthName: string): { monthNumber: number; isLeapMonth: boolean } {
  const isLeapMonth = monthName.startsWith('闰');
  const stripped = monthName.replace(/^闰/, '').replace(/月$/, '').trim();
  const mapped = MONTH_NAME_TO_NUMBER[stripped];
  if (mapped) return { monthNumber: mapped, isLeapMonth };
  const numeric = Number.parseInt(stripped, 10);
  if (Number.isInteger(numeric) && numeric >= 1 && numeric <= 12) {
    return { monthNumber: numeric, isLeapMonth };
  }
  return { monthNumber: 0, isLeapMonth };
}

function getRawLunarInfo(year: number, month: number, day: number): Omit<LunarDateInfo, 'festival'> | null {
  const key = formatDateKey(year, month, day);
  if (rawLunarCache.has(key)) {
    return rawLunarCache.get(key) ?? null;
  }

  let result: Omit<LunarDateInfo, 'festival'> | null = null;
  try {
    lunarFormatter ??= new Intl.DateTimeFormat('zh-CN-u-ca-chinese', {
      month: 'long',
      day: 'numeric',
    });
    // Use local noon to avoid DST boundary shifts.
    const safeDate = new Date(year, month - 1, day, 12, 0, 0);
    if (!Number.isNaN(safeDate.getTime())) {
      const parts = lunarFormatter.formatToParts(safeDate);
      const monthRaw = parts.find((part) => part.type === 'month')?.value.trim();
      const dayRaw = parts.find((part) => part.type === 'day')?.value.trim();
      if (monthRaw && dayRaw) {
        const monthName = monthRaw.endsWith('月') ? monthRaw : `${monthRaw}月`;
        const dayNumber = Number.parseInt(dayRaw, 10);
        const dayName = Number.isNaN(dayNumber) ? dayRaw.replace(/日$/, '') : lunarDayName(dayNumber);
        if (dayName) {
          const { monthNumber, isLeapMonth } = parseMonthNumber(monthName);
          const resolvedDay = Number.isNaN(dayNumber) ? 0 : dayNumber;
          result = {
            monthName,
            monthNumber,
            isLeapMonth,
            day: resolvedDay,
            dayName,
            fullText: `${monthName}${dayName}`,
            shortLabel: resolvedDay === 1 ? monthName : dayName,
          };
        }
      }
    }
  } catch {
    result = null;
  }

  if (rawLunarCache.size >= MAX_CACHE_SIZE) {
    rawLunarCache.clear();
  }
  rawLunarCache.set(key, result);
  return result;
}

/**
 * Pure offline lunar date lookup backed by `Intl.DateTimeFormat('zh-CN-u-ca-chinese')`.
 * Returns `null` only if the date is invalid or the runtime lacks Chinese calendar support.
 */
export function getLunarDateInfo(date: Date): LunarDateInfo | null {
  if (Number.isNaN(date.getTime())) return null;

  const year = date.getFullYear();
  const month = date.getMonth() + 1;
  const day = date.getDate();
  const key = formatDateKey(year, month, day);

  if (fullLunarCache.has(key)) {
    return fullLunarCache.get(key) ?? null;
  }

  const raw = getRawLunarInfo(year, month, day);
  if (!raw) {
    fullLunarCache.set(key, null);
    return null;
  }

  let festival: string | null = null;
  if (!raw.isLeapMonth && raw.monthNumber > 0 && raw.day > 0) {
    festival = LUNAR_FESTIVALS[`${raw.monthNumber}-${raw.day}`] ?? null;

    // 除夕 is the last day of 腊月 (either 廿九 or 三十), identified by tomorrow being 正月初一.
    if (!festival && raw.monthNumber === 12 && raw.day >= 29) {
      const tomorrow = new Date(year, month - 1, day + 1, 12, 0, 0);
      const nextRaw = getRawLunarInfo(
        tomorrow.getFullYear(),
        tomorrow.getMonth() + 1,
        tomorrow.getDate(),
      );
      if (nextRaw && !nextRaw.isLeapMonth && nextRaw.monthNumber === 1 && nextRaw.day === 1) {
        festival = '除夕';
      }
    }
  }

  if (!festival) {
    festival = GREGORIAN_FESTIVALS[`${month}-${day}`] ?? null;
  }

  const info: LunarDateInfo = { ...raw, festival };
  if (fullLunarCache.size >= MAX_CACHE_SIZE) {
    fullLunarCache.clear();
  }
  fullLunarCache.set(key, info);
  return info;
}
