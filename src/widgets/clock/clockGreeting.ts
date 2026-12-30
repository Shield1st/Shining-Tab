/**
 * Pure offline Simplified Chinese time-of-day greeting helpers for clock and Zen views.
 */

export type TimeOfDayGreeting =
  | '凌晨好'
  | '早上好'
  | '上午好'
  | '中午好'
  | '下午好'
  | '晚上好';

/**
 * Maps a local Date's hour (0–23) to a natural Simplified Chinese greeting:
 * - 00:00–04:59 → 凌晨好
 * - 05:00–08:59 → 早上好
 * - 09:00–11:59 → 上午好
 * - 12:00–13:59 → 中午好
 * - 14:00–17:59 → 下午好
 * - 18:00–23:59 → 晚上好
 */
export function getTimeOfDayGreeting(date: Date): TimeOfDayGreeting {
  const hour = date.getHours();
  if (hour < 5) return '凌晨好';
  if (hour < 9) return '早上好';
  if (hour < 12) return '上午好';
  if (hour < 14) return '中午好';
  if (hour < 18) return '下午好';
  return '晚上好';
}

/** Formats a time-of-day greeting with an optional local nickname (e.g. `下午好，林深`). */
export function formatGreeting(date: Date, nickname?: string): string {
  const base = getTimeOfDayGreeting(date);
  const trimmed = nickname?.trim() ?? '';
  return trimmed.length > 0 ? `${base}，${trimmed}` : base;
}
