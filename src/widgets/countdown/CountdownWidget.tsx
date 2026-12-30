import { CalendarClock, Pencil, Plus, Repeat } from 'lucide-react';
import { useMemo } from 'react';
import { useLayoutStore } from '../../store/layoutStore';
import { MAX_COUNTDOWN_EVENTS, type CountdownEvent } from '../../store/migrations';
import { useNow } from '../useNow';
import { useWidgetVariant } from '../useWidgetVariant';
import {
  COUNTDOWN_ACCENT_STYLES,
  evaluateCountdownEvent,
  formatDisplayDate,
  sortCountdownEvents,
} from './countdownCalc';

const MINUTE_MS = 60_000;
const EMPTY_EVENTS: CountdownEvent[] = [];

/**
 * Offline countdown & anniversary widget supporting:
 * - default (2×2): single-event hero card
 * - list (4×2): multi-event scrollable list sorted by nearest upcoming date with progress bars
 */
export function CountdownWidget({ id }: { id?: string }) {
  const variant = useWidgetVariant(id);
  const now = useNow(MINUTE_MS);
  const isEditMode = useLayoutStore((state) => state.isEditMode);
  const setEditingCountdownTarget = useLayoutStore((state) => state.setEditingCountdownTarget);

  const events = useLayoutStore((state) => {
    if (!id) return EMPTY_EVENTS;
    for (const page of state.pages) {
      const item = page.find((entry) => entry.i === id);
      if (item) {
        return Array.isArray(item.data?.countdownEvents)
          ? item.data.countdownEvents
          : EMPTY_EVENTS;
      }
    }
    return EMPTY_EVENTS;
  });

  const sortedEvaluated = useMemo(() => sortCountdownEvents(events, now), [events, now]);
  const primaryEvaluated = useMemo(
    () => (events.length > 0 ? evaluateCountdownEvent(events[0], now) : null),
    [events, now],
  );

  const openEditor = (eventId?: string) => {
    if (isEditMode || !id) return;
    setEditingCountdownTarget({ widgetId: id, eventId });
  };

  if (events.length === 0) {
    return (
      <button
        type="button"
        data-testid="countdown-empty"
        onClick={() => openEditor()}
        className="flex h-full w-full flex-col items-center justify-center gap-2 overflow-hidden p-3 text-center select-none text-zinc-800 transition-colors hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] dark:text-zinc-100 dark:hover:bg-white/5"
        style={{ containerType: 'size' }}
      >
        <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-indigo-500/15 text-indigo-600 dark:bg-indigo-400/20 dark:text-indigo-300">
          <CalendarClock size={20} />
        </div>
        <div className="flex flex-col items-center gap-0.5">
          <span
            className="font-semibold tracking-tight text-zinc-900 dark:text-zinc-100"
            style={{ fontSize: 'clamp(0.75rem, 11cqh, 0.9375rem)' }}
          >
            倒数日
          </span>
          <span
            className="text-zinc-500 dark:text-zinc-400"
            style={{ fontSize: 'clamp(0.625rem, 9cqh, 0.75rem)' }}
          >
            点击添加日程
          </span>
        </div>
      </button>
    );
  }

  if (variant === 'list') {
    return (
      <div
        data-testid="countdown-list"
        className="flex h-full w-full flex-col overflow-hidden select-none text-zinc-900 dark:text-zinc-100"
        style={{
          padding: '0.625rem 0.75rem',
        }}
      >
        <div className="mb-1.5 flex shrink-0 items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-1.5">
            <CalendarClock size={14} className="shrink-0 text-indigo-500 dark:text-indigo-300" />
            <span className="truncate text-xs font-semibold tracking-tight text-zinc-800 dark:text-zinc-100">
              倒数日
            </span>
            <span className="shrink-0 rounded-full bg-black/5 px-1.5 py-0.5 text-[10px] font-medium tabular-nums text-zinc-500 dark:bg-white/10 dark:text-zinc-400">
              {events.length}/{MAX_COUNTDOWN_EVENTS}
            </span>
          </div>
          <button
            type="button"
            data-testid="countdown-add-btn"
            aria-label="添加日程"
            title="添加日程"
            onClick={(e) => {
              e.stopPropagation();
              openEditor();
            }}
            className="no-drag flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-black/5 text-zinc-700 transition-colors hover:bg-[var(--accent)] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] dark:bg-white/10 dark:text-zinc-200 dark:hover:bg-[var(--accent)] dark:hover:text-white"
          >
            <Plus size={13} strokeWidth={2.5} />
          </button>
        </div>

        <div className="no-drag flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto pr-0.5">
          {sortedEvaluated.map((item) => {
            const accent = COUNTDOWN_ACCENT_STYLES[item.event.accentColor] ?? COUNTDOWN_ACCENT_STYLES.indigo;
            return (
              <button
                key={item.event.id}
                type="button"
                data-testid="countdown-list-item"
                data-event-id={item.event.id}
                onClick={(e) => {
                  e.stopPropagation();
                  openEditor(item.event.id);
                }}
                className="group/row flex w-full shrink-0 flex-col gap-1 rounded-xl border border-black/5 bg-white/45 px-2.5 py-1.5 text-left transition-colors hover:bg-white/75 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] dark:border-white/10 dark:bg-white/5 dark:hover:bg-white/12"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <span className="shrink-0 text-sm leading-none" aria-hidden="true">
                      {item.event.emoji}
                    </span>
                    <span className="truncate text-xs font-medium text-zinc-800 dark:text-zinc-100">
                      {item.event.title}
                    </span>
                    {item.event.repeatYearly && (
                      <Repeat
                        size={10}
                        className="shrink-0 text-zinc-400 dark:text-zinc-500"
                        aria-label="每年重复"
                      />
                    )}
                  </div>
                  <span
                    data-testid="countdown-item-label"
                    className={`shrink-0 rounded-full px-1.5 py-0.5 text-[11px] font-semibold tabular-nums leading-none ${accent.badgeBg}`}
                  >
                    {item.label}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] tabular-nums text-zinc-500 dark:text-zinc-400">
                    {formatDisplayDate(item.effectiveTargetDate)}
                    {item.event.mode === 'anniversary' ? ' · 纪念日' : ''}
                  </span>
                  {item.progress !== null && (
                    <div
                      data-testid="countdown-progress-bar"
                      aria-label={`进度 ${item.progress}%`}
                      className="h-1 w-20 shrink-0 overflow-hidden rounded-full bg-black/10 dark:bg-white/15"
                    >
                      <div
                        className={`h-full rounded-full transition-all ${accent.barFill}`}
                        style={{ width: `${item.progress}%` }}
                      />
                    </div>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  // Default 2×2 single-event hero card
  if (!primaryEvaluated) return null;
  const accent =
    COUNTDOWN_ACCENT_STYLES[primaryEvaluated.event.accentColor] ?? COUNTDOWN_ACCENT_STYLES.indigo;

  return (
    <div
      data-testid="countdown-card"
      onClick={() => openEditor(primaryEvaluated.event.id)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          openEditor(primaryEvaluated.event.id);
        }
      }}
      className="group/card relative flex h-full w-full cursor-pointer flex-col justify-between overflow-hidden select-none text-zinc-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] dark:text-zinc-100"
      style={{
        containerType: 'size',
        padding: 'clamp(0.5rem, 8cqh, 1.125rem)',
      }}
    >
      <div className="flex items-center justify-between gap-1.5">
        <div className="flex min-w-0 items-center gap-1">
          <span
            className="shrink-0 leading-none"
            style={{ fontSize: 'clamp(0.75rem, 11cqh, 1rem)' }}
            aria-hidden="true"
          >
            {primaryEvaluated.event.emoji}
          </span>
          <span
            data-testid="countdown-card-title"
            className="truncate font-semibold tracking-tight text-zinc-800 dark:text-zinc-100"
            style={{ fontSize: 'clamp(0.6875rem, 10cqh, 0.875rem)' }}
          >
            {primaryEvaluated.event.title}
          </span>
        </div>

        <button
          type="button"
          data-testid="countdown-edit-trigger"
          aria-label="编辑日程"
          title="编辑日程"
          onClick={(e) => {
            e.stopPropagation();
            openEditor(primaryEvaluated.event.id);
          }}
          className="no-drag shrink-0 rounded-full p-1 text-zinc-500 opacity-0 transition-all hover:bg-black/5 hover:text-zinc-800 focus-visible:opacity-100 group-hover/card:opacity-100 dark:text-zinc-400 dark:hover:bg-white/10 dark:hover:text-zinc-100"
        >
          <Pencil size={12} />
        </button>
      </div>

      <div className="flex min-h-0 flex-1 flex-col items-center justify-center">
        {primaryEvaluated.status === 'today' ? (
          <span
            data-testid="countdown-card-value"
            className={`font-bold tracking-tight ${accent.text}`}
            style={{ fontSize: 'clamp(1.25rem, 22cqh, 2.25rem)' }}
          >
            就是今天
          </span>
        ) : (
          <div className="flex items-baseline justify-center gap-1">
            <span
              className="font-medium text-zinc-500 dark:text-zinc-400"
              style={{ fontSize: 'clamp(0.625rem, 9.5cqh, 0.8125rem)' }}
            >
              {primaryEvaluated.prefix}
            </span>
            <span
              data-testid="countdown-card-value"
              className={`font-bold tabular-nums leading-none tracking-tight ${accent.text}`}
              style={{ fontSize: 'clamp(1.625rem, 34cqh, 3.75rem)' }}
            >
              {primaryEvaluated.days}
            </span>
            <span
              className="font-medium text-zinc-500 dark:text-zinc-400"
              style={{ fontSize: 'clamp(0.625rem, 9.5cqh, 0.8125rem)' }}
            >
              天
            </span>
          </div>
        )}
      </div>

      <div className="flex items-center justify-between gap-1 text-zinc-500 dark:text-zinc-400">
        <span
          data-testid="countdown-card-date"
          className="truncate tabular-nums"
          style={{ fontSize: 'clamp(0.5625rem, 8cqh, 0.75rem)' }}
        >
          {formatDisplayDate(primaryEvaluated.effectiveTargetDate)}
        </span>
        <span
          className={`shrink-0 rounded-full px-1.5 py-0.5 font-medium leading-none ${accent.badgeBg}`}
          style={{ fontSize: 'clamp(0.5625rem, 7.5cqh, 0.6875rem)' }}
        >
          {primaryEvaluated.event.repeatYearly
            ? '每年'
            : primaryEvaluated.event.mode === 'anniversary'
              ? '纪念日'
              : '倒数日'}
        </span>
      </div>
    </div>
  );
}
