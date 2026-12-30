import { useLayoutStore } from '../../store/layoutStore';
import { useNow } from '../useNow';
import { useWidgetVariant } from '../useWidgetVariant';
import { calculateTimeProgress, type TimeProgressKey } from './timeProgress';

const MINUTE_MS = 60_000;

const BAR_FILL_CLASSES: Record<TimeProgressKey, string> = {
  day: 'bg-[color-mix(in_srgb,var(--accent)_100%,transparent)]',
  week: 'bg-[color-mix(in_srgb,var(--accent)_82%,transparent)]',
  month: 'bg-[color-mix(in_srgb,var(--accent)_66%,transparent)]',
  year: 'bg-[color-mix(in_srgb,var(--accent)_50%,transparent)]',
};

/**
 * Offline Time Progress widget:
 * - `default` (2×2): compact card with four labeled progress bars (今日/本周/本月/今年) and tabular percentages.
 * - `wide` (4×2): 2×2 metric grid showing progress bars, percentages, and remaining hours/days.
 */
export function TimeProgressWidget({ id }: { id?: string }) {
  const weekStartsOn = useLayoutStore(
    (state) => state.widgets.calendar?.weekStartsOn ?? 'monday',
  );
  const variant = useWidgetVariant(id);
  const now = useNow(MINUTE_MS);

  const entries = calculateTimeProgress(now, weekStartsOn);
  const isWide = variant === 'wide';

  if (isWide) {
    return (
      <div
        data-testid="time-progress-wide"
        style={{ containerType: 'size' }}
        className="h-full w-full overflow-hidden"
      >
        <div
          className="grid h-full w-full select-none grid-cols-2 grid-rows-2 overflow-hidden text-zinc-900 dark:text-zinc-100"
          style={{
            fontVariantNumeric: 'tabular-nums',
            padding: 'clamp(0.375rem, 6cqh, 0.9375rem) clamp(0.5rem, 3.5cqw, 1.25rem)',
            columnGap: 'clamp(0.5rem, 3.5cqw, 1.25rem)',
            rowGap: 'clamp(0.25rem, 4cqh, 0.75rem)',
          }}
        >
        {entries.map((entry) => (
          <div
            key={entry.key}
            data-testid={`time-progress-row-${entry.key}`}
            className="flex min-h-0 min-w-0 flex-col justify-center"
            style={{ gap: 'clamp(0.125rem, 2cqh, 0.3125rem)' }}
          >
            <div className="flex items-center justify-between gap-1.5">
              <span
                className="truncate font-semibold leading-none text-zinc-800 dark:text-zinc-100"
                style={{ fontSize: 'clamp(0.625rem, min(4cqw, 9.5cqh), 0.9375rem)' }}
              >
                {entry.label}
              </span>
              <span
                data-testid={`time-progress-percent-${entry.key}`}
                className="shrink-0 font-bold tabular-nums leading-none text-zinc-900 dark:text-zinc-50"
                style={{ fontSize: 'clamp(0.625rem, min(4.2cqw, 10cqh), 0.9375rem)' }}
              >
                {entry.displayPercent}%
              </span>
            </div>

            <div
              role="progressbar"
              aria-label={`${entry.label}进度`}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={entry.displayPercent}
              aria-valuetext={`${entry.displayPercent}%，${entry.remainingText}`}
              className="w-full shrink-0 overflow-hidden rounded-full bg-zinc-900/10 dark:bg-white/15"
              style={{ height: 'clamp(0.25rem, 3.5cqh, 0.4375rem)' }}
            >
              <div
                className={`h-full rounded-full transition-[width] duration-500 ease-out ${BAR_FILL_CLASSES[entry.key]}`}
                style={{ width: `${entry.percent}%` }}
              />
            </div>

            <div
              data-testid={`time-progress-remaining-${entry.key}`}
              className="truncate tabular-nums leading-none text-zinc-600 dark:text-zinc-400"
              style={{ fontSize: 'clamp(0.5625rem, min(3.2cqw, 8cqh), 0.8125rem)' }}
            >
              {entry.remainingText}
            </div>
          </div>
        ))}
        </div>
      </div>
    );
  }

  return (
    <div
      data-testid="time-progress-compact"
      style={{ containerType: 'size' }}
      className="h-full w-full overflow-hidden"
    >
      <div
        className="flex h-full w-full select-none flex-col justify-between overflow-hidden text-zinc-900 dark:text-zinc-100"
        style={{
          fontVariantNumeric: 'tabular-nums',
          padding: 'clamp(0.4375rem, 6cqh, 1rem) clamp(0.625rem, 8cqw, 1.125rem)',
          gap: 'clamp(0.125rem, 2.5cqh, 0.5rem)',
        }}
      >
      {entries.map((entry) => (
        <div
          key={entry.key}
          data-testid={`time-progress-row-${entry.key}`}
          className="flex min-h-0 min-w-0 flex-col justify-center"
          style={{ gap: 'clamp(0.0625rem, 1.5cqh, 0.25rem)' }}
        >
          <div className="flex items-center justify-between gap-1.5">
            <span
              className="truncate font-medium leading-none text-zinc-800 dark:text-zinc-100"
              style={{ fontSize: 'clamp(0.5625rem, min(8.5cqw, 8.5cqh), 0.875rem)' }}
            >
              {entry.label}
            </span>
            <span
              data-testid={`time-progress-percent-${entry.key}`}
              className="shrink-0 font-semibold tabular-nums leading-none text-zinc-700 dark:text-zinc-200"
              style={{ fontSize: 'clamp(0.5625rem, min(8.5cqw, 8.5cqh), 0.875rem)' }}
            >
              {entry.displayPercent}%
            </span>
          </div>

          <div
            role="progressbar"
            aria-label={`${entry.label}进度`}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={entry.displayPercent}
            aria-valuetext={`${entry.displayPercent}%`}
            className="w-full shrink-0 overflow-hidden rounded-full bg-zinc-900/10 dark:bg-white/15"
            style={{ height: 'clamp(0.1875rem, 3cqh, 0.4375rem)' }}
          >
            <div
              className={`h-full rounded-full transition-[width] duration-500 ease-out ${BAR_FILL_CLASSES[entry.key]}`}
              style={{ width: `${entry.percent}%` }}
            />
          </div>
        </div>
      ))}
      </div>
    </div>
  );
}
