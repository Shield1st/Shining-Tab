import { WeatherCard } from './WeatherCard';
import { WeatherGlyph } from './WeatherGlyph';
import { CityLabel, HighLow, Temperature } from './weatherParts';
import { weatherIcon, weatherInfo } from './weatherCodes';
import type { WeatherSnapshot } from './useWeather';

/**
 * 标准 2×2 (DESIGN §10.4, redesigned 2026-11-17): one centred column so a square card has no
 * empty side — city on top, icon + temperature as one group, condition and high/low below.
 */
export function CurrentWeather({ snapshot }: { snapshot: WeatherSnapshot }) {
  const { current } = snapshot;
  const info = weatherInfo(current.code);

  return (
    <WeatherCard testId="weather-current">
      <div
        className="flex h-full w-full flex-col items-center justify-between text-center"
        style={{ padding: '9cqh 8cqw 9cqh' }}
      >
        <CityLabel snapshot={snapshot} style={{ fontSize: 'min(8cqw, 8cqh)' }} />

        <div className="flex items-center justify-center" style={{ gap: '3cqw' }}>
          <WeatherGlyph icon={weatherIcon(current.code, current.isDay)} size="min(24cqw, 24cqh)" />
          <Temperature value={current.temperature} size="min(30cqw, 30cqh)" />
        </div>

        <div className="flex flex-col items-center" style={{ gap: '1.6cqh' }}>
          <span style={{ fontSize: 'min(8.5cqw, 8.5cqh)', fontWeight: 500, lineHeight: 1.1 }}>{info.label}</span>
          <HighLow snapshot={snapshot} style={{ fontSize: 'min(6.4cqw, 6.4cqh)', lineHeight: 1.1 }} />
        </div>
      </div>
    </WeatherCard>
  );
}
