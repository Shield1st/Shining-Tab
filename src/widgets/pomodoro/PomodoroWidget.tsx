import type { SyntheticEvent } from 'react';
import { ArrowUpRight, Pause, Play, RotateCcw, Timer } from 'lucide-react';
import clsx from 'clsx';
import { useShallow } from 'zustand/react/shallow';
import { useLayoutStore } from '../../store/layoutStore';
import { openProductivityTab } from '../../components/productivityNavigation';
import { usePomodoroTicker } from '../../hooks/usePomodoroTicker';
import { useWidgetVariant } from '../useWidgetVariant';
import { formatPomodoroDisplay, getPhaseLabel } from './pomodoroTimer';
import { unlockPomodoroAudio } from './pomodoroAudio';

const stopPointer = (event: SyntheticEvent) => {
  event.stopPropagation();
};

/** Glassmorphic Pomodoro timer grid widget supporting compact (2×2) and wide (4×2) variants. */
export function PomodoroWidget({ id }: { id?: string }) {
  const {
    pomodoro,
    settings,
    dailyFocus,
    startPomodoroTimer,
    pausePomodoroTimer,
    resetPomodoroTimer,
  } = useLayoutStore(
    useShallow((state) => ({
      pomodoro: state.productivity.pomodoro,
      settings: state.widgets.pomodoro,
      dailyFocus: state.productivity.dailyFocus,
      startPomodoroTimer: state.startPomodoroTimer,
      pausePomodoroTimer: state.pausePomodoroTimer,
      resetPomodoroTimer: state.resetPomodoroTimer,
    })),
  );

  const variant = useWidgetVariant(id);
  const isWide = variant === 'wide';
  const remainingMs = usePomodoroTicker();
  const displayTime = formatPomodoroDisplay(remainingMs, settings.calmMode);
  const phaseLabel = getPhaseLabel(pomodoro.phase);
  const isRunning = pomodoro.status === 'running';
  const focusLabel = pomodoro.focusLabel.trim() || dailyFocus.trim();

  const phaseBadgeClass =
    pomodoro.phase === 'focus'
      ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
      : pomodoro.phase === 'shortBreak'
        ? 'bg-emerald-500/15 text-emerald-700 dark:bg-emerald-400/20 dark:text-emerald-300'
        : 'bg-sky-500/15 text-sky-700 dark:bg-sky-400/20 dark:text-sky-300';

  const handleToggle = () => {
    if (isRunning) {
      pausePomodoroTimer();
    } else {
      unlockPomodoroAudio();
      startPomodoroTimer();
    }
  };

  if (isWide) {
    return (
      <div
        data-testid="pomodoro-widget-wide"
        style={{ containerType: 'size' }}
        className="h-full w-full overflow-hidden"
      >
        <div className="flex h-full w-full flex-col justify-between overflow-hidden p-2 @[260px]:p-2.5 @[300px]:p-3 text-zinc-900 select-none dark:text-zinc-100">
        <div className="flex shrink-0 items-center justify-between gap-1.5 @[260px]:gap-2">
          <div className="flex min-w-0 items-center gap-1 @[260px]:gap-1.5">
            <Timer size={13} className="shrink-0 text-red-500 dark:text-red-400" />
            <span
              data-testid="pomodoro-widget-title"
              className="truncate text-xs font-semibold tracking-tight"
            >
              番茄钟
            </span>
            <span
              data-testid="pomodoro-widget-phase"
              className={clsx(
                'inline-flex shrink-0 items-center gap-1 rounded-full px-1.5 @[260px]:px-2 py-0.5 text-[10px] font-semibold leading-none whitespace-nowrap',
                phaseBadgeClass,
              )}
            >
              {isRunning && (
                <span className="h-1.5 w-1.5 rounded-full bg-current animate-pulse" />
              )}
              {phaseLabel}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1 @[260px]:gap-1.5">
            <span
              data-testid="pomodoro-widget-completed"
              className="shrink-0 whitespace-nowrap rounded-full bg-black/5 px-1.5 @[265px]:px-2 py-0.5 text-[10px] @[265px]:text-[11px] font-medium tabular-nums text-zinc-600 dark:bg-white/10 dark:text-zinc-300"
              title={`今日完成 ${pomodoro.completedToday} 次`}
            >
              <span className="hidden @[265px]:inline">今日完成 </span>
              {pomodoro.completedToday}
              <span className="hidden @[265px]:inline"> </span>次
            </span>
            <button
              type="button"
              data-testid="pomodoro-widget-open-drawer"
              aria-label="打开番茄钟面板"
              title="打开番茄钟面板"
              onMouseDown={stopPointer}
              onTouchStart={stopPointer}
              onClick={() => openProductivityTab('pomodoro')}
              className="no-drag flex h-5 w-5 @[260px]:h-6 @[260px]:w-6 shrink-0 items-center justify-center rounded-lg text-zinc-500 transition-colors hover:bg-black/5 hover:text-zinc-800 dark:text-zinc-400 dark:hover:bg-white/10 dark:hover:text-zinc-100"
            >
              <ArrowUpRight size={13} />
            </button>
          </div>
        </div>

        <div className="flex min-h-0 flex-1 items-center justify-between gap-2 @[260px]:gap-3">
          <div className="flex min-w-0 flex-col">
            <div
              data-testid="pomodoro-widget-display"
              className="font-bold leading-none tracking-tight tabular-nums text-zinc-900 dark:text-white"
              style={{ fontSize: 'clamp(1.625rem, min(14cqw, 34cqh), 2.5rem)' }}
            >
              {displayTime}
            </div>
            {focusLabel.length > 0 && (
              <span
                data-testid="pomodoro-widget-label"
                className="mt-0.5 @[260px]:mt-1 truncate text-[11px] @[260px]:text-xs text-zinc-500 dark:text-zinc-400"
                title={focusLabel}
              >
                {focusLabel}
              </span>
            )}
          </div>

          <div
            className="no-drag flex shrink-0 items-center gap-1 @[260px]:gap-1.5"
            onMouseDown={stopPointer}
            onTouchStart={stopPointer}
          >
            <button
              type="button"
              data-testid="pomodoro-widget-toggle"
              aria-label={isRunning ? '暂停计时' : pomodoro.status === 'paused' ? '继续计时' : '开始计时'}
              onMouseDown={stopPointer}
              onTouchStart={stopPointer}
              onClick={handleToggle}
              className="no-drag flex h-7 @[260px]:h-8 @[300px]:h-9 items-center gap-1 @[260px]:gap-1.5 whitespace-nowrap rounded-xl bg-[var(--accent)] px-2.5 @[260px]:px-3.5 text-xs font-semibold text-white transition-all hover:brightness-95"
            >
              {isRunning ? <Pause size={13} className="shrink-0" /> : <Play size={13} className="shrink-0" />}
              <span>{isRunning ? '暂停' : pomodoro.status === 'paused' ? '继续' : '开始'}</span>
            </button>
            <button
              type="button"
              data-testid="pomodoro-widget-reset"
              aria-label="重置计时"
              title="重置计时"
              onMouseDown={stopPointer}
              onTouchStart={stopPointer}
              onClick={() => resetPomodoroTimer()}
              className="no-drag flex h-7 w-7 @[260px]:h-8 @[260px]:w-8 @[300px]:h-9 @[300px]:w-9 items-center justify-center rounded-xl bg-black/5 text-zinc-700 transition-colors hover:bg-black/10 dark:bg-white/10 dark:text-zinc-200 dark:hover:bg-white/15"
            >
              <RotateCcw size={13} />
            </button>
          </div>
        </div>
        </div>
      </div>
    );
  }

  return (
    <div
      data-testid="pomodoro-widget-compact"
      style={{ containerType: 'size' }}
      className="h-full w-full overflow-hidden"
    >
      <div className="flex h-full w-full flex-col justify-between overflow-hidden p-1.5 @[125px]:p-2 @[145px]:p-2.5 text-zinc-900 select-none dark:text-zinc-100">
      <div className="flex shrink-0 items-center justify-between gap-1">
        <span
          data-testid="pomodoro-widget-phase"
          className={clsx(
            'inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-1.5 @[125px]:px-2 py-0.5 text-[10px] font-semibold leading-none',
            phaseBadgeClass,
          )}
        >
          {isRunning && <span className="h-1.5 w-1.5 rounded-full bg-current animate-pulse" />}
          {phaseLabel}
        </span>
        <button
          type="button"
          data-testid="pomodoro-widget-open-drawer"
          aria-label="打开番茄钟面板"
          title="打开番茄钟面板"
          onMouseDown={stopPointer}
          onTouchStart={stopPointer}
          onClick={() => openProductivityTab('pomodoro')}
          className="no-drag flex h-5 w-5 @[125px]:h-6 @[125px]:w-6 shrink-0 items-center justify-center rounded-lg text-zinc-500 transition-colors hover:bg-black/5 hover:text-zinc-800 dark:text-zinc-400 dark:hover:bg-white/10 dark:hover:text-zinc-100"
        >
          <ArrowUpRight size={12} />
        </button>
      </div>

      <div className="flex min-h-0 flex-1 items-center justify-center">
        <span
          data-testid="pomodoro-widget-display"
          className="font-bold leading-none tracking-tight tabular-nums text-zinc-900 dark:text-white"
          style={{ fontSize: 'clamp(1.25rem, min(24cqw, 26cqh), 2.75rem)' }}
        >
          {displayTime}
        </span>
      </div>

      <div
        className="no-drag flex shrink-0 items-center gap-1 @[125px]:gap-1.5"
        onMouseDown={stopPointer}
        onTouchStart={stopPointer}
      >
        <button
          type="button"
          data-testid="pomodoro-widget-toggle"
          aria-label={isRunning ? '暂停计时' : pomodoro.status === 'paused' ? '继续计时' : '开始计时'}
          onMouseDown={stopPointer}
          onTouchStart={stopPointer}
          onClick={handleToggle}
          className="no-drag flex h-6 @[125px]:h-7 flex-1 items-center justify-center gap-1 whitespace-nowrap rounded-lg bg-[var(--accent)] px-1.5 @[125px]:px-2 text-[11px] @[125px]:text-xs font-semibold text-white transition-all hover:brightness-95"
        >
          {isRunning ? <Pause size={11} className="shrink-0" /> : <Play size={11} className="shrink-0" />}
          <span>{isRunning ? '暂停' : pomodoro.status === 'paused' ? '继续' : '开始'}</span>
        </button>
        <button
          type="button"
          data-testid="pomodoro-widget-reset"
          aria-label="重置计时"
          title="重置计时"
          onMouseDown={stopPointer}
          onTouchStart={stopPointer}
          onClick={() => resetPomodoroTimer()}
          className="no-drag flex h-6 w-6 @[125px]:h-7 @[125px]:w-7 shrink-0 items-center justify-center rounded-lg bg-black/5 text-zinc-700 transition-colors hover:bg-black/10 dark:bg-white/10 dark:text-zinc-200 dark:hover:bg-white/15"
        >
          <RotateCcw size={11} />
        </button>
      </div>
      </div>
    </div>
  );
}
