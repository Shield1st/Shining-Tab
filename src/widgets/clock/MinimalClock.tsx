import { formatGreeting } from './clockGreeting';
import {
  formatClockAriaLabel,
  formatDate,
  formatTime,
  lunarText,
  minimalClockTimeFontSize,
  weekdayShort,
} from './clockText';
import { CLOCK_TIME_TYPOGRAPHY_STYLE, clockTypographyVars } from './clockTypography';
import { formatQuoteCopyText, resolveClockQuote } from './dailyQuotes';
import type { ClockSettings } from './types';

interface MinimalClockProps {
  now: Date;
  settings: ClockSettings;
}

/** DESIGN §10.3 极简 2×2: time, optional greeting, `11月16日 周一`, optional lunar, optional quote — no card. */
export function MinimalClock({ now, settings }: MinimalClockProps) {
  const text = formatTime(now, settings.hour24);
  const lunar = settings.showLunar ? lunarText(now) : null;
  const greeting = settings.showGreeting ? formatGreeting(now, settings.greetingName) : null;
  const quote = settings.showQuote ? resolveClockQuote(now, settings.customMotto) : null;
  const extraLines = (greeting ? 1 : 0) + (quote ? 1 : 0);
  const isDense = extraLines >= 2;
  const isCompact = extraLines === 1;
  const timeFontSize = minimalClockTimeFontSize({
    hour24: settings.hour24,
    showSeconds: settings.showSeconds,
    showLunar: Boolean(lunar),
    showGreeting: Boolean(greeting),
    showQuote: Boolean(quote),
  });

  const metaFontSize = isDense
    ? 'min(7.8cqw, 8.2cqh)'
    : isCompact
      ? 'min(8.5cqw, 9cqh)'
      : '9cqw';
  const secondaryFontSize = isDense
    ? 'min(7.2cqw, 7.6cqh)'
    : isCompact
      ? 'min(7.8cqw, 8.4cqh)'
      : '9cqw';
  const metaLineHeight = isDense ? 1.18 : isCompact ? 1.2 : 1.25;

  return (
    <div
      data-testid="clock-minimal"
      role="img"
      aria-label={formatClockAriaLabel(now, settings)}
      className="flex h-full w-full select-none flex-col items-center justify-center overflow-hidden px-1.5"
      style={{
        ...clockTypographyVars(settings),
        containerType: 'size',
        color: 'var(--fg)',
        textShadow: 'var(--text-halo)',
        fontVariantNumeric: 'tabular-nums',
      }}
    >
      <div
        data-testid="clock-minimal-time"
        className="flex max-w-full items-baseline whitespace-nowrap"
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
      {greeting && (
        <div
          data-testid="clock-minimal-greeting"
          className="w-full truncate text-center"
          style={{
            fontSize: secondaryFontSize,
            color: 'var(--fg-muted)',
            marginTop: isDense ? '0.28em' : '0.38em',
            lineHeight: metaLineHeight,
          }}
          title={greeting}
        >
          {greeting}
        </div>
      )}
      <div
        className="w-full truncate text-center"
        style={{
          fontSize: metaFontSize,
          color: 'var(--fg-muted)',
          marginTop: greeting ? (isDense ? '0.14em' : '0.18em') : isCompact ? '0.38em' : '0.55em',
          lineHeight: metaLineHeight,
        }}
      >
        {formatDate(now)} {weekdayShort(now)}
      </div>
      {lunar && (
        <div
          className="w-full truncate text-center"
          style={{
            fontSize: isDense || isCompact ? secondaryFontSize : '9cqw',
            color: 'var(--fg-muted)',
            marginTop: isDense ? '0.12em' : isCompact ? '0.15em' : '0.2em',
            lineHeight: metaLineHeight,
          }}
        >
          {lunar}
        </div>
      )}
      {quote && (
        <div
          data-testid="clock-minimal-quote"
          className="w-full truncate text-center"
          style={{
            fontSize: isDense ? 'min(7cqw, 7.4cqh)' : 'min(7.5cqw, 8cqh)',
            color: 'var(--fg-muted)',
            marginTop: isDense ? '0.18em' : '0.28em',
            lineHeight: metaLineHeight,
          }}
          title={formatQuoteCopyText(quote)}
        >
          {quote.text}
        </div>
      )}
    </div>
  );
}
