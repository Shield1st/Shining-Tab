import { WeatherCard } from './WeatherCard';
import { WeatherGlyph } from './WeatherGlyph';
import { Temperature } from './weatherParts';
import { LINE, MUTED, round } from './weatherFormat';
import { oldDataSuffix } from './weatherCache';
import { weatherIcon, weatherInfo } from './weatherCodes';
import type { WeatherSnapshot } from './useWeather';

/**
 * 紧凑 2×1 (redesigned 2026-11-17): a single centred group — icon, temperature, a hairline
 * divider and two short text lines — instead of pinning parts to opposite edges.
 */
export function BannerWeather({ snapshot }: { snapshot: WeatherSnapshot }) {
  const { current } = snapshot;
  const info = weatherInfo(current.code);
  const today = snapshot.days[0];

  return (
    <WeatherCard testId="weather-banner">
      <div className="flex h-full w-full items-center justify-center" style={{ padding: '0 6cqw', gap: '4cqw' }}>
        <WeatherGlyph icon={weatherIcon(current.code, current.isDay)} size="min(34cqh, 16cqw)" />
        <Temperature value={current.temperature} size="min(46cqh, 21cqw)" />
        <span
          aria-hidden="true"
          style={{ width: 1, height: '42cqh', flex: 'none', background: LINE }}
        />
        <div
          className="flex min-w-0 flex-col"
          style={{ fontSize: 'min(15cqh, 7cqw)', lineHeight: 1.25, gap: '3cqh' }}
        >
          <span className="truncate" style={{ fontWeight: 500 }}>
            {info.label}
            {today && (
              <span style={{ color: MUTED, fontWeight: 400, marginLeft: '0.4em', fontVariantNumeric: 'tabular-nums' }}>
                {round(today.min)}~{round(today.max)}°
              </span>
            )}
          </span>
          <span className="truncate" style={{ color: MUTED }}>
            {snapshot.locationName}
            {oldDataSuffix(snapshot.fetchedAt)}
          </span>
        </div>
      </div>
    </WeatherCard>
  );
}
