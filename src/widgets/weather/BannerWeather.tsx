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
  const stale = oldDataSuffix(snapshot.fetchedAt);

  return (
    <WeatherCard testId="weather-banner">
      <div className="flex h-full w-full items-center justify-center" style={{ padding: '0 3cqw', gap: '2.5cqw' }}>
        <WeatherGlyph icon={weatherIcon(current.code, current.isDay)} size="min(30cqh, 13cqw)" />
        <Temperature value={current.temperature} size="min(38cqh, 17cqw)" />
        <span
          aria-hidden="true"
          style={{ width: 1, height: '42cqh', flex: 'none', background: LINE }}
        />
        <div
          className="flex min-w-0 flex-col"
          style={{ fontSize: 'min(15cqh, 7cqw)', lineHeight: 1.25, gap: '3cqh' }}
        >
          <div className="flex min-w-0 items-baseline" style={{ gap: '0.25em' }}>
            <span className="truncate" style={{ fontWeight: 500 }}>
              {info.label}
            </span>
            {today && (
              <span
                style={{
                  color: MUTED,
                  fontWeight: 400,
                  fontVariantNumeric: 'tabular-nums',
                  whiteSpace: 'nowrap',
                  flex: 'none',
                }}
              >
                {round(today.min)}~{round(today.max)}°
              </span>
            )}
          </div>
          <div className="flex min-w-0 items-center" style={{ color: MUTED, gap: '0.2em' }}>
            <span className="truncate">{snapshot.locationName}</span>
            {stale && (
              <span style={{ fontSize: '0.85em', whiteSpace: 'nowrap', flex: 'none' }}>
                {stale}
              </span>
            )}
          </div>
        </div>
      </div>
    </WeatherCard>
  );
}
