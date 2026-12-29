import type { CSSProperties, ReactNode } from 'react';
import { Loader2 } from 'lucide-react';
import { openSettingsTab } from '../../components/settings/navigation';
import { useLayoutStore } from '../../store/layoutStore';
import { useWidgetVariant } from '../useWidgetVariant';
import { BannerWeather } from './BannerWeather';
import { CurrentWeather } from './CurrentWeather';
import { ForecastWeather } from './ForecastWeather';
import { WeatherCard } from './WeatherCard';
import { MUTED } from './weatherFormat';
import { useWeather } from './useWeather';

const TITLE_STYLE: CSSProperties = {
  fontSize: 'clamp(11px, min(8.5cqw, 8.5cqh), 20px)',
  fontWeight: 500,
  lineHeight: 1.15,
};

const LOADING_TITLE_STYLE: CSSProperties = {
  ...TITLE_STYLE,
  fontSize: 'clamp(10px, min(8cqw, 8cqh), 18px)',
  color: MUTED,
};

const DETAIL_STYLE: CSSProperties = {
  fontSize: 'clamp(10px, min(6.4cqw, 6.4cqh), 15px)',
  color: MUTED,
  lineHeight: 1.2,
};

const BANNER_TITLE_STYLE: CSSProperties = {
  fontSize: 'clamp(9px, 8cqw, 14px)',
  fontWeight: 500,
  lineHeight: 1.15,
};

const BANNER_LOADING_TITLE_STYLE: CSSProperties = {
  ...BANNER_TITLE_STYLE,
  fontSize: 'clamp(9px, 7.6cqw, 13px)',
  color: MUTED,
};

const BANNER_DETAIL_STYLE: CSSProperties = {
  fontSize: 'clamp(9px, 7cqw, 12px)',
  color: MUTED,
  lineHeight: 1.15,
};

function StateCard({
  testId,
  isBanner,
  children,
}: {
  testId: string;
  isBanner: boolean;
  children: ReactNode;
}) {
  return (
    <WeatherCard testId={testId}>
      <div
        className={
          isBanner
            ? 'flex h-full w-full flex-row items-center justify-center'
            : 'flex h-full w-full flex-col items-center justify-center text-center'
        }
        style={
          isBanner
            ? { gap: 'min(2.5cqw, 8px)', padding: '0 2.5cqw' }
            : { gap: 'min(4cqh, 4cqw)', padding: '6cqw' }
        }
      >
        {children}
      </div>
    </WeatherCard>
  );
}

function StateButton({
  label,
  isBanner,
  onClick,
}: {
  label: string;
  isBanner: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="no-drag inline-flex shrink-0 items-center justify-center rounded-full transition-[filter] hover:brightness-110"
      style={{
        fontSize: isBanner ? 'clamp(9px, 7.5cqw, 13px)' : 'clamp(10px, min(7cqw, 9cqh), 16px)',
        padding: isBanner ? '0.35em 0.55em' : '0.5em 1.35em',
        minHeight: isBanner ? '22px' : undefined,
        lineHeight: 1.1,
        whiteSpace: 'nowrap',
        background: 'var(--wx-button)',
        color: 'var(--wx-fg)',
        textShadow: 'none',
      }}
    >
      {label}
    </button>
  );
}

/** DESIGN §10.4.1 empty-cache states: no skeleton, text on the wallpaper, centre-aligned. */
export function WeatherWidget({ id }: { id?: string }) {
  const variant = useWidgetVariant(id);
  const isBanner = variant === 'banner';
  const cityName = useLayoutStore((state) => state.widgets.weather.city?.name ?? null);
  const { status, snapshot, error, retry } = useWeather();

  // Cache lookup in flight: an empty transparent shell, so a cached snapshot never flashes a spinner.
  if (status === 'pending') return <WeatherCard testId="weather-pending">{null}</WeatherCard>;

  if (!snapshot) {
    if (status === 'unlocated') {
      return (
        <StateCard testId="weather-unlocated" isBanner={isBanner}>
          <span
            className={isBanner ? 'min-w-0 truncate' : undefined}
            style={isBanner ? BANNER_TITLE_STYLE : TITLE_STYLE}
          >
            未设置城市
          </span>
          <StateButton label="设置城市" isBanner={isBanner} onClick={() => openSettingsTab('widgets')} />
        </StateCard>
      );
    }
    if (status === 'error') {
      if (isBanner) {
        return (
          <StateCard testId="weather-error" isBanner>
            <div className="flex min-w-0 flex-col items-start text-left" style={{ gap: '2px' }}>
              <span className="max-w-full truncate" style={BANNER_TITLE_STYLE}>
                天气获取失败
              </span>
              <span className="max-w-full truncate" style={BANNER_DETAIL_STYLE}>
                {error ?? '网络不可用'}
              </span>
            </div>
            <StateButton label="重试" isBanner onClick={retry} />
          </StateCard>
        );
      }
      return (
        <StateCard testId="weather-error" isBanner={false}>
          <span style={TITLE_STYLE}>天气获取失败</span>
          <span style={DETAIL_STYLE}>{error ?? '网络不可用'}</span>
          <StateButton label="重试" isBanner={false} onClick={retry} />
        </StateCard>
      );
    }
    if (isBanner) {
      return (
        <StateCard testId="weather-loading" isBanner>
          <Loader2
            className="shrink-0 animate-spin"
            aria-hidden="true"
            style={{ width: '1.15em', height: '1.15em', fontSize: BANNER_DETAIL_STYLE.fontSize, color: MUTED }}
            strokeWidth={2}
          />
          <div className="flex min-w-0 flex-col items-start text-left" style={{ gap: '2px' }}>
            {cityName && (
              <span className="max-w-full truncate" style={BANNER_LOADING_TITLE_STYLE}>
                {cityName}
              </span>
            )}
            <span className="max-w-full truncate" style={BANNER_DETAIL_STYLE}>
              正在获取天气…
            </span>
          </div>
        </StateCard>
      );
    }
    return (
      <StateCard testId="weather-loading" isBanner={false}>
        {cityName && (
          <span className="max-w-full truncate" style={LOADING_TITLE_STYLE}>
            {cityName}
          </span>
        )}
        <div
          className="flex items-center justify-center"
          style={{ gap: '0.5em', fontSize: DETAIL_STYLE.fontSize, color: MUTED, lineHeight: DETAIL_STYLE.lineHeight }}
        >
          <Loader2
            className="shrink-0 animate-spin"
            aria-hidden="true"
            style={{ width: '1.15em', height: '1.15em' }}
            strokeWidth={2}
          />
          <span>正在获取天气…</span>
        </div>
      </StateCard>
    );
  }

  if (variant === 'banner') return <BannerWeather snapshot={snapshot} />;
  if (variant === 'forecast') return <ForecastWeather snapshot={snapshot} />;
  return <CurrentWeather snapshot={snapshot} />;
}
