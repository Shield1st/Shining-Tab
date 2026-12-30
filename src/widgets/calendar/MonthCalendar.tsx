import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import clsx from 'clsx';
import type { CalendarSettings } from '../../store/migrations';
import { buildMonthGrid, getWeekdayHeaders } from './calendarGrid';
import { formatHolidayCountdown, getNextHolidayCountdown } from './holidays';
import { dateToKey, getLunarDateInfo } from './lunar';
import { getSolarTerm } from './solarTerms';

interface MonthCalendarProps {
  now: Date;
  settings: CalendarSettings;
  density: 'compact' | 'full';
}

interface ViewedMonth {
  year: number;
  month: number;
}

/** 4×2 (`compact`) and 4×4 (`full`) monthly calendar views with offline lunar, solar terms, and holiday badges. */
export function MonthCalendar({ now, settings, density }: MonthCalendarProps) {
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth();
  const todayKey = dateToKey(now);

  // `null` means follow the current month automatically (including across midnight month rollovers).
  const [viewedMonth, setViewedMonth] = useState<ViewedMonth | null>(null);

  const displayYear = viewedMonth?.year ?? currentYear;
  const displayMonth = viewedMonth?.month ?? currentMonth;
  const isViewingCurrentMonth = displayYear === currentYear && displayMonth === currentMonth;

  const weekdayHeaders = useMemo(
    () => getWeekdayHeaders(settings.weekStartsOn),
    [settings.weekStartsOn],
  );

  const cells = useMemo(
    () => buildMonthGrid(displayYear, displayMonth, now, settings.weekStartsOn),
    // Rebuild only when the viewed month, calendar day key, or week start changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [displayYear, displayMonth, todayKey, settings.weekStartsOn],
  );

  const rowCount = cells.length / 7;
  const isFull = density === 'full';

  const footerSummary = useMemo(() => {
    if (!isFull) return null;
    const parts: string[] = [];
    if (settings.showLunar) {
      const lunar = getLunarDateInfo(now);
      const solarTerm = getSolarTerm(now);
      if (lunar) parts.push(`农历${lunar.fullText}`);
      if (solarTerm) parts.push(solarTerm);
    }
    if (settings.showHolidays) {
      const countdown = formatHolidayCountdown(getNextHolidayCountdown(now));
      if (countdown) parts.push(countdown);
    }
    return parts.length > 0 ? parts.join(' · ') : null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isFull, todayKey, settings.showLunar, settings.showHolidays]);

  const stepMonth = (delta: number) => {
    const nextDate = new Date(displayYear, displayMonth + delta, 1, 12, 0, 0);
    const nextYear = nextDate.getFullYear();
    const nextMonth = nextDate.getMonth();
    if (nextYear === currentYear && nextMonth === currentMonth) {
      setViewedMonth(null);
    } else {
      setViewedMonth({ year: nextYear, month: nextMonth });
    }
  };

  return (
    <div
      data-testid={isFull ? 'calendar-full' : 'calendar-month'}
      className="flex h-full w-full flex-col overflow-hidden select-none text-zinc-900 dark:text-zinc-100"
      style={{
        containerType: 'size',
        padding: isFull ? 'clamp(0.625rem, 3.5cqh, 1.125rem)' : 'clamp(0.375rem, 4cqh, 0.875rem)',
        gap: isFull ? 'clamp(0.25rem, 1.8cqh, 0.5rem)' : 'clamp(0.125rem, 1.5cqh, 0.375rem)',
      }}
    >
      {/* Header */}
      <div className="flex shrink-0 items-center justify-between gap-2">
        <div
          data-testid="calendar-month-title"
          className="truncate font-semibold tracking-tight leading-none"
          style={{
            fontSize: isFull
              ? 'clamp(0.875rem, 4.5cqh, 1.125rem)'
              : 'clamp(0.75rem, 8.5cqh, 0.9375rem)',
          }}
        >
          {displayYear}年{displayMonth + 1}月
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {!isViewingCurrentMonth && (
            <button
              type="button"
              data-testid="calendar-today-button"
              onMouseDown={(event) => event.stopPropagation()}
              onClick={() => setViewedMonth(null)}
              className="no-drag cursor-pointer rounded-full bg-indigo-500/15 px-2 py-0.5 font-medium text-indigo-600 transition-colors hover:bg-indigo-500 hover:text-white dark:bg-indigo-400/20 dark:text-indigo-300 dark:hover:bg-indigo-500 dark:hover:text-white"
              style={{
                fontSize: isFull
                  ? 'clamp(0.6875rem, 3.2cqh, 0.75rem)'
                  : 'clamp(0.625rem, 6.5cqh, 0.75rem)',
              }}
            >
              今天
            </button>
          )}
          <button
            type="button"
            aria-label="上个月"
            data-testid="calendar-prev-month"
            onMouseDown={(event) => event.stopPropagation()}
            onClick={() => stepMonth(-1)}
            className={clsx(
              'no-drag flex cursor-pointer items-center justify-center rounded-full text-zinc-600 transition-colors hover:bg-black/5 hover:text-zinc-900 dark:text-zinc-300 dark:hover:bg-white/10 dark:hover:text-white',
              isFull ? 'h-6 w-6' : 'h-5 w-5',
            )}
          >
            <ChevronLeft size={isFull ? 15 : 13} />
          </button>
          <button
            type="button"
            aria-label="下个月"
            data-testid="calendar-next-month"
            onMouseDown={(event) => event.stopPropagation()}
            onClick={() => stepMonth(1)}
            className={clsx(
              'no-drag flex cursor-pointer items-center justify-center rounded-full text-zinc-600 transition-colors hover:bg-black/5 hover:text-zinc-900 dark:text-zinc-300 dark:hover:bg-white/10 dark:hover:text-white',
              isFull ? 'h-6 w-6' : 'h-5 w-5',
            )}
          >
            <ChevronRight size={isFull ? 15 : 13} />
          </button>
        </div>
      </div>

      {/* Weekday headers */}
      <div
        data-testid="calendar-weekday-row"
        className="grid shrink-0 grid-cols-7 text-center font-medium text-zinc-500 dark:text-zinc-400"
        style={{
          fontSize: isFull
            ? 'clamp(0.625rem, 3cqh, 0.75rem)'
            : 'clamp(0.5625rem, 5.5cqh, 0.6875rem)',
        }}
      >
        {weekdayHeaders.map((label) => (
          <div key={label} className="leading-none">
            {label}
          </div>
        ))}
      </div>

      {/* Day cells */}
      <div
        data-testid="calendar-days-grid"
        className={clsx('grid min-h-0 flex-1 grid-cols-7', isFull ? 'gap-0.5' : 'gap-x-0.5 gap-y-0')}
        style={{ gridTemplateRows: `repeat(${rowCount}, minmax(0, 1fr))` }}
      >
        {cells.map((cell) => {
          const badge = settings.showHolidays ? cell.holiday : null;
          const showSubLabel = settings.showLunar && Boolean(cell.subLabel);

          return (
            <div
              key={cell.key}
              data-calendar-date={cell.key}
              data-today={cell.isToday ? 'true' : undefined}
              className={clsx(
                'relative flex min-h-0 flex-col items-center justify-center overflow-hidden px-0.5 transition-colors',
                isFull ? 'rounded-lg' : 'rounded-md',
                cell.isToday
                  ? 'bg-indigo-500 text-white shadow-sm'
                  : cell.isCurrentMonth
                    ? 'text-zinc-900 dark:text-zinc-100'
                    : 'text-zinc-400/60 dark:text-zinc-400/75',
              )}
            >
              {badge && isFull && (
                <span
                  data-testid={`calendar-badge-${cell.key}`}
                  className={clsx(
                    'pointer-events-none absolute top-0.5 right-0.5 rounded px-0.5 font-semibold leading-none',
                    cell.isToday
                      ? 'bg-white/25 text-white'
                      : badge.type === 'rest'
                        ? 'bg-emerald-500/15 text-emerald-700 dark:bg-emerald-400/20 dark:text-emerald-300'
                        : 'bg-amber-500/15 text-amber-700 dark:bg-amber-400/20 dark:text-amber-300',
                    !cell.isCurrentMonth && !cell.isToday && 'opacity-50',
                  )}
                  style={{ fontSize: 'clamp(0.5rem, 2.1cqh, 0.625rem)' }}
                >
                  {badge.label}
                </span>
              )}

              {isFull ? (
                <span
                  className={clsx(
                    'shrink-0 font-semibold tabular-nums leading-none',
                    !cell.isToday && cell.isCurrentMonth && cell.isWeekend && 'text-rose-600 dark:text-rose-400',
                  )}
                  style={{ fontSize: 'clamp(0.6875rem, 3.4cqh, 0.875rem)' }}
                >
                  {cell.day}
                </span>
              ) : (
                <div className="flex max-w-full shrink-0 items-center justify-center gap-0.5">
                  <span
                    className={clsx(
                      'shrink-0 font-semibold tabular-nums leading-none',
                      !cell.isToday && cell.isCurrentMonth && cell.isWeekend && 'text-rose-600 dark:text-rose-400',
                    )}
                    style={{ fontSize: 'clamp(0.5625rem, 5.4cqh, 0.75rem)' }}
                  >
                    {cell.day}
                  </span>
                  {badge && (
                    <span
                      data-testid={`calendar-badge-${cell.key}`}
                      className={clsx(
                        'shrink-0 rounded px-0.5 font-semibold leading-none',
                        cell.isToday
                          ? 'bg-white/25 text-white'
                          : badge.type === 'rest'
                            ? 'bg-emerald-500/15 text-emerald-700 dark:bg-emerald-400/20 dark:text-emerald-300'
                            : 'bg-amber-500/15 text-amber-700 dark:bg-amber-400/20 dark:text-amber-300',
                        !cell.isCurrentMonth && !cell.isToday && 'opacity-65',
                      )}
                      style={{ fontSize: 'clamp(0.4375rem, 3.8cqh, 0.5625rem)' }}
                    >
                      {badge.label}
                    </span>
                  )}
                </div>
              )}

              {showSubLabel && (
                <span
                  data-calendar-sublabel="true"
                  className={clsx(
                    'min-w-0 max-w-full truncate text-center leading-none',
                    isFull ? 'mt-0.5' : 'mt-px w-full',
                    cell.isToday
                      ? 'text-white/90'
                      : cell.isHighlightLabel && cell.isCurrentMonth
                        ? 'font-medium text-rose-600 dark:text-rose-400'
                        : cell.isCurrentMonth
                          ? 'text-zinc-500 dark:text-zinc-400'
                          : 'text-zinc-400/50 dark:text-zinc-400/65',
                  )}
                  style={{
                    fontSize: isFull
                      ? 'clamp(0.5rem, 2.3cqh, 0.6875rem)'
                      : 'clamp(0.4375rem, 4cqh, 0.5625rem)',
                  }}
                >
                  {cell.subLabel}
                </span>
              )}
            </div>
          );
        })}
      </div>

      {/* Footer summary in 4×4 full variant */}
      {isFull && footerSummary && (
        <div
          data-testid="calendar-full-footer"
          className="shrink-0 truncate border-t border-black/5 pt-1 text-center text-zinc-600 dark:border-white/10 dark:text-zinc-300"
          style={{ fontSize: 'clamp(0.625rem, 2.8cqh, 0.75rem)' }}
        >
          {footerSummary}
        </div>
      )}
    </div>
  );
}
