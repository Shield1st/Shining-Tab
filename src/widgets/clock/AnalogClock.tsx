import {
  formatClockAriaLabel,
  hourAngle,
  isHourHandWrapping,
  isMinuteHandWrapping,
  isSecondHandWrapping,
  minuteAngle,
  secondAngle,
  weekdayShort,
} from './clockText';
import type { ClockSettings } from './types';

interface AnalogClockProps {
  now: Date;
  settings: ClockSettings;
}

const TICKS = Array.from({ length: 60 }, (_, index) => index);
const HAND_TRANSITION = 'transform .3s cubic-bezier(.4,2.08,.55,.44)';

/**
 * DESIGN §10.3 表盘 2×2. Honors `settings.showSeconds` for the seconds hand;
 * wrapping any hand back to 0° disables its transition so it does not spin backwards.
 */
export function AnalogClock({ now, settings }: AnalogClockProps) {
  const day = now.getDate();

  return (
    <div
      data-testid="clock-analog"
      role="img"
      aria-label={formatClockAriaLabel(now, settings)}
      className="flex h-full w-full select-none items-center justify-center"
      style={{ containerType: 'size', color: 'var(--fg)' }}
    >
      <div
        className="relative border border-[rgba(255,255,255,0.35)] bg-[rgba(255,255,255,0.55)] dark:bg-[rgba(255,255,255,0.14)]"
        style={{
          width: 'calc(100cqmin - 8px)',
          height: 'calc(100cqmin - 8px)',
          borderRadius: '50%',
          backdropFilter: 'blur(16px)',
          WebkitBackdropFilter: 'blur(16px)',
        }}
      >
        <svg viewBox="0 0 100 100" className="absolute inset-0 h-full w-full" aria-hidden="true">
          {TICKS.map((tick) => {
            const isHour = tick % 5 === 0;
            const isCardinal = tick % 15 === 0;
            return (
              <line
                key={tick}
                x1="50"
                y1="1.4"
                x2="50"
                y2={isCardinal ? 10.2 : isHour ? 6.6 : 3.8}
                transform={`rotate(${tick * 6} 50 50)`}
                stroke="currentColor"
                strokeWidth={isCardinal ? 2.4 : isHour ? 1.2 : 0.6}
                strokeLinecap="round"
                opacity={isCardinal ? 1 : isHour ? 0.85 : 0.5}
              />
            );
          })}
        </svg>

        <div
          data-hand="hour"
          style={{
            position: 'absolute',
            left: '50%',
            bottom: '50%',
            height: '25%',
            width: '3.5%',
            marginLeft: '-1.75%',
            borderRadius: 9999,
            background: 'var(--fg)',
            transformOrigin: '50% 100%',
            transform: `rotate(${hourAngle(now)}deg)`,
            transition: isHourHandWrapping(now) ? 'none' : HAND_TRANSITION,
          }}
        />
        <div
          data-hand="minute"
          style={{
            position: 'absolute',
            left: '50%',
            bottom: '50%',
            height: '36%',
            width: '2.5%',
            marginLeft: '-1.25%',
            borderRadius: 9999,
            background: 'var(--fg)',
            transformOrigin: '50% 100%',
            transform: `rotate(${minuteAngle(now)}deg)`,
            transition: isMinuteHandWrapping(now) ? 'none' : HAND_TRANSITION,
          }}
        />
        {settings.showSeconds && (
          <div
            data-hand="second"
            style={{
              position: 'absolute',
              left: '50%',
              bottom: '41%',
              height: '49%',
              width: '1%',
              marginLeft: '-0.5%',
              borderRadius: 9999,
              background: '#f97316',
              transformOrigin: '50% 81.63%',
              transform: `rotate(${secondAngle(now)}deg)`,
              transition: isSecondHandWrapping(now) ? 'none' : HAND_TRANSITION,
            }}
          />
        )}

        <div
          className="absolute select-none text-center"
          style={{
            left: 0,
            right: 0,
            bottom: '21%',
            fontSize: '7cqmin',
            lineHeight: 1,
            color: 'var(--fg)',
            textShadow: 'var(--text-halo)',
            fontVariantNumeric: 'tabular-nums',
          }}
        >
          {weekdayShort(now)} {day}
        </div>

        <div
          style={{
            position: 'absolute',
            left: '50%',
            top: '50%',
            width: '6%',
            height: '6%',
            marginLeft: '-3%',
            marginTop: '-3%',
            borderRadius: '50%',
            background: 'var(--fg)',
          }}
        />
      </div>
    </div>
  );
}
