import {
  formatClockAriaLabel,
  formatDate,
  formatTime,
  lunarText,
  weekdayLong,
  wideClockTimeFontSize,
} from './clockText';
import type { ClockSettings } from './types';

interface WideClockProps {
  now: Date;
  settings: ClockSettings;
}

/** DESIGN §10.3 大字横幅 4×2. cqw and cqh both refer to the widget container. */
export function WideClock({ now, settings }: WideClockProps) {
  const text = formatTime(now, settings.hour24);
  const lunar = settings.showLunar ? lunarText(now) : null;
  const timeFontSize = wideClockTimeFontSize(settings);

  return (
    <div
      data-testid="clock-wide"
      role="img"
      aria-label={formatClockAriaLabel(now, settings)}
      className="flex h-full w-full select-none flex-col"
      style={{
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
            className="flex items-baseline whitespace-nowrap"
            style={{ fontSize: timeFontSize, fontWeight: 250, lineHeight: 1 }}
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
          className="flex flex-col justify-center"
          style={{ width: '40%', height: '100%', fontSize: '12cqh', lineHeight: 1.32 }}
        >
          <span>{formatDate(now)}</span>
          <span>{weekdayLong(now)}</span>
          {lunar && (
            <span style={{ fontSize: '0.85em', color: 'var(--fg-muted)' }}>{lunar}</span>
          )}
        </div>
      </div>

    </div>
  );
}
