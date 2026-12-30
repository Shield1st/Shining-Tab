import { dateToKey } from './lunar';

export type HolidayBadgeType = 'rest' | 'work';

export interface HolidayBadge {
  type: HolidayBadgeType;
  label: '休' | '班';
  name: string;
}

export interface HolidayCountdown {
  name: string;
  /** Number of days from `today` until the first rest day of the holiday (0 if currently on holiday). */
  daysUntil: number;
  isToday: boolean;
}

interface HolidayBlock {
  name: string;
  /** First rest day in `YYYY-MM-DD` format. */
  start: string;
  /** Last rest day (inclusive) in `YYYY-MM-DD` format. */
  end: string;
  /** Adjusted makeup workdays (`班`) in `YYYY-MM-DD` format. */
  workdays?: readonly string[];
}

/**
 * Compact static statutory holiday & adjusted-workday schedule for China (2025–2027).
 * Uncovered years degrade gracefully: lunar dates and 24 solar terms remain active
 * while holiday badges and countdowns are omitted without error.
 */
const HOLIDAY_SCHEDULE_BY_YEAR: Readonly<Record<number, readonly HolidayBlock[]>> = {
  2025: [
    { name: '元旦', start: '2025-01-01', end: '2025-01-01' },
    {
      name: '春节',
      start: '2025-01-28',
      end: '2025-02-04',
      workdays: ['2025-01-26', '2025-02-08'],
    },
    { name: '清明节', start: '2025-04-04', end: '2025-04-06' },
    { name: '劳动节', start: '2025-05-01', end: '2025-05-05', workdays: ['2025-04-27'] },
    { name: '端午节', start: '2025-05-31', end: '2025-06-02' },
    {
      name: '国庆中秋',
      start: '2025-10-01',
      end: '2025-10-08',
      workdays: ['2025-09-28', '2025-10-11'],
    },
  ],
  2026: [
    { name: '元旦', start: '2026-01-01', end: '2026-01-03', workdays: ['2026-01-04'] },
    {
      name: '春节',
      start: '2026-02-15',
      end: '2026-02-23',
      workdays: ['2026-02-14', '2026-02-28'],
    },
    { name: '清明节', start: '2026-04-04', end: '2026-04-06' },
    { name: '劳动节', start: '2026-05-01', end: '2026-05-05', workdays: ['2026-05-09'] },
    { name: '端午节', start: '2026-06-19', end: '2026-06-21' },
    { name: '中秋节', start: '2026-09-25', end: '2026-09-27' },
    {
      name: '国庆节',
      start: '2026-10-01',
      end: '2026-10-07',
      workdays: ['2026-09-20', '2026-10-10'],
    },
  ],
  2027: [
    { name: '元旦', start: '2027-01-01', end: '2027-01-03' },
    {
      name: '春节',
      start: '2027-02-05',
      end: '2027-02-11',
      workdays: ['2027-01-31', '2027-02-14'],
    },
    { name: '清明节', start: '2027-04-03', end: '2027-04-05' },
    {
      name: '劳动节',
      start: '2027-05-01',
      end: '2027-05-05',
      workdays: ['2027-04-25', '2027-05-08'],
    },
    { name: '端午节', start: '2027-06-09', end: '2027-06-11', workdays: ['2027-06-12'] },
    { name: '中秋节', start: '2027-09-15', end: '2027-09-17', workdays: ['2027-09-18'] },
    {
      name: '国庆节',
      start: '2027-10-01',
      end: '2027-10-07',
      workdays: ['2027-09-26', '2027-10-09'],
    },
  ],
};

const COVERED_YEARS = Object.keys(HOLIDAY_SCHEDULE_BY_YEAR)
  .map(Number)
  .sort((a, b) => a - b);

function parseDateKeyUtcMs(key: string): number {
  const [y, m, d] = key.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

function toLocalMidnightUtcMs(date: Date): number {
  return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
}

const BADGE_BY_DATE_KEY: ReadonlyMap<string, HolidayBadge> = (() => {
  const map = new Map<string, HolidayBadge>();
  const MS_PER_DAY = 86_400_000;

  for (const year of COVERED_YEARS) {
    const blocks = HOLIDAY_SCHEDULE_BY_YEAR[year];
    for (const block of blocks) {
      const startMs = parseDateKeyUtcMs(block.start);
      const endMs = parseDateKeyUtcMs(block.end);
      for (let ms = startMs; ms <= endMs; ms += MS_PER_DAY) {
        const d = new Date(ms);
        const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(
          d.getUTCDate(),
        ).padStart(2, '0')}`;
        map.set(key, { type: 'rest', label: '休', name: block.name });
      }
      for (const workKey of block.workdays ?? []) {
        map.set(workKey, { type: 'work', label: '班', name: block.name });
      }
    }
  }

  return map;
})();

interface IndexedHolidayStart {
  name: string;
  startKey: string;
  startMs: number;
}

const SORTED_HOLIDAY_STARTS: readonly IndexedHolidayStart[] = (() => {
  const list: IndexedHolidayStart[] = [];
  for (const year of COVERED_YEARS) {
    for (const block of HOLIDAY_SCHEDULE_BY_YEAR[year]) {
      list.push({
        name: block.name,
        startKey: block.start,
        startMs: parseDateKeyUtcMs(block.start),
      });
    }
  }
  return list.sort((a, b) => a.startMs - b.startMs);
})();

export function isYearCoveredByHolidays(year: number): boolean {
  return Object.prototype.hasOwnProperty.call(HOLIDAY_SCHEDULE_BY_YEAR, year);
}

/** Returns `休` / `班` badge info for `date`, or `null` when normal day or uncovered year. */
export function getHolidayBadge(date: Date): HolidayBadge | null {
  if (Number.isNaN(date.getTime())) return null;
  return BADGE_BY_DATE_KEY.get(dateToKey(date)) ?? null;
}

/**
 * Computes the next statutory holiday countdown from `today`.
 * - If `today` is already a statutory rest day, returns `{ name, daysUntil: 0, isToday: true }`.
 * - Otherwise returns the nearest upcoming holiday block in the bundled schedule.
 * - Returns `null` if `today` is outside the bundled years with no upcoming holiday available.
 */
export function getNextHolidayCountdown(today: Date): HolidayCountdown | null {
  if (Number.isNaN(today.getTime())) return null;

  const badge = getHolidayBadge(today);
  if (badge?.type === 'rest') {
    return { name: badge.name, daysUntil: 0, isToday: true };
  }

  // Gracefully omit countdown if today is outside our covered years.
  if (!isYearCoveredByHolidays(today.getFullYear())) {
    return null;
  }

  const todayMs = toLocalMidnightUtcMs(today);
  const MS_PER_DAY = 86_400_000;

  for (const entry of SORTED_HOLIDAY_STARTS) {
    if (entry.startMs > todayMs) {
      const daysUntil = Math.round((entry.startMs - todayMs) / MS_PER_DAY);
      return { name: entry.name, daysUntil, isToday: false };
    }
  }

  return null;
}

export function formatHolidayCountdown(countdown: HolidayCountdown | null): string | null {
  if (!countdown) return null;
  if (countdown.isToday) return `${countdown.name}假期中`;
  return `距${countdown.name}还有 ${countdown.daysUntil} 天`;
}
