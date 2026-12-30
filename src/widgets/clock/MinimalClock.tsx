import {
  formatClockAriaLabel,
  formatDate,
  formatTime,
  lunarText,
  minimalClockTimeFontSize,
  weekdayShort,
} from './clockText';
import { CLOCK_TIME_TYPOGRAPHY_STYLE, clockTypographyVars } from './clockTypography';
import type { ClockSettings } from './types';

interface MinimalClockProps {
  now: Date;
  settings: ClockSettings;
}

/** DESIGN §10.3 极简 2×2: time, `11月16日 周一`, optional lunar — no card. */
export function MinimalClock({ now, settings }: MinimalClockProps) {
  const text = formatTime(now, settings.hour24);
  const lunar = settings.showLunar ? lunarText(now) : null;
  const timeFontSize = minimalClockTimeFontSize(settings);

  return (
    <div
      data-testid="clock-minimal"
      role="img"
      aria-label={formatClockAriaLabel(now, settings)}
      className="flex h-full w-full select-none flex-col items-center justify-center"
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
      <div
        style={{
          fontSize: '9cqw',
          color: 'var(--fg-muted)',
          marginTop: '0.55em',
          lineHeight: 1.25,
          textAlign: 'center',
        }}
      >
        {formatDate(now)} {weekdayShort(now)}
      </div>
      {lunar && (
        <div
          style={{
            fontSize: '9cqw',
            color: 'var(--fg-muted)',
            marginTop: '0.2em',
            lineHeight: 1.25,
            textAlign: 'center',
          }}
        >
          {lunar}
        </div>
      )}
    </div>
  );
}
