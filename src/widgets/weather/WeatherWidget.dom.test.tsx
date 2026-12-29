// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { SETTINGS_TAB_KEY } from '../../components/settings/navigation';
import { useLayoutStore } from '../../store/layoutStore';
import { BannerWeather } from './BannerWeather';
import { WeatherWidget } from './WeatherWidget';
import type { WeatherSnapshot } from './weatherCache';

const HOUR = 60 * 60 * 1000;
const NOW = Date.UTC(2026, 11, 29, 12, 0, 0);

const URUMQI = {
  name: '乌鲁木齐市',
  latitude: 43.8256,
  longitude: 87.6168,
  admin: '新疆',
  country: '中国',
};

const WIDGET_ID = 'weather-test-widget';

const setWidgetVariant = (variant: 'banner' | 'default' | 'forecast') => {
  useLayoutStore.setState((state) => ({
    isSettingsOpen: false,
    pages: [
      [
        {
          i: WIDGET_ID,
          x: 0,
          y: 0,
          w: variant === 'forecast' ? 4 : 2,
          h: variant === 'banner' ? 1 : 2,
          type: 'weather',
          data: { variant },
        },
      ],
    ],
    widgets: state.widgets,
  }));
};

const setCity = (city: typeof URUMQI | null) => {
  useLayoutStore.setState((state) => ({
    widgets: {
      ...state.widgets,
      weather: { locationMode: 'city', city },
    },
  }));
};

const settle = async () => {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(0);
  });
};

describe('WeatherWidget fallback layouts', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    localStorage.clear();
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('renders 2x1 banner unlocated state in a horizontal row with clamp floors and opens widgets settings', async () => {
    setWidgetVariant('banner');
    setCity(null);

    const view = render(<WeatherWidget id={WIDGET_ID} />);
    await settle();

    const card = view.getByTestId('weather-unlocated');
    const container = card.firstElementChild as HTMLElement;
    expect(container.className).toContain('flex-row');
    expect(container.className).not.toContain('flex-col');

    const title = screen.getByText('未设置城市');
    expect(title.style.fontSize).toContain('clamp(');

    const button = screen.getByRole('button', { name: '设置城市' });
    expect(button.style.fontSize).toContain('clamp(');
    expect(button.style.minHeight).toBe('22px');

    fireEvent.click(button);
    expect(localStorage.getItem(SETTINGS_TAB_KEY)).toBe('widgets');
    expect(useLayoutStore.getState().isSettingsOpen).toBe(true);
    view.unmount();
  });

  it('renders 2x1 banner loading state horizontally with proportional spinner and truncated city name', async () => {
    setWidgetVariant('banner');
    setCity(URUMQI);
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>(() => {})));

    const view = render(<WeatherWidget id={WIDGET_ID} />);
    await settle();

    const card = view.getByTestId('weather-loading');
    const container = card.firstElementChild as HTMLElement;
    expect(container.className).toContain('flex-row');

    const spinner = card.querySelector('svg');
    expect(spinner).toBeTruthy();
    expect(spinner?.style.width).toBe('1.15em');
    expect(spinner?.style.height).toBe('1.15em');

    const city = screen.getByText('乌鲁木齐市');
    expect(city.className).toContain('truncate');
    expect(city.style.fontSize).toContain('clamp(');

    const detail = screen.getByText('正在获取天气…');
    expect(detail.style.fontSize).toContain('clamp(');
    view.unmount();
  });

  it('renders 2x1 banner error state horizontally with retry pill button', async () => {
    setWidgetVariant('banner');
    setCity(URUMQI);
    const fetchMock = vi.fn<() => Promise<Response>>(async () => {
      throw new TypeError('Failed to fetch');
    });
    vi.stubGlobal('fetch', fetchMock);

    const view = render(<WeatherWidget id={WIDGET_ID} />);
    await settle();

    const card = view.getByTestId('weather-error');
    const container = card.firstElementChild as HTMLElement;
    expect(container.className).toContain('flex-row');

    const title = screen.getByText('天气获取失败');
    const reason = screen.getByText('网络不可用');
    const retryButton = screen.getByRole('button', { name: '重试' });

    expect(title.style.fontSize).toContain('clamp(');
    expect(reason.style.fontSize).toContain('clamp(');
    expect(retryButton.style.fontSize).toContain('clamp(');
    expect(retryButton.style.minHeight).toBe('22px');

    fetchMock.mockImplementation(() => new Promise<Response>(() => {}));
    fireEvent.click(retryButton);
    await settle();

    expect(view.getByTestId('weather-loading')).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    view.unmount();
  });

  it.each(['default', 'forecast'] as const)(
    'preserves centered vertical fallback stack in %s mode across all fallback states',
    async (variant) => {
      setWidgetVariant(variant);
      setCity(null);

      const unlocated = render(<WeatherWidget id={WIDGET_ID} />);
      await settle();
      expect((unlocated.getByTestId('weather-unlocated').firstElementChild as HTMLElement).className).toContain(
        'flex-col',
      );
      unlocated.unmount();

      setCity(URUMQI);
      vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>(() => {})));
      const loading = render(<WeatherWidget id={WIDGET_ID} />);
      await settle();
      const loadingCard = loading.getByTestId('weather-loading');
      expect((loadingCard.firstElementChild as HTMLElement).className).toContain('flex-col');
      const spinner = loadingCard.querySelector('svg');
      expect(spinner?.style.width).toBe('1.15em');
      expect(spinner?.style.height).toBe('1.15em');
      loading.unmount();

      vi.stubGlobal(
        'fetch',
        vi.fn(async () => new Response('oops', { status: 503 })),
      );
      const error = render(<WeatherWidget id={WIDGET_ID} />);
      await settle();
      expect((error.getByTestId('weather-error').firstElementChild as HTMLElement).className).toContain('flex-col');
      expect(screen.getByText('服务返回 503')).toBeTruthy();
      error.unmount();
    },
  );
});

describe('BannerWeather split-sibling truncation rows', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  const makeSnapshot = (fetchedAt: number): WeatherSnapshot => ({
    current: {
      temperature: -12,
      apparentTemperature: -16,
      code: 96, // 雷阵雨伴冰雹
      isDay: true,
    },
    days: [{ date: '2026-12-29', code: 96, max: -5, min: -18 }],
    locationName: '乌鲁木齐市',
    isAuto: false,
    fetchedAt,
  });

  it('keeps temperature range and stale timestamp in non-shrinking sibling spans', () => {
    const view = render(<BannerWeather snapshot={makeSnapshot(NOW - 12 * HOUR)} />);

    const conditionSpan = screen.getByText('雷阵雨伴冰雹');
    const rangeSpan = screen.getByText('-18~-5°');
    expect(conditionSpan.className).toContain('truncate');
    expect(conditionSpan.contains(rangeSpan)).toBe(false);
    expect(conditionSpan.parentElement).toBe(rangeSpan.parentElement);
    expect(rangeSpan.style.flexShrink).toBe('0');
    expect(rangeSpan.style.whiteSpace).toBe('nowrap');

    const citySpan = screen.getByText('乌鲁木齐市');
    const staleSpan = screen.getByText('· 12小时前');
    expect(citySpan.className).toContain('truncate');
    expect(citySpan.contains(staleSpan)).toBe(false);
    expect(citySpan.parentElement).toBe(staleSpan.parentElement);
    expect(staleSpan.style.flexShrink).toBe('0');
    expect(staleSpan.style.whiteSpace).toBe('nowrap');
    expect(staleSpan.textContent).toBe(' · 12小时前');

    view.unmount();
  });

  it('omits the stale sibling span for fresh snapshots', () => {
    const view = render(<BannerWeather snapshot={makeSnapshot(NOW - HOUR)} />);

    const citySpan = screen.getByText('乌鲁木齐市');
    expect(citySpan.parentElement?.children.length).toBe(1);
    expect(view.getByTestId('weather-banner').textContent).not.toContain('小时前');

    view.unmount();
  });
});
