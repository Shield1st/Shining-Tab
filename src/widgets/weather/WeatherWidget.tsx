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
  fontSize: 'min(8.5cqw, 8.5cqh)',
  fontWeight: 500,
  lineHeight: 1.15,
};

const LOADING_TITLE_STYLE: CSSProperties = { ...TITLE_STYLE, fontSize: 'min(8cqw, 8cqh)', color: MUTED };

const DETAIL_STYLE: CSSProperties = {
  fontSize: 'min(6.4cqw, 6.4cqh)',
  color: MUTED,
  lineHeight: 1.2,
};

function StateCard({ testId, children }: { testId: string; children: ReactNode }) {
  return (
    <WeatherCard testId={testId}>
      <div
        className="flex h-full w-full flex-col items-center justify-center text-center"
        style={{ gap: 'min(4cqh, 4cqw)', padding: '6cqw' }}
      >
        {children}
      </div>
    </WeatherCard>
  );
}

function StateButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="no-drag rounded-full transition-[filter] hover:brightness-110"
      style={{
        fontSize: 'min(7cqw, 9cqh)',
        padding: '0.55em 1.4em',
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
  const cityName = useLayoutStore((state) => state.widgets.weather.city?.name ?? null);
  const { status, snapshot, error, retry } = useWeather();

  // Cache lookup in flight: an empty transparent shell, so a cached snapshot never flashes a spinner.
  if (status === 'pending') return <WeatherCard testId="weather-pending">{null}</WeatherCard>;

  if (!snapshot) {
    if (status === 'unlocated') {
      return (
        <StateCard testId="weather-unlocated">
          <span style={TITLE_STYLE}>未设置城市</span>
          <StateButton label="设置城市" onClick={() => openSettingsTab('widgets')} />
        </StateCard>
      );
    }
    if (status === 'error') {
      return (
        <StateCard testId="weather-error">
          <span style={TITLE_STYLE}>天气获取失败</span>
          <span style={DETAIL_STYLE}>{error ?? '网络不可用'}</span>
          <StateButton label="重试" onClick={retry} />
        </StateCard>
      );
    }
    return (
      <StateCard testId="weather-loading">
        <span className="truncate max-w-full" style={LOADING_TITLE_STYLE}>
          {cityName ?? ''}
        </span>
        <div className="flex items-center justify-center" style={{ gap: '0.6em', color: MUTED }}>
          <Loader2 className="animate-spin" aria-hidden="true" style={{ width: 16, height: 16 }} strokeWidth={2} />
          <span style={DETAIL_STYLE}>正在获取天气…</span>
        </div>
      </StateCard>
    );
  }

  if (variant === 'banner') return <BannerWeather snapshot={snapshot} />;
  if (variant === 'forecast') return <ForecastWeather snapshot={snapshot} />;
  return <CurrentWeather snapshot={snapshot} />;
}
