import { WeatherCard } from './WeatherCard';
import { WeatherGlyph } from './WeatherGlyph';
import { CityLabel, DetailLine, HighLow, Temperature } from './weatherParts';
import { LINE, relativeDayLabel, TRACK } from './weatherFormat';
import { weatherIcon, weatherInfo } from './weatherCodes';
import type { WeatherSnapshot } from './useWeather';


/** 预报 4×2 (left panel redesigned 2026-11-17): centred current panel | divider | five-day rows. */
export function ForecastWeather({ snapshot }: { snapshot: WeatherSnapshot }) {
  const { current, days } = snapshot;
  const info = weatherInfo(current.code);
  const rangeMin = Math.min(...days.map((day) => day.min));
  const rangeMax = Math.max(...days.map((day) => day.max));
  const span = Math.max(1, rangeMax - rangeMin);

  return (
    <WeatherCard testId="weather-forecast">
      <div className="flex h-full w-full items-stretch" style={{ padding: '7cqh 4cqw', gap: '4cqw' }}>
        <div
          className="flex flex-none flex-col items-center justify-between text-center"
          style={{ width: '36%', padding: '2cqh 0' }}
        >
          <CityLabel snapshot={snapshot} style={{ fontSize: 'min(8cqh, 3.6cqw)' }} />
          <div className="flex items-center justify-center" style={{ gap: '1.6cqw' }}>
            <WeatherGlyph icon={weatherIcon(current.code, current.isDay)} size="min(22cqh, 10cqw)" />
            <Temperature value={current.temperature} size="min(30cqh, 13.5cqw)" />
          </div>
          <div className="flex flex-col items-center" style={{ gap: '2cqh' }}>
            <span style={{ fontSize: 'min(8.5cqh, 3.8cqw)', fontWeight: 500, lineHeight: 1.1 }}>{info.label}</span>
            <DetailLine snapshot={snapshot} style={{ fontSize: 'min(6cqh, 2.6cqw)', lineHeight: 1.1 }} />
            <HighLow snapshot={snapshot} style={{ fontSize: 'min(6cqh, 2.6cqw)', lineHeight: 1.1 }} />
          </div>
        </div>

        <span aria-hidden="true" style={{ width: 1, flex: 'none', background: LINE }} />

        <div className="flex min-w-0 flex-1 flex-col justify-between">
          {days.map((day) => {
            const label = relativeDayLabel(day.date);
            const width = Math.max(8, ((day.max - day.min) / span) * 100);
            const left = Math.min(100 - width, ((day.min - rangeMin) / span) * 100);

            return (
              <div
                key={day.date}
                className="flex flex-1 items-center"
                style={{ gap: '2cqw', fontSize: 'min(3.4cqw, 8.5cqh)' }}
              >
                <span className="truncate" style={{ width: '15%', flex: 'none' }}>
                  {label}
                </span>
                <WeatherGlyph icon={weatherIcon(day.code, true)} size="1.7em" />
                <span
                  style={{
                    width: '12%',
                    flex: 'none',
                    textAlign: 'right',
                    fontVariantNumeric: 'tabular-nums',
                  }}
                >
                  {Math.round(day.min)}°
                </span>
                <div
                  className="relative flex-1 rounded-full"
                  style={{ height: '0.45em', background: TRACK }}
                >
                  <div
                    className="absolute inset-y-0 rounded-full"
                    style={{
                      left: `${left}%`,
                      width: `${width}%`,
                      background: 'linear-gradient(90deg, #7dd3fc, #fde047)',
                    }}
                  />
                </div>
                <span
                  style={{
                    width: '12%',
                    flex: 'none',
                    textAlign: 'right',
                    fontVariantNumeric: 'tabular-nums',
                  }}
                >
                  {Math.round(day.max)}°
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </WeatherCard>
  );
}
