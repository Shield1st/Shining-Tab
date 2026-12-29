/**
 * Weather colours are CSS variables set by WeatherCard, so the same views render both styles:
 * 'card' (white on the §10.4 gradients) and 'minimal' (wallpaper tone like the clock, §10.4 revised).
 */
export const MUTED = 'var(--wx-muted)';
export const LINE = 'var(--wx-line)';
export const TRACK = 'var(--wx-track)';

/** km/h → Beaufort scale (中国气象局风力等级). */
export function beaufort(kmh: number): number {
  const limits = [1, 6, 12, 20, 29, 39, 50, 62, 75, 89, 103, 118];
  const level = limits.findIndex((limit) => kmh < limit);
  return level === -1 ? 12 : level;
}

export const round = (value: number) => Math.round(value);

const pad = (value: number) => String(value).padStart(2, '0');
const localDateKey = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
const weekdayFormatter = new Intl.DateTimeFormat('zh-CN', { weekday: 'short' });

/**
 * Forecast row label relative to the *current* local date (DESIGN §10.4.1): 今天 / 昨天 / 周X.
 * Cached data from yesterday therefore reads 昨天、今天、周X… until fresh data arrives.
 */
export function relativeDayLabel(isoDate: string, now: Date = new Date()): string {
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  if (isoDate === localDateKey(now)) return '今天';
  if (isoDate === localDateKey(yesterday)) return '昨天';
  return weekdayFormatter.format(new Date(`${isoDate}T00:00:00`));
}
