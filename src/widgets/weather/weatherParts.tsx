import { Navigation } from 'lucide-react';
import type { CSSProperties } from 'react';
import type { WeatherSnapshot } from './useWeather';
import { oldDataSuffix } from './weatherCache';
import { beaufort, MUTED, round } from './weatherFormat';


/**
 * Location line: optional "auto" arrow + truncated city name. A stale snapshot appends the
 * weak ` · N小时前` / ` · N天前` hint (DESIGN §10.4.1); `suffix` overrides the computed text.
 */
export function CityLabel({
  snapshot,
  style,
  suffix,
}: {
  snapshot: WeatherSnapshot;
  style?: CSSProperties;
  suffix?: string;
}) {
  const stale = suffix ?? oldDataSuffix(snapshot.fetchedAt);
  return (
    <div
      className="flex min-w-0 max-w-full items-center justify-center"
      style={{ gap: '0.35em', fontWeight: 500, lineHeight: 1.2, ...style }}
    >
      {snapshot.isAuto && (
        <Navigation
          aria-hidden="true"
          style={{ width: '0.85em', height: '0.85em', flex: 'none', opacity: 0.9 }}
          strokeWidth={2.2}
        />
      )}
      <span className="truncate">{snapshot.locationName}</span>
      {stale && (
        <span
          style={{
            color: MUTED,
            fontWeight: 400,
            fontSize: '0.8em',
            whiteSpace: 'nowrap',
            flex: 'none',
          }}
        >
          {stale}
        </span>
      )}
    </div>
  );
}

/** Big temperature; the degree sign is optically smaller so the number stays centred. */
export function Temperature({ value, size }: { value: number; size: string }) {
  return (
    <span
      style={{
        fontSize: size,
        fontWeight: 300,
        lineHeight: 0.9,
        letterSpacing: '-0.03em',
        fontVariantNumeric: 'tabular-nums',
      }}
    >
      {round(value)}
      <span style={{ fontSize: '0.62em', verticalAlign: '0.42em', marginLeft: '0.02em' }}>°</span>
    </span>
  );
}

/** "最高 22° 最低 12°" */
export function HighLow({ snapshot, style }: { snapshot: WeatherSnapshot; style?: CSSProperties }) {
  const today = snapshot.days[0];
  if (!today) return null;
  return (
    <span style={{ color: MUTED, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap', ...style }}>
      最高 {round(today.max)}° 最低 {round(today.min)}°
    </span>
  );
}

/** "体感 16° · 湿度 60% · 风力 3 级" (fields missing in old cached data are skipped). */
export function DetailLine({ snapshot, style }: { snapshot: WeatherSnapshot; style?: CSSProperties }) {
  const { current } = snapshot;
  const parts = [`体感 ${round(current.apparentTemperature)}°`];
  if (current.humidity !== undefined) parts.push(`湿度 ${round(current.humidity)}%`);
  if (current.windSpeed !== undefined) parts.push(`风力 ${beaufort(current.windSpeed)} 级`);
  return (
    <span style={{ color: MUTED, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap', ...style }}>
      {parts.join(' · ')}
    </span>
  );
}
