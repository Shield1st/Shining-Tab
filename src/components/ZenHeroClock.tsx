import { useState } from 'react';
import clsx from 'clsx';
import { Copy, Pause, RefreshCw, Timer } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { useLayoutStore } from '../store/layoutStore';
import { toast } from '../store/toastStore';
import { useAnimatedPresence } from '../hooks/useAnimatedPresence';
import { usePomodoroTicker } from '../hooks/usePomodoroTicker';
import { useNow } from '../widgets/useNow';
import { formatGreeting } from '../widgets/clock/clockGreeting';
import { formatDate, formatTime, lunarText, weekdayShort } from '../widgets/clock/clockText';
import { CLOCK_TIME_TYPOGRAPHY_STYLE, clockTypographyVars } from '../widgets/clock/clockTypography';
import { formatQuoteCopyText, resolveClockQuote } from '../widgets/clock/dailyQuotes';
import { formatPomodoroDisplay, getPhaseLabel } from '../widgets/pomodoro/pomodoroTimer';

const SECOND_MS = 1000;
const MINUTE_MS = 60_000;

async function copyTextToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to legacy textarea copy
    }
  }
  if (typeof document === 'undefined' || typeof document.execCommand !== 'function') {
    return false;
  }
  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.setAttribute('readonly', '');
  textarea.style.position = 'fixed';
  textarea.style.opacity = '0';
  document.body.appendChild(textarea);
  textarea.select();
  try {
    return document.execCommand('copy');
  } catch {
    return false;
  } finally {
    textarea.remove();
  }
}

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
  const [quoteOffset, setQuoteOffset] = useState(0);
  const now = useNow(settings.showSeconds ? SECOND_MS : MINUTE_MS);
  const pomodoroRemainingMs = usePomodoroTicker();
  const text = formatTime(now, settings.hour24);
  const lunar = settings.showLunar ? lunarText(now) : null;
  const greeting = settings.showGreeting ? formatGreeting(now, settings.greetingName) : null;
  const quote = settings.showQuote ? resolveClockQuote(now, settings.customMotto, quoteOffset) : null;

  const isPomodoroActive = pomodoroStatus === 'running' || pomodoroStatus === 'paused';
  const trimmedDailyFocus = dailyFocus.trim();
  const resolvedFocusLabel = pomodoroFocusLabel.trim() || trimmedDailyFocus;
  const showSubtitle = isPomodoroActive || trimmedDailyFocus.length > 0;

  const handleCopyQuote = async () => {
    if (!quote) return;
    const ok = await copyTextToClipboard(formatQuoteCopyText(quote));
    if (ok) {
      toast(quote.isCustom ? '已复制座右铭' : '已复制一言');
    } else {
      toast('复制失败，请重试', { tone: 'error' });
    }
  };

  return (
    <div
      data-testid="zen-hero-clock"
      className="pointer-events-none flex select-none flex-col items-center justify-center px-6 text-center"
      style={{
        ...clockTypographyVars(settings),
        color: 'var(--fg)',
        textShadow: 'var(--text-halo)',
        fontVariantNumeric: 'tabular-nums',
      }}
    >
      {greeting && (
        <div
          data-testid="zen-hero-greeting"
          className="max-w-[min(560px,84vw)] truncate"
          style={{
            fontSize: 'clamp(1.05rem, 1.85vw, 1.4rem)',
            color: 'var(--fg-muted)',
            marginBottom: '0.55em',
            lineHeight: 1.35,
            fontWeight: 400,
          }}
        >
          {greeting}
        </div>
      )}

      <div
        data-testid="zen-hero-time"
        className="flex items-baseline whitespace-nowrap tracking-tight"
        style={{
          ...CLOCK_TIME_TYPOGRAPHY_STYLE,
          fontSize: 'clamp(4.5rem, 11vw, 8.5rem)',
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
          className="pointer-events-none mt-5 flex max-w-[min(520px,84vw)] items-center justify-center gap-2 rounded-full border border-black/15 bg-white/65 px-4 py-1.5 backdrop-blur-md dark:border-white/25 dark:bg-black/25"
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

      {quote && (
        <div
          data-testid="zen-hero-quote"
          className="group pointer-events-auto mt-5 flex max-w-[min(640px,86vw)] flex-col items-center gap-2"
        >
          <p
            data-testid="zen-hero-quote-text"
            style={{
              fontSize: 'clamp(0.95rem, 1.45vw, 1.15rem)',
              color: 'var(--fg-muted)',
              lineHeight: 1.5,
              fontWeight: 400,
            }}
          >
            {quote.text}
            {quote.author && (
              <span className="ml-2 whitespace-nowrap opacity-75">—— {quote.author}</span>
            )}
          </p>
          <div className="flex items-center justify-center gap-1.5 opacity-0 transition-opacity duration-200 group-hover:opacity-100 group-focus-within:opacity-100">
            {!quote.isCustom && (
              <button
                type="button"
                data-testid="zen-quote-next"
                title="换一句"
                aria-label="换一句"
                onClick={() => setQuoteOffset((prev) => prev + 1)}
                className="flex h-7 items-center gap-1 rounded-full border border-white/25 bg-black/25 px-2.5 text-xs text-white/90 backdrop-blur-md transition-colors hover:bg-black/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
                style={{ textShadow: 'none' }}
              >
                <RefreshCw size={12} />
                <span>换一句</span>
              </button>
            )}
            <button
              type="button"
              data-testid="zen-quote-copy"
              title="复制"
              aria-label="复制"
              onClick={() => {
                void handleCopyQuote();
              }}
              className="flex h-7 items-center gap-1 rounded-full border border-white/25 bg-black/25 px-2.5 text-xs text-white/90 backdrop-blur-md transition-colors hover:bg-black/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
              style={{ textShadow: 'none' }}
            >
              <Copy size={12} />
              <span>复制</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export function ZenHeroClock({ visible }: { visible: boolean }) {
  const { shouldRender, isVisible, reducedMotion } = useAnimatedPresence(visible, 250);

  if (!shouldRender) {
    return null;
  }

  return (
    <div
      data-testid="zen-hero-clock-layer"
      data-reduced-motion={reducedMotion ? 'true' : 'false'}
      className={clsx(
        'pointer-events-none fixed inset-0 z-20 flex items-center justify-center',
        !reducedMotion && 'transition-[opacity,transform] duration-[250ms] ease-out',
        isVisible
          ? 'scale-100 opacity-100'
          : reducedMotion
            ? 'scale-100 opacity-0'
            : 'scale-[0.985] opacity-0',
      )}
    >
      <ZenHeroClockContent />
    </div>
  );
}
