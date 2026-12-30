import { formatGreeting } from './clockGreeting';
import {
  formatClockAriaLabel,
  formatDate,
  formatTime,
  lunarText,
  weekdayLong,
  wideClockTimeFontSize,
} from './clockText';
import { formatQuoteCopyText, resolveClockQuote } from './dailyQuotes';
import { CLOCK_TIME_TYPOGRAPHY_STYLE, clockTypographyVars } from './clockTypography';
import type { ClockSettings } from './types';

interface WideClockProps {
  now: Date;
  settings: ClockSettings;
}

/** DESIGN §10.3 大字横幅 4×2. cqw and cqh both refer to the widget container. */
export function WideClock({ now, settings }: WideClockProps) {
  const text = formatTime(now, settings.hour24);
  const lunar = settings.showLunar ? lunarText(now) : null;
  const greeting = settings.showGreeting ? formatGreeting(now, settings.greetingName) : null;
  const quote = settings.showQuote ? resolveClockQuote(now, settings.customMotto) : null;
  const timeFontSize = wideClockTimeFontSize(settings);
  const compactMeta = Boolean(greeting && quote);

  return (
    <div
      data-testid="clock-wide"
      role="img"
      aria-label={formatClockAriaLabel(now, settings)}
      className="flex h-full w-full select-none flex-col"
      style={{
        ...clockTypographyVars(settings),
        containerType: 'size',
        color: 'var(--fg)',
        textShadow: 'var(--text-halo)',
        fontVariantNumeric: 'tabular-nums',
      }}
    >
      <div className="flex flex-1 items-center" style={{ minHeight: 0, gap: '3cqw' }}>
        <div
          className="flex items-center justify-center"
          style={{ width: '60%', height: '100%' }}
        >
          <div
            data-testid="clock-wide-time"
            className="flex items-baseline whitespace-nowrap"
            style={{
              ...CLOCK_TIME_TYPOGRAPHY_STYLE,
              fontSize: timeFontSize,
              lineHeight: 1,
            }}
          >
            <span>{text.main}</span>
            {text.meridiem && (
              <span
                className="whitespace-nowrap"
                style={{ fontSize: '0.3em', marginLeft: '0.25em', fontWeight: 400 }}
              >
                {text.meridiem}
              </span>
            )}
            {settings.showSeconds && (
              <span
                className="whitespace-nowrap"
                style={{ fontSize: '0.3em', marginLeft: '0.18em', fontWeight: 400 }}
              >
                {text.seconds}
              </span>
            )}
          </div>
        </div>

        <div
          className="flex min-w-0 flex-col justify-center pr-2"
          style={{
            width: '40%',
            height: '100%',
            fontSize: compactMeta ? '10.5cqh' : '12cqh',
            lineHeight: compactMeta ? 1.24 : 1.32,
          }}
        >
          {greeting && (
            <span
              data-testid="clock-wide-greeting"
              className="truncate"
              style={{ fontSize: '0.88em', color: 'var(--fg-muted)' }}
              title={greeting}
            >
              {greeting}
            </span>
          )}
          <span className="truncate">{formatDate(now)}</span>
          <span className="truncate">{weekdayLong(now)}</span>
          {lunar && (
            <span className="truncate" style={{ fontSize: '0.85em', color: 'var(--fg-muted)' }}>
              {lunar}
            </span>
          )}
        </div>
      </div>

      {quote && (
        <div
          data-testid="clock-wide-quote"
          className="w-full shrink-0 truncate px-3 pb-1 text-center"
          style={{
            fontSize: '9.5cqh',
            lineHeight: 1.3,
            color: 'var(--fg-muted)',
          }}
          title={formatQuoteCopyText(quote)}
        >
          {quote.text}
        </div>
      )}
    </div>
  );
}
