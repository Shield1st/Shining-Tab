import type { AccentColorId, CountdownEvent } from '../../store/migrations';

const MS_PER_DAY = 86_400_000;

export interface ParsedCalendarDate {
  year: number;
  month: number;
  day: number;
}

export type CountdownDisplayStatus = 'upcoming' | 'today' | 'past' | 'elapsed';

export interface EvaluatedCountdown {
  event: CountdownEvent;
  status: CountdownDisplayStatus;
  days: number;
  /** Compact prefix for hero layout, e.g. '还有' | '已过' | '已满' | '' */
  prefix: string;
  /** Concise Simplified Chinese label, e.g. '还有 12 天' | '就是今天' | '已过 3 天' | '已满 100 天' */
  label: string;
  /** Resolved local YYYY-MM-DD target date (rolled forward for yearly countdowns). */
  effectiveTargetDate: string;
  /** 0–100 completion percentage when applicable, otherwise null. */
  progress: number | null;
}

export interface CountdownAccentStyle {
  id: AccentColorId;
  name: string;
  text: string;
  badgeBg: string;
  barFill: string;
  swatch: string;
  ring: string;
}

export const COUNTDOWN_ACCENT_STYLES: Record<AccentColorId, CountdownAccentStyle> = {
  indigo: {
    id: 'indigo',
    name: '靛蓝',
    text: 'text-indigo-600 dark:text-indigo-300',
    badgeBg: 'bg-indigo-500/15 text-indigo-700 dark:bg-indigo-400/20 dark:text-indigo-200',
    barFill: 'bg-indigo-500 dark:bg-indigo-400',
    swatch: 'bg-indigo-500',
    ring: 'ring-indigo-500',
  },
  sky: {
    id: 'sky',
    name: '晴空',
    text: 'text-sky-600 dark:text-sky-300',
    badgeBg: 'bg-sky-500/15 text-sky-700 dark:bg-sky-400/20 dark:text-sky-200',
    barFill: 'bg-sky-500 dark:bg-sky-400',
    swatch: 'bg-sky-500',
    ring: 'ring-sky-500',
  },
  emerald: {
    id: 'emerald',
    name: '翠绿',
    text: 'text-emerald-600 dark:text-emerald-300',
    badgeBg: 'bg-emerald-500/15 text-emerald-700 dark:bg-emerald-400/20 dark:text-emerald-200',
    barFill: 'bg-emerald-500 dark:bg-emerald-400',
    swatch: 'bg-emerald-500',
    ring: 'ring-emerald-500',
  },
  amber: {
    id: 'amber',
    name: '琥珀',
    text: 'text-amber-600 dark:text-amber-300',
    badgeBg: 'bg-amber-500/15 text-amber-700 dark:bg-amber-400/20 dark:text-amber-200',
    barFill: 'bg-amber-500 dark:bg-amber-400',
    swatch: 'bg-amber-500',
    ring: 'ring-amber-500',
  },
  rose: {
    id: 'rose',
    name: '玫瑰',
    text: 'text-rose-600 dark:text-rose-300',
    badgeBg: 'bg-rose-500/15 text-rose-700 dark:bg-rose-400/20 dark:text-rose-200',
    barFill: 'bg-rose-500 dark:bg-rose-400',
    swatch: 'bg-rose-500',
    ring: 'ring-rose-500',
  },
  violet: {
    id: 'violet',
    name: '紫罗兰',
    text: 'text-violet-600 dark:text-violet-300',
    badgeBg: 'bg-violet-500/15 text-violet-700 dark:bg-violet-400/20 dark:text-violet-200',
    barFill: 'bg-violet-500 dark:bg-violet-400',
    swatch: 'bg-violet-500',
    ring: 'ring-violet-500',
  },
};

export const COUNTDOWN_ACCENT_LIST: readonly CountdownAccentStyle[] = [
  COUNTDOWN_ACCENT_STYLES.indigo,
  COUNTDOWN_ACCENT_STYLES.sky,
  COUNTDOWN_ACCENT_STYLES.emerald,
  COUNTDOWN_ACCENT_STYLES.amber,
  COUNTDOWN_ACCENT_STYLES.rose,
  COUNTDOWN_ACCENT_STYLES.violet,
];

export const COUNTDOWN_EMOJI_PRESETS = [
  '🎯',
  '🎂',
  '🎓',
  '✈️',
  '💍',
  '💼',
  '🎉',
  '❤️',
  '🔥',
  '📅',
  '🏆',
  '🌟',
] as const;

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

/** Formats a Date instance using local calendar components as YYYY-MM-DD. */
export function formatLocalDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** Formats a local YYYY-MM-DD date string for display (YYYY.MM.DD). */
export function formatDisplayDate(dateStr: string): string {
  return dateStr.replace(/-/g, '.');
}

/** Parses a strict YYYY-MM-DD calendar date string, rejecting impossible dates like 2025-02-29. */
export function parseLocalDate(dateStr: string): ParsedCalendarDate | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const probe = new Date(year, month - 1, day);
  if (
    probe.getFullYear() !== year ||
    probe.getMonth() !== month - 1 ||
    probe.getDate() !== day
  ) {
    return null;
  }
  return { year, month, day };
}

function toUtcDayNumber(parsed: ParsedCalendarDate): number {
  return Math.floor(Date.UTC(parsed.year, parsed.month - 1, parsed.day) / MS_PER_DAY);
}

/**
 * Whole-day calendar difference (toDate - fromDate) using calendar components
 * rather than raw timestamps, avoiding DST and timezone off-by-one errors.
 */
export function diffCalendarDays(fromDate: string, toDate: string): number {
  const from = parseLocalDate(fromDate);
  const to = parseLocalDate(toDate);
  if (!from || !to) return 0;
  return toUtcDayNumber(to) - toUtcDayNumber(from);
}

/**
 * Resolves a month/day occurrence in a given year, clamping Feb 29 to Feb 28 in non-leap years.
 */
export function resolveAnnualOccurrence(year: number, month: number, day: number): string {
  const clampedDay = month === 2 && day === 29 && !isLeapYear(year) ? 28 : day;
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(clampedDay).padStart(2, '0')}`;
}

function clampPercent(value: number): number {
  return Math.min(100, Math.max(0, Math.round(value)));
}

/** Computes display status, whole-day count, Chinese copy, and progress ratio for a countdown/anniversary event. */
export function evaluateCountdownEvent(event: CountdownEvent, now: Date): EvaluatedCountdown {
  const todayStr = formatLocalDate(now);
  const parsedTarget = parseLocalDate(event.targetDate);
  if (!parsedTarget) {
    return {
      event,
      status: 'today',
      days: 0,
      prefix: '',
      label: '就是今天',
      effectiveTargetDate: todayStr,
      progress: null,
    };
  }

  if (event.mode === 'anniversary') {
    const delta = diffCalendarDays(todayStr, event.targetDate);
    if (delta > 0) {
      let progress: number | null = null;
      if (parseLocalDate(event.createdAt)) {
        const total = diffCalendarDays(event.createdAt, event.targetDate);
        if (total > 0) {
          const elapsed = diffCalendarDays(event.createdAt, todayStr);
          progress = clampPercent((elapsed / total) * 100);
        }
      }
      return {
        event,
        status: 'upcoming',
        days: delta,
        prefix: '还有',
        label: `还有 ${delta} 天`,
        effectiveTargetDate: event.targetDate,
        progress,
      };
    }

    if (delta === 0) {
      return {
        event,
        status: 'today',
        days: 0,
        prefix: '',
        label: '就是今天',
        effectiveTargetDate: event.targetDate,
        progress: event.repeatYearly ? 100 : null,
      };
    }

    const elapsedDays = Math.abs(delta);
    let progress: number | null = null;
    if (event.repeatYearly) {
      const thisYearOcc = resolveAnnualOccurrence(now.getFullYear(), parsedTarget.month, parsedTarget.day);
      const deltaToThisYear = diffCalendarDays(todayStr, thisYearOcc);
      const nextOcc =
        deltaToThisYear >= 0
          ? thisYearOcc
          : resolveAnnualOccurrence(now.getFullYear() + 1, parsedTarget.month, parsedTarget.day);
      const prevOcc =
        deltaToThisYear >= 0
          ? resolveAnnualOccurrence(now.getFullYear() - 1, parsedTarget.month, parsedTarget.day)
          : thisYearOcc;
      const cycleDays = Math.max(1, diffCalendarDays(prevOcc, nextOcc));
      const elapsedInCycle = diffCalendarDays(prevOcc, todayStr);
      progress = deltaToThisYear === 0 ? 100 : clampPercent((elapsedInCycle / cycleDays) * 100);
    }

    return {
      event,
      status: 'elapsed',
      days: elapsedDays,
      prefix: '已满',
      label: `已满 ${elapsedDays} 天`,
      effectiveTargetDate: event.targetDate,
      progress,
    };
  }

  // Countdown mode
  if (event.repeatYearly) {
    const thisYearOcc = resolveAnnualOccurrence(now.getFullYear(), parsedTarget.month, parsedTarget.day);
    const deltaThisYear = diffCalendarDays(todayStr, thisYearOcc);
    const nextOcc =
      deltaThisYear >= 0
        ? thisYearOcc
        : resolveAnnualOccurrence(now.getFullYear() + 1, parsedTarget.month, parsedTarget.day);
    const prevOcc =
      deltaThisYear >= 0
        ? resolveAnnualOccurrence(now.getFullYear() - 1, parsedTarget.month, parsedTarget.day)
        : thisYearOcc;
    const remaining = diffCalendarDays(todayStr, nextOcc);
    const cycleDays = Math.max(1, diffCalendarDays(prevOcc, nextOcc));

    if (remaining === 0) {
      return {
        event,
        status: 'today',
        days: 0,
        prefix: '',
        label: '就是今天',
        effectiveTargetDate: nextOcc,
        progress: 100,
      };
    }

    const elapsedInCycle = diffCalendarDays(prevOcc, todayStr);
    return {
      event,
      status: 'upcoming',
      days: remaining,
      prefix: '还有',
      label: `还有 ${remaining} 天`,
      effectiveTargetDate: nextOcc,
      progress: clampPercent((elapsedInCycle / cycleDays) * 100),
    };
  }

  const delta = diffCalendarDays(todayStr, event.targetDate);
  let progress: number | null = null;
  if (parseLocalDate(event.createdAt)) {
    const total = diffCalendarDays(event.createdAt, event.targetDate);
    if (delta <= 0) {
      progress = 100;
    } else if (total > 0) {
      const elapsed = diffCalendarDays(event.createdAt, todayStr);
      progress = clampPercent((elapsed / total) * 100);
    } else {
      progress = 0;
    }
  }

  if (delta > 0) {
    return {
      event,
      status: 'upcoming',
      days: delta,
      prefix: '还有',
      label: `还有 ${delta} 天`,
      effectiveTargetDate: event.targetDate,
      progress,
    };
  }

  if (delta === 0) {
    return {
      event,
      status: 'today',
      days: 0,
      prefix: '',
      label: '就是今天',
      effectiveTargetDate: event.targetDate,
      progress: progress ?? 100,
    };
  }

  const pastDays = Math.abs(delta);
  return {
    event,
    status: 'past',
    days: pastDays,
    prefix: '已过',
    label: `已过 ${pastDays} 天`,
    effectiveTargetDate: event.targetDate,
    progress,
  };
}

/**
 * Sorts events for the 4×2 multi-event list:
 * 1. Today events (0 days)
 * 2. Upcoming events sorted by nearest date ascending
 * 3. Elapsed anniversaries & past events sorted by smallest day count ascending
 */
export function sortCountdownEvents(
  events: readonly CountdownEvent[],
  now: Date,
): EvaluatedCountdown[] {
  const evaluated = events.map((event, index) => ({
    item: evaluateCountdownEvent(event, now),
    index,
  }));

  const rank = (status: CountdownDisplayStatus): number => {
    switch (status) {
      case 'today':
        return 0;
      case 'upcoming':
        return 1;
      case 'elapsed':
        return 2;
      case 'past':
        return 3;
    }
  };

  evaluated.sort((a, b) => {
    const rankDiff = rank(a.item.status) - rank(b.item.status);
    if (rankDiff !== 0) return rankDiff;
    const dayDiff = a.item.days - b.item.days;
    if (dayDiff !== 0) return dayDiff;
    return a.index - b.index;
  });

  return evaluated.map((entry) => entry.item);
}
