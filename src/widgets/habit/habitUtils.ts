export interface HabitPreset {
  readonly name: string;
  readonly icon: string;
}

export const HABIT_PRESETS: readonly HabitPreset[] = [
  { name: '喝水', icon: '💧' },
  { name: '运动', icon: '🏃' },
  { name: '阅读', icon: '📖' },
  { name: '早睡', icon: '🌙' },
];

export const DEFAULT_HABIT_ICON = '✨';
export const MAX_HABIT_HISTORY_DAYS = 365;

const DATE_KEY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const WEEKDAY_LABELS = ['日', '一', '二', '三', '四', '五', '六'] as const;

const pad2 = (value: number): string => String(value).padStart(2, '0');

/** Formats a Date into a local calendar YYYY-MM-DD key without UTC conversion. */
export function formatLocalDateKey(date: Date = new Date()): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

/**
 * Parses a local YYYY-MM-DD string into a local midnight Date.
 * Returns null for malformed strings or impossible calendar dates (e.g. 2026-02-29).
 */
export function parseLocalDateKey(dateKey: string): Date | null {
  const match = DATE_KEY_PATTERN.exec(dateKey);
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;

  const parsed = new Date(year, month - 1, day);
  if (
    parsed.getFullYear() !== year ||
    parsed.getMonth() !== month - 1 ||
    parsed.getDate() !== day
  ) {
    return null;
  }
  return parsed;
}

export function isValidDateKey(dateKey: string): boolean {
  return parseLocalDateKey(dateKey) !== null;
}

/** Shifts a Date by a signed number of local calendar days (DST-safe). */
export function shiftLocalDate(date: Date, deltaDays: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + deltaDays);
}

/** Returns the rolling 7 local calendar date keys ending on `now` (oldest to newest). */
export function getLast7DayKeys(now: Date = new Date()): string[] {
  const keys: string[] = [];
  for (let offset = -6; offset <= 0; offset += 1) {
    keys.push(formatLocalDateKey(shiftLocalDate(now, offset)));
  }
  return keys;
}

/** Returns the single-character Simplified Chinese weekday label (日–六) for a date key. */
export function getWeekdayShortLabel(dateKey: string): string {
  const parsed = parseLocalDateKey(dateKey);
  if (!parsed) return '';
  return WEEKDAY_LABELS[parsed.getDay()];
}

/**
 * Filters to valid unique local YYYY-MM-DD keys, sorts ascending, and drops
 * entries strictly older than `maxAgeDays` before `now`'s local calendar date.
 */
export function pruneOldCheckIns(
  checkIns: readonly string[],
  now: Date = new Date(),
  maxAgeDays: number = MAX_HABIT_HISTORY_DAYS,
): string[] {
  const cutoffKey = formatLocalDateKey(shiftLocalDate(now, -maxAgeDays));
  const unique = new Set<string>();
  for (const entry of checkIns) {
    if (typeof entry !== 'string') continue;
    const trimmed = entry.trim();
    if (!isValidDateKey(trimmed)) continue;
    if (trimmed < cutoffKey) continue;
    unique.add(trimmed);
  }
  return Array.from(unique).sort();
}

/**
 * Computes the active streak length as of `now` (local calendar date).
 * If today is checked in, counts consecutive days backwards from today.
 * Otherwise, if yesterday is checked in, counts consecutive days backwards from yesterday.
 */
export function computeCurrentStreak(checkIns: readonly string[], now: Date = new Date()): number {
  const validSet = new Set<string>();
  for (const key of checkIns) {
    if (isValidDateKey(key)) validSet.add(key);
  }
  if (validSet.size === 0) return 0;

  const todayKey = formatLocalDateKey(now);
  const yesterday = shiftLocalDate(now, -1);
  const yesterdayKey = formatLocalDateKey(yesterday);

  let cursor: Date;
  if (validSet.has(todayKey)) {
    cursor = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  } else if (validSet.has(yesterdayKey)) {
    cursor = yesterday;
  } else {
    return 0;
  }

  let streak = 0;
  while (validSet.has(formatLocalDateKey(cursor))) {
    streak += 1;
    cursor = shiftLocalDate(cursor, -1);
  }
  return streak;
}

/** Computes the longest consecutive local-calendar-day streak in `checkIns`. */
export function computeBestStreak(checkIns: readonly string[]): number {
  const unique = new Set<string>();
  for (const key of checkIns) {
    if (isValidDateKey(key)) unique.add(key);
  }
  if (unique.size === 0) return 0;

  const sorted = Array.from(unique).sort();
  let best = 1;
  let current = 1;
  let prevDate = parseLocalDateKey(sorted[0])!;

  for (let i = 1; i < sorted.length; i += 1) {
    const nextKey = sorted[i];
    const expectedKey = formatLocalDateKey(shiftLocalDate(prevDate, 1));
    if (nextKey === expectedKey) {
      current += 1;
      if (current > best) best = current;
    } else {
      current = 1;
    }
    prevDate = parseLocalDateKey(nextKey)!;
  }

  return best;
}
