import type { CSSProperties, ReactNode } from 'react';

interface WeatherCardProps {
  testId: string;
  children: ReactNode;
}

/** Text straight on the wallpaper, sharing the clock's tone variables (DESIGN §7.2, §10.4). */
const MINIMAL_VARS = {
  '--wx-fg': 'var(--fg)',
  '--wx-muted': 'var(--fg-muted)',
  '--wx-line': 'color-mix(in srgb, var(--fg) 30%, transparent)',
  '--wx-track': 'color-mix(in srgb, var(--fg) 22%, transparent)',
  '--wx-button': 'color-mix(in srgb, var(--fg) 16%, transparent)',
} as CSSProperties;

/**
 * Weather shell: a single minimal style (no background), matching the clock.
 * The gradient-card style was removed at the user's request (DESIGN §10.4, 2026-11-17).
 */
export function WeatherCard({ testId, children }: WeatherCardProps) {
  return (
    <div
      data-testid={testId}
      className="relative h-full w-full select-none overflow-hidden"
      style={{
        containerType: 'size',
        ...MINIMAL_VARS,
        color: 'var(--wx-fg)',
        textShadow: 'var(--text-halo)',
      }}
    >
      {children}
    </div>
  );
}
