import { useState } from 'react';
import { formatDate, formatTime, lunarText, weekdayShort } from './clockText';
import { CLOCK_TIME_TYPOGRAPHY_STYLE, clockTypographyVars } from './clockTypography';
import type { ClockSettings } from './types';

interface FlipClockProps {
  now: Date;
  settings: ClockSettings;
}

interface FlipCardProps {
  value: string;
  label: string;
  testId: string;
}

function FlipCard({ value, label, testId }: FlipCardProps) {
  const [pair, setPair] = useState({ current: value, prev: value, flipId: 0 });

  if (pair.current !== value) {
    setPair({ current: value, prev: pair.current, flipId: pair.flipId + 1 });
  }

  const isFlipping = pair.flipId > 0 && pair.prev !== pair.current;

  return (
    <div
      data-testid={testId}
      aria-label={`${label} ${value}`}
      className="flip-card relative select-none"
      style={{
        width: '1.62em',
        height: '1.46em',
        borderRadius: '0.2em',
        perspective: '420px',
      }}
    >
      {/* Static upper half: shows current value */}
      <div
        className="flip-card-half flip-card-half-upper"
        style={{
          backgroundColor: 'var(--flip-card-bg)',
          borderColor: 'var(--flip-card-border)',
        }}
      >
        <span className="flip-card-digit flip-card-digit-upper">{pair.current}</span>
      </div>

      {/* Static lower half: shows current value (visible immediately under reduced-motion) */}
      <div
        className="flip-card-half flip-card-half-lower"
        style={{
          backgroundColor: 'var(--flip-card-bg-lower)',
          borderColor: 'var(--flip-card-border)',
        }}
      >
        <span className="flip-card-digit flip-card-digit-lower">{pair.current}</span>
      </div>

      {/* Animated split-flap layers (hidden automatically under prefers-reduced-motion: reduce) */}
      {isFlipping && (
        <div key={pair.flipId} className="flip-card-flaps pointer-events-none absolute inset-0" aria-hidden="true">
          <div
            className="flip-card-half flip-card-half-lower flip-card-flap flip-card-flap-lower-hold"
            style={{
              backgroundColor: 'var(--flip-card-bg-lower)',
              borderColor: 'var(--flip-card-border)',
            }}
          >
            <span className="flip-card-digit flip-card-digit-lower">{pair.prev}</span>
          </div>
          <div
            className="flip-card-half flip-card-half-upper flip-card-flap flip-card-flap-top"
            style={{
              backgroundColor: 'var(--flip-card-bg)',
              borderColor: 'var(--flip-card-border)',
            }}
          >
            <span className="flip-card-digit flip-card-digit-upper">{pair.prev}</span>
          </div>
          <div
            className="flip-card-half flip-card-half-lower flip-card-flap flip-card-flap-bottom"
            style={{
              backgroundColor: 'var(--flip-card-bg-lower)',
              borderColor: 'var(--flip-card-border)',
            }}
          >
            <span className="flip-card-digit flip-card-digit-lower">{pair.current}</span>
          </div>
        </div>
      )}

      {/* Center split hinge line */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-1/2 z-20 h-px -translate-y-1/2"
        style={{ backgroundColor: 'var(--flip-card-hinge)' }}
      />
    </div>
  );
}

/** Pure-CSS 3D split-flap clock (4×2). Honors hour24, showSeconds, showLunar, data-tone, and reduced-motion. */
export function FlipClock({ now, settings }: FlipClockProps) {
  const text = formatTime(now, settings.hour24);
  const [hoursRaw, minutes] = text.main.split(':');
  const hours = settings.hour24 ? hoursRaw.padStart(2, '0') : hoursRaw.padStart(2, '0');
  const lunar = settings.showLunar ? lunarText(now) : null;

  const cardFontSize = settings.showSeconds
    ? settings.hour24
      ? 'min(12.2cqw, 42cqh)'
      : 'min(11.4cqw, 40cqh)'
    : 'min(16.5cqw, 46cqh)';

  return (
    <div
      data-testid="clock-flip"
      className="flex h-full w-full select-none flex-col items-center justify-center"
      style={{
        ...clockTypographyVars(settings),
        containerType: 'size',
        color: 'var(--fg)',
        fontVariantNumeric: 'tabular-nums',
      }}
    >
      <div
        data-testid="clock-flip-time"
        className="flex items-center justify-center whitespace-nowrap"
        style={{
          ...CLOCK_TIME_TYPOGRAPHY_STYLE,
          fontSize: cardFontSize,
          gap: '0.22em',
          lineHeight: 1,
        }}
      >
        {text.meridiem && (
          <span
            data-testid="clock-flip-meridiem"
            className="shrink-0 whitespace-nowrap rounded-md border px-1.5 py-1 font-medium leading-none"
            style={{
              fontSize: 'clamp(11px, 4.2cqw, 14px)',
              color: 'var(--fg-muted)',
              backgroundColor: 'var(--flip-card-bg)',
              borderColor: 'var(--flip-card-border)',
              backdropFilter: 'blur(14px)',
              WebkitBackdropFilter: 'blur(14px)',
            }}
          >
            {text.meridiem}
          </span>
        )}
        <FlipCard
          value={hours}
          label="小时"
          testId="clock-flip-hours"
        />
        <span
          aria-hidden="true"
          className="font-light opacity-75"
          style={{ fontSize: '0.72em', textShadow: 'var(--text-halo)' }}
        >
          :
        </span>
        <FlipCard value={minutes} label="分钟" testId="clock-flip-minutes" />
        {settings.showSeconds && (
          <>
            <span
              aria-hidden="true"
              className="font-light opacity-75"
              style={{ fontSize: '0.72em', textShadow: 'var(--text-halo)' }}
            >
              :
            </span>
            <FlipCard value={text.seconds} label="秒" testId="clock-flip-seconds" />
          </>
        )}
      </div>

      <div
        data-testid="clock-flip-meta"
        className="flex items-center justify-center whitespace-nowrap"
        style={{
          fontSize: 'min(4.2cqw, 11.5cqh)',
          color: 'var(--fg-muted)',
          textShadow: 'var(--text-halo)',
          marginTop: '0.55em',
          gap: '0.45em',
          lineHeight: 1.2,
        }}
      >
        <span>
          {formatDate(now)} {weekdayShort(now)}
        </span>
        {lunar && (
          <>
            <span aria-hidden="true">·</span>
            <span>{lunar}</span>
          </>
        )}
      </div>
    </div>
  );
}
