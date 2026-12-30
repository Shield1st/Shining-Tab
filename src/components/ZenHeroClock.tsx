import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Pause, Timer } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { useLayoutStore } from '../store/layoutStore';
import { usePomodoroTicker } from '../hooks/usePomodoroTicker';
import { useNow } from '../widgets/useNow';
import { formatDate, formatTime, lunarText, weekdayShort } from '../widgets/clock/clockText';
import { formatPomodoroDisplay, getPhaseLabel } from '../widgets/pomodoro/pomodoroTimer';

const SECOND_MS = 1000;
const MINUTE_MS = 60_000;

function ZenHeroClockContent() {
  const {
    settings,
    pomodoroStatus,
    pomodoroPhase,
    pomodoroFocusLabel,
    pomodoroCalmMode,
    dailyFocus,
    dailyFocusCompleted,
  } = useLayoutStore(
    useShallow((state) => ({
      settings: state.widgets.clock,
      pomodoroStatus: state.productivity.pomodoro.status,
      pomodoroPhase: state.productivity.pomodoro.phase,
      pomodoroFocusLabel: state.productivity.pomodoro.focusLabel,
      pomodoroCalmMode: state.widgets.pomodoro.calmMode,
      dailyFocus: state.productivity.dailyFocus,
      dailyFocusCompleted: state.productivity.dailyFocusCompleted,
    })),
  );
  const now = useNow(settings.showSeconds ? SECOND_MS : MINUTE_MS);
  const pomodoroRemainingMs = usePomodoroTicker();
  const text = formatTime(now, settings.hour24);
  const lunar = settings.showLunar ? lunarText(now) : null;

  const isPomodoroActive = pomodoroStatus === 'running' || pomodoroStatus === 'paused';
  const trimmedDailyFocus = dailyFocus.trim();
  const resolvedFocusLabel = pomodoroFocusLabel.trim() || trimmedDailyFocus;
  const showSubtitle = isPomodoroActive || trimmedDailyFocus.length > 0;

  return (
    <div
      data-testid="zen-hero-clock"
      className="pointer-events-none flex select-none flex-col items-center justify-center px-6 text-center"
      style={{
        color: 'var(--fg)',
        textShadow: 'var(--text-halo)',
        fontVariantNumeric: 'tabular-nums',
      }}
    >
      <div
        className="flex items-baseline whitespace-nowrap tracking-tight"
        style={{
          fontSize: 'clamp(4.5rem, 11vw, 8.5rem)',
          fontWeight: 250,
          lineHeight: 1,
        }}
      >
        <span>{text.main}</span>
        {text.meridiem && (
          <span
            className="whitespace-nowrap"
            style={{ fontSize: '0.26em', marginLeft: '0.28em', fontWeight: 400 }}
          >
            {text.meridiem}
          </span>
        )}
        {settings.showSeconds && (
          <span
            className="whitespace-nowrap"
            style={{ fontSize: '0.28em', marginLeft: '0.2em', fontWeight: 400 }}
          >
            {text.seconds}
          </span>
        )}
      </div>

      <div
        style={{
          fontSize: 'clamp(1.05rem, 2vw, 1.45rem)',
          color: 'var(--fg-muted)',
          marginTop: '0.85em',
          lineHeight: 1.35,
          fontWeight: 400,
        }}
      >
        {formatDate(now)} {weekdayShort(now)}
      </div>

      {lunar && (
        <div
          style={{
            fontSize: 'clamp(0.95rem, 1.6vw, 1.2rem)',
            color: 'var(--fg-muted)',
            marginTop: '0.28em',
            lineHeight: 1.35,
            fontWeight: 400,
          }}
        >
          {lunar}
        </div>
      )}

      {showSubtitle && (
        <div
          data-testid="zen-hero-focus-subtitle"
          className="pointer-events-none mt-5 flex max-w-[min(520px,84vw)] items-center justify-center gap-2 rounded-full border border-white/25 bg-black/20 px-4 py-1.5 backdrop-blur-md"
          style={{
            fontSize: 'clamp(0.875rem, 1.35vw, 1.05rem)',
            color: 'var(--fg)',
            lineHeight: 1.35,
            fontWeight: 450,
          }}
        >
          {isPomodoroActive ? (
            <>
              {pomodoroStatus === 'paused' ? (
                <Pause size={15} className="shrink-0 opacity-85" />
              ) : (
                <Timer size={15} className="shrink-0 opacity-85" />
              )}
              <span data-testid="zen-hero-pomodoro-countdown" className="shrink-0 tabular-nums">
                {getPhaseLabel(pomodoroPhase)}
                {pomodoroStatus === 'paused' ? '已暂停' : ''}{' '}
                {formatPomodoroDisplay(pomodoroRemainingMs, pomodoroCalmMode)}
              </span>
              {resolvedFocusLabel && (
                <>
                  <span aria-hidden="true" className="shrink-0 opacity-50">
                    ·
                  </span>
                  <span data-testid="zen-hero-focus-label" className="truncate">
                    {resolvedFocusLabel}
                  </span>
                </>
              )}
            </>
          ) : (
            <>
              <span className="shrink-0 opacity-75">今日专注</span>
              <span aria-hidden="true" className="shrink-0 opacity-50">
                ·
              </span>
              <span
                data-testid="zen-hero-daily-focus"
                className={dailyFocusCompleted ? 'truncate line-through opacity-70' : 'truncate'}
              >
                {trimmedDailyFocus}
              </span>
            </>
          )}
        </div>
      )}
    </div>
  );
}

export function ZenHeroClock({ visible }: { visible: boolean }) {
  const prefersReducedMotion = useReducedMotion();

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          key="zen-hero-clock-layer"
          initial={{ opacity: 0, scale: prefersReducedMotion ? 1 : 0.985 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: prefersReducedMotion ? 1 : 0.985 }}
          transition={{ duration: prefersReducedMotion ? 0 : 0.25, ease: 'easeOut' }}
          className="pointer-events-none fixed inset-0 z-20 flex items-center justify-center"
        >
          <ZenHeroClockContent />
        </motion.div>
      )}
    </AnimatePresence>
  );
}
