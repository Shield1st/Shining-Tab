import type { CalendarSettings } from '../../store/migrations';
import { weekdayShort } from '../clock/clockText';
import { formatHolidayCountdown, getHolidayBadge, getNextHolidayCountdown } from './holidays';
import { getLunarDateInfo } from './lunar';
import { getSolarTerm } from './solarTerms';

interface CompactCalendarProps {
  now: Date;
  settings: CalendarSettings;
}

/** 2×2 compact calendar card showing today's date, lunar date, solar term, and next holiday countdown. */
export function CompactCalendar({ now, settings }: CompactCalendarProps) {
  const month = now.getMonth() + 1;
  const day = now.getDate();
  const weekday = weekdayShort(now);
  const lunar = settings.showLunar ? getLunarDateInfo(now) : null;
  const solarTerm = settings.showLunar ? getSolarTerm(now) : null;
  const badge = settings.showHolidays ? getHolidayBadge(now) : null;
  const countdownText = settings.showHolidays
    ? formatHolidayCountdown(getNextHolidayCountdown(now))
    : null;
  const highlightTag = solarTerm ?? lunar?.festival ?? null;

  return (
    <div
      data-testid="calendar-compact"
      className="flex h-full w-full flex-col justify-between overflow-hidden select-none text-zinc-900 dark:text-zinc-100"
      style={{
        containerType: 'size',
        padding: 'clamp(0.5rem, 8cqh, 1.125rem)',
      }}
    >
      <div className="flex items-center justify-between gap-1">
        <span
          className="truncate font-semibold tracking-tight text-rose-600 dark:text-rose-400"
          style={{ fontSize: 'clamp(0.6875rem, 10cqh, 0.875rem)' }}
        >
          {month}月 · {weekday}
        </span>
        {badge && (
          <span
            data-testid="calendar-today-badge"
            className={
              badge.type === 'rest'
                ? 'shrink-0 rounded-full bg-emerald-500/15 px-1.5 py-0.5 font-semibold leading-none text-emerald-700 dark:bg-emerald-400/20 dark:text-emerald-300'
                : 'shrink-0 rounded-full bg-amber-500/15 px-1.5 py-0.5 font-semibold leading-none text-amber-700 dark:bg-amber-400/20 dark:text-amber-300'
            }
            style={{ fontSize: 'clamp(0.5625rem, 8cqh, 0.6875rem)' }}
          >
            {badge.label}
          </span>
        )}
      </div>

      <div className="flex min-h-0 flex-1 items-center justify-center">
        <span
          data-testid="calendar-today-day"
          className="font-bold tabular-nums leading-none tracking-tight"
          style={{ fontSize: 'clamp(1.75rem, 38cqh, 4.25rem)' }}
        >
          {day}
        </span>
      </div>

      <div className="flex flex-col items-center gap-0.5 text-center">
        {lunar && (
          <div
            data-testid="calendar-today-lunar"
            className="flex max-w-full items-center justify-center gap-1 truncate font-medium text-zinc-700 dark:text-zinc-200"
            style={{ fontSize: 'clamp(0.625rem, 9.5cqh, 0.8125rem)' }}
          >
            <span className="truncate">{lunar.fullText}</span>
            {highlightTag && (
              <span
                data-testid="calendar-today-highlight"
                className="shrink-0 rounded bg-rose-500/15 px-1 py-0.5 font-semibold leading-none text-rose-600 dark:bg-rose-400/20 dark:text-rose-300"
                style={{ fontSize: 'clamp(0.5625rem, 8cqh, 0.6875rem)' }}
              >
                {highlightTag}
              </span>
            )}
          </div>
        )}

        {countdownText && (
          <div
            data-testid="calendar-holiday-countdown"
            className="max-w-full truncate text-zinc-500 dark:text-zinc-400"
            style={{ fontSize: 'clamp(0.5625rem, 8cqh, 0.75rem)' }}
          >
            {countdownText}
          </div>
        )}
      </div>
    </div>
  );
}
