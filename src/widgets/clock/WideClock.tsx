import { formatDate, formatTime, lunarText, weekdayLong } from './clockText';
import type { ClockSettings } from './types';

interface WideClockProps {
  now: Date;
  settings: ClockSettings;
}

/** DESIGN §10.3 大字横幅 4×2. cqw refers to the 60% time column, cqh to the widget. */
export function WideClock({ now, settings }: WideClockProps) {
  const text = formatTime(now, settings.hour24);
  const lunar = settings.showLunar ? lunarText(now) : null;

  return (
    <div
      data-testid="clock-wide"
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
          style={{ width: '60%', height: '100%', containerType: 'inline-size' }}
        >
          <div
            className="flex items-baseline"
            style={{ fontSize: 'min(28cqw, 70cqh)', fontWeight: 250, lineHeight: 1 }}
          >
            <span>{text.main}</span>
            {text.meridiem && (
              <span style={{ fontSize: '0.3em', marginLeft: '0.25em', fontWeight: 400 }}>
                {text.meridiem}
              </span>
            )}
            {settings.showSeconds && (
              <span style={{ fontSize: '0.3em', marginLeft: '0.18em', fontWeight: 400 }}>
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
