import { Globe2 } from 'lucide-react';
import { openSettingsTab } from '../../components/settings/navigation';
import { useLayoutStore } from '../../store/layoutStore';
import { formatRelativeOffset, formatTimeInZone } from '../clock/clockText';
import { CLOCK_TIME_TYPOGRAPHY_STYLE, clockTypographyVars } from '../clock/clockTypography';
import { useNow } from '../useNow';
import { useWidgetVariant } from '../useWidgetVariant';

const MINUTE_MS = 60_000;
const COMPACT_LIMIT = 2;
const WIDE_LIMIT = 4;

/**
 * Dedicated offline World Clock widget:
 * - `default` (2×2): shows up to 2 remote cities stacked cleanly.
 * - `wide` (4×2): shows up to 4 remote cities in a balanced 2-column grid.
 */
export function WorldClockWidget({ id }: { id?: string }) {
  const cities = useLayoutStore((state) => state.widgets.worldClock.cities);
  const hour24 = useLayoutStore((state) => state.widgets.clock.hour24);
  const fontStyle = useLayoutStore((state) => state.widgets.clock.fontStyle);
  const fontWeight = useLayoutStore((state) => state.widgets.clock.fontWeight);
  const variant = useWidgetVariant(id);
  const now = useNow(MINUTE_MS);
  const typographyVars = clockTypographyVars({ fontStyle, fontWeight });

  const isWide = variant === 'wide';
  const visibleCities = cities.slice(0, isWide ? WIDE_LIMIT : COMPACT_LIMIT);

  if (visibleCities.length === 0) {
    return (
      <div
        data-testid={isWide ? 'world-clock-wide' : 'world-clock-compact'}
        className="flex h-full w-full select-none flex-col items-center justify-center px-3 text-center"
        style={{
          ...typographyVars,
          containerType: 'size',
          color: 'var(--fg)',
          textShadow: 'var(--text-halo)',
        }}
      >
        <Globe2
          className="mb-1.5 opacity-80"
          style={{ width: isWide ? 'min(8cqw, 22cqh)' : 'min(18cqw, 20cqh)', height: isWide ? 'min(8cqw, 22cqh)' : 'min(18cqw, 20cqh)' }}
        />
        <span
          className="font-medium"
          style={{ fontSize: isWide ? 'min(4.8cqw, 14cqh)' : 'min(9.5cqw, 13cqh)' }}
        >
          未添加城市
        </span>
        <button
          type="button"
          data-testid="world-clock-open-settings"
          onClick={() => openSettingsTab('widgets')}
          className="no-drag mt-1.5 rounded-full px-2.5 py-0.5 transition-opacity hover:opacity-100 opacity-80"
          style={{
            fontSize: isWide ? 'min(3.8cqw, 11cqh)' : 'min(7.8cqw, 10.5cqh)',
            color: 'var(--fg-muted)',
            backgroundColor: 'rgba(128, 128, 128, 0.16)',
          }}
        >
          前往设置添加
        </button>
      </div>
    );
  }

  if (isWide) {
    return (
      <div
        data-testid="world-clock-wide"
        className="grid h-full w-full select-none grid-cols-2 content-center"
        style={{
          ...typographyVars,
          containerType: 'size',
          color: 'var(--fg)',
          textShadow: 'var(--text-halo)',
          fontVariantNumeric: 'tabular-nums',
          columnGap: 'min(4.5cqw, 18px)',
          rowGap: 'min(7cqh, 12px)',
          padding: 'min(5cqh, 10px) min(4cqw, 16px)',
        }}
      >
        {visibleCities.map((city) => {
          const time = formatTimeInZone(now, hour24, city.timeZone);
          const offset = formatRelativeOffset(now, city.timeZone);
          return (
            <div
              key={city.id}
              data-testid={`world-clock-item-${city.id}`}
              className="flex min-w-0 items-center justify-between gap-1.5"
            >
              <div className="flex min-w-0 flex-col">
                <span
                  className="truncate font-medium leading-tight"
                  style={{ fontSize: 'min(4.8cqw, 15cqh)' }}
                >
                  {city.name}
                </span>
                <span
                  className="truncate leading-tight"
                  style={{
                    fontSize: 'min(3.3cqw, 10.5cqh)',
                    color: 'var(--fg-muted)',
                    marginTop: '0.15em',
                  }}
                >
                  {offset.summary}
                </span>
              </div>
              <div
                data-testid={`world-clock-time-${city.id}`}
                className="flex shrink-0 items-baseline whitespace-nowrap leading-none"
                style={{
                  ...CLOCK_TIME_TYPOGRAPHY_STYLE,
                  fontSize: hour24 ? 'min(7.8cqw, 24cqh)' : 'min(5.6cqw, 18cqh)',
                }}
              >
                <span>{time.main}</span>
                {time.meridiem && (
                  <span
                    className="whitespace-nowrap font-normal"
                    style={{
                      fontSize: '0.38em',
                      marginLeft: '0.2em',
                      color: 'var(--fg-muted)',
                    }}
                  >
                    {time.meridiem}
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    );
  }

  return (
    <div
      data-testid="world-clock-compact"
      className="flex h-full w-full select-none flex-col justify-center"
      style={{
        ...typographyVars,
        containerType: 'size',
        color: 'var(--fg)',
        textShadow: 'var(--text-halo)',
        fontVariantNumeric: 'tabular-nums',
        gap: 'min(9cqh, 14px)',
        padding: 'min(6cqh, 10px) min(6cqw, 12px)',
      }}
    >
      {visibleCities.map((city) => {
        const time = formatTimeInZone(now, hour24, city.timeZone);
        const offset = formatRelativeOffset(now, city.timeZone);
        return (
          <div
            key={city.id}
            data-testid={`world-clock-item-${city.id}`}
            className="flex min-w-0 items-center justify-between gap-2"
          >
            <div className="flex min-w-0 flex-col">
              <span
                className="truncate font-medium leading-tight"
                style={{ fontSize: 'min(10.5cqw, 13cqh)' }}
              >
                {city.name}
              </span>
              <span
                className="truncate leading-tight"
                style={{
                  fontSize: 'min(7.6cqw, 9.5cqh)',
                  color: 'var(--fg-muted)',
                  marginTop: '0.15em',
                }}
              >
                {offset.summary}
              </span>
            </div>
            <div
              data-testid={`world-clock-time-${city.id}`}
              className="flex shrink-0 items-baseline whitespace-nowrap leading-none"
              style={{
                ...CLOCK_TIME_TYPOGRAPHY_STYLE,
                fontSize: hour24 ? 'min(18cqw, 21cqh)' : 'min(15cqw, 18cqh)',
              }}
            >
              <span>{time.main}</span>
              {time.meridiem && (
                <span
                  className="whitespace-nowrap font-normal"
                  style={{
                    fontSize: '0.38em',
                    marginLeft: '0.2em',
                    color: 'var(--fg-muted)',
                  }}
                >
                  {time.meridiem}
                </span>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
