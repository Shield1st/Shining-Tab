import type { ClockSettings } from './types';

/** Pure text helpers for the clock widget (DESIGN §10.3). */

export interface ClockText {
  /** `HH:mm` in 24-hour mode, `h:mm` in 12-hour mode. */
  main: string;
  /** Zero-padded seconds, always present. */
  seconds: string;
  /** `上午`/`下午` in 12-hour mode, empty otherwise. */
  meridiem: string;
}

const pad2 = (value: number): string => String(value).padStart(2, '0');

const dateFormatter = new Intl.DateTimeFormat('zh-CN', { month: 'long', day: 'numeric' });
const weekdayShortFormatter = new Intl.DateTimeFormat('zh-CN', { weekday: 'short' });
const weekdayLongFormatter = new Intl.DateTimeFormat('zh-CN', { weekday: 'long' });

export function formatTime(date: Date, hour24: boolean): ClockText {
  const hours = date.getHours();
  const minutes = date.getMinutes();
  const seconds = pad2(date.getSeconds());

  if (hour24) {
    return { main: `${pad2(hours)}:${pad2(minutes)}`, seconds, meridiem: '' };
  }

  const hour12 = hours % 12 === 0 ? 12 : hours % 12;
  return {
    main: `${hour12}:${pad2(minutes)}`,
    seconds,
    meridiem: hours < 12 ? '上午' : '下午',
  };
}

interface ZonedDateParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

export interface RelativeOffsetInfo {
  dayLabel: '今天' | '明天' | '昨天';
  /** `本地` when offset is 0, otherwise `+N 小时` / `-N 小时` (supports half-hour zones like `+5.5 小时`). */
  offsetLabel: string;
  /** Compact combined label, e.g. `今天 +1 小时`, `昨天 -15 小时`, or `本地`. */
  summary: string;
  isLocal: boolean;
  diffMinutes: number;
}

const zonedPartsFormatterCache = new Map<string, Intl.DateTimeFormat>();
const validTimeZoneCache = new Map<string, boolean>();

function getZonedPartsFormatter(timeZone: string): Intl.DateTimeFormat {
  let formatter = zonedPartsFormatterCache.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      second: 'numeric',
      hourCycle: 'h23',
    });
    zonedPartsFormatterCache.set(timeZone, formatter);
  }
  return formatter;
}

/** Validates an IANA timezone identifier offline via `Intl.DateTimeFormat`. */
export function isValidTimeZone(timeZone: string): boolean {
  const trimmed = timeZone.trim();
  if (!trimmed) return false;
  const cached = validTimeZoneCache.get(trimmed);
  if (cached !== undefined) return cached;
  try {
    getZonedPartsFormatter(trimmed);
    validTimeZoneCache.set(trimmed, true);
    return true;
  } catch {
    validTimeZoneCache.set(trimmed, false);
    return false;
  }
}

function getLocalParts(date: Date): ZonedDateParts {
  return {
    year: date.getFullYear(),
    month: date.getMonth() + 1,
    day: date.getDate(),
    hour: date.getHours(),
    minute: date.getMinutes(),
    second: date.getSeconds(),
  };
}

function getZonedParts(date: Date, timeZone?: string): ZonedDateParts {
  if (!timeZone || !isValidTimeZone(timeZone)) {
    return getLocalParts(date);
  }
  const parts = getZonedPartsFormatter(timeZone.trim()).formatToParts(date);
  const read = (type: Intl.DateTimeFormatPartTypes): number =>
    Number.parseInt(parts.find((part) => part.type === type)?.value ?? '0', 10);
  const rawHour = read('hour');
  return {
    year: read('year'),
    month: read('month'),
    day: read('day'),
    hour: rawHour === 24 ? 0 : rawHour,
    minute: read('minute'),
    second: read('second'),
  };
}

/**
 * Formats `date` in an optional IANA `timeZone` using `Intl.DateTimeFormat`.
 * Falls back to local browser time when `timeZone` is omitted or invalid.
 */
export function formatTimeInZone(date: Date, hour24: boolean, timeZone?: string): ClockText {
  if (!timeZone || !isValidTimeZone(timeZone)) {
    return formatTime(date, hour24);
  }
  const { hour, minute, second } = getZonedParts(date, timeZone);
  const seconds = pad2(second);
  if (hour24) {
    return { main: `${pad2(hour)}:${pad2(minute)}`, seconds, meridiem: '' };
  }
  const hour12 = hour % 12 === 0 ? 12 : hour % 12;
  return {
    main: `${hour12}:${pad2(minute)}`,
    seconds,
    meridiem: hour < 12 ? '上午' : '下午',
  };
}

/**
 * Computes DST-aware relative calendar day (`今天`/`明天`/`昨天`) and hour offset
 * (`+N 小时`/`-N 小时`/`本地`) of `targetTimeZone` relative to `referenceTimeZone`
 * (defaults to the browser's local timezone).
 */
export function formatRelativeOffset(
  date: Date,
  targetTimeZone: string,
  referenceTimeZone?: string,
): RelativeOffsetInfo {
  const ref = referenceTimeZone ? getZonedParts(date, referenceTimeZone) : getLocalParts(date);
  const target = getZonedParts(date, targetTimeZone);

  const refWallMs = Date.UTC(ref.year, ref.month - 1, ref.day, ref.hour, ref.minute);
  const targetWallMs = Date.UTC(target.year, target.month - 1, target.day, target.hour, target.minute);
  const diffMinutes = Math.round((targetWallMs - refWallMs) / 60_000);

  const refDayMs = Date.UTC(ref.year, ref.month - 1, ref.day);
  const targetDayMs = Date.UTC(target.year, target.month - 1, target.day);
  const dayDiff = Math.round((targetDayMs - refDayMs) / 86_400_000);

  const dayLabel: '今天' | '明天' | '昨天' =
    dayDiff > 0 ? '明天' : dayDiff < 0 ? '昨天' : '今天';

  if (diffMinutes === 0) {
    return {
      dayLabel: '今天',
      offsetLabel: '本地',
      summary: '本地',
      isLocal: true,
      diffMinutes: 0,
    };
  }

  const sign = diffMinutes > 0 ? '+' : '-';
  const absMinutes = Math.abs(diffMinutes);
  const hoursValue =
    absMinutes % 60 === 0
      ? String(absMinutes / 60)
      : String(Number((absMinutes / 60).toFixed(2)));
  const offsetLabel = `${sign}${hoursValue} 小时`;

  return {
    dayLabel,
    offsetLabel,
    summary: `${dayLabel} ${offsetLabel}`,
    isLocal: false,
    diffMinutes,
  };
}

/** `11月16日` */
export function formatDate(date: Date): string {
  return dateFormatter.format(date);
}

/** `周一` */
export function weekdayShort(date: Date): string {
  return weekdayShortFormatter.format(date);
}

/** `星期一` */
export function weekdayLong(date: Date): string {
  return weekdayLongFormatter.format(date);
}

let lunarFormatter: Intl.DateTimeFormat | null = null;
let cachedLunarDayKey: string | null = null;
let cachedLunarValue: string | null = null;

const LUNAR_DAY_TENS = ['初', '十', '廿', '三'];
const CHINESE_DIGITS = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];

/** 1–30 → 初一…初十、十一…十九、二十、廿一…廿九、三十 */
export function lunarDayName(day: number): string {
  if (!Number.isInteger(day) || day < 1 || day > 30) return '';
  if (day === 10) return '初十';
  if (day === 20) return '二十';
  if (day === 30) return '三十';
  return LUNAR_DAY_TENS[Math.floor(day / 10)] + CHINESE_DIGITS[day % 10];
}

/**
 * Chinese lunar month/day, e.g. `十月初九`, `闰六月十五`, `正月初一`.
 * Month name comes from Intl (`zh-CN-u-ca-chinese`, already Chinese, incl. 闰); the day is
 * converted to traditional form because Chromium emits Arabic digits (`十月9日`). `null` when unsupported.
 */
export function lunarText(date: Date): string | null {
  if (Number.isNaN(date.getTime())) return null;

  const dayKey = `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
  if (dayKey === cachedLunarDayKey) return cachedLunarValue;

  let result: string | null = null;
  try {
    lunarFormatter ??= new Intl.DateTimeFormat('zh-CN-u-ca-chinese', {
      month: 'long',
      day: 'numeric',
    });
    const parts = lunarFormatter.formatToParts(date);
    const month = parts.find((part) => part.type === 'month')?.value.trim();
    const dayRaw = parts.find((part) => part.type === 'day')?.value.trim();
    if (month && dayRaw) {
      const dayNumber = Number.parseInt(dayRaw, 10);
      const day = Number.isNaN(dayNumber) ? dayRaw.replace(/日$/, '') : lunarDayName(dayNumber);
      if (day) {
        result = `${month.endsWith('月') ? month : `${month}月`}${day}`;
      }
    }
  } catch {
    result = null;
  }

  cachedLunarDayKey = dayKey;
  cachedLunarValue = result;
  return result;
}


export interface ClockFontMode {
  hour24: boolean;
  showSeconds: boolean;
  showLunar?: boolean;
  showGreeting?: boolean;
  showQuote?: boolean;
}

/**
 * Mode-aware container-query font size for 2×2 MinimalClock.
 * Preserves min(34cqw, 40cqh) for 24-hour mode without seconds and steps down
 * the cqw/cqh caps when meridiem (`上午`/`下午`), seconds, greeting, quote, or
 * lunar lines are active so all rows fit cleanly inside the 2×2 cell across S = 44–160px.
 */
export function minimalClockTimeFontSize({
  hour24,
  showSeconds,
  showLunar = false,
  showGreeting = false,
  showQuote = false,
}: ClockFontMode): string {
  const extraLines = (showGreeting ? 1 : 0) + (showQuote ? 1 : 0);

  if (extraLines >= 2) {
    const cqhCap = showLunar ? '26cqh' : '28cqh';
    if (hour24 && !showSeconds) return `min(26cqw, ${cqhCap})`;
    if (hour24 && showSeconds) return `min(23cqw, ${cqhCap})`;
    if (!hour24 && !showSeconds) return `min(22cqw, ${cqhCap})`;
    return `min(20cqw, ${cqhCap})`;
  }

  if (extraLines === 1) {
    if (hour24 && !showSeconds) return 'min(30cqw, 32cqh)';
    if (hour24 && showSeconds) return 'min(25cqw, 32cqh)';
    if (!hour24 && !showSeconds) return 'min(24cqw, 32cqh)';
    return 'min(21cqw, 32cqh)';
  }

  if (hour24 && !showSeconds) return 'min(34cqw, 40cqh)';
  if (hour24 && showSeconds) return 'min(28cqw, 40cqh)';
  if (!hour24 && !showSeconds) return 'min(26cqw, 40cqh)';
  return 'min(23cqw, 40cqh)';
}

/**
 * Mode-aware container-query font size for 4×2 WideClock (measured against the
 * full widget container). Keeps the wide banner visibly larger than 2×2 MinimalClock
 * while fitting cleanly inside the left 60% column without colliding with the right column.
 */
export function wideClockTimeFontSize({ hour24, showSeconds }: ClockFontMode): string {
  if (hour24 && !showSeconds) return 'min(21cqw, 70cqh)';
  if (hour24 && showSeconds) return 'min(18cqw, 70cqh)';
  if (!hour24 && !showSeconds) return 'min(16.5cqw, 70cqh)';
  return 'min(14.5cqw, 70cqh)';
}

export const hourAngle = (date: Date): number =>
  (date.getHours() % 12) * 30 + date.getMinutes() * 0.5;

export const minuteAngle = (date: Date): number => date.getMinutes() * 6 + date.getSeconds() * 0.1;

export const secondAngle = (date: Date): number => date.getSeconds() * 6;

export const isHourHandWrapping = (date: Date): boolean => hourAngle(date) === 0;

export const isMinuteHandWrapping = (date: Date): boolean => minuteAngle(date) === 0;

export const isSecondHandWrapping = (date: Date): boolean => date.getSeconds() === 0;

/** Accessible Simplified Chinese time and date summary for clock widget views. */
export function formatClockAriaLabel(date: Date, settings: ClockSettings): string {
  const time = formatTime(date, settings.hour24);
  const timeText = `${time.meridiem}${time.main}${settings.showSeconds ? `:${time.seconds}` : ''}`;
  const parts = [`当前时间 ${timeText}`, `${formatDate(date)} ${weekdayLong(date)}`];
  if (settings.showLunar) {
    const lunar = lunarText(date);
    if (lunar) parts.push(`农历${lunar}`);
  }
  return parts.join('，');
}
