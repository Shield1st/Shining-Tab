// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { useLayoutStore } from '../../store/layoutStore';
import { CurrentWeather } from './CurrentWeather';
import { WeatherWidget } from './WeatherWidget';
import { CityLabel } from './weatherParts';
import { LAYOUT_STORAGE_KEY } from '../../utils/storage';
import {
  LEGACY_WEATHER_CACHE_KEY,
  LEGACY_WEATHER_MIGRATED_KEY,
  WEATHER_MIN_RETRY_GAP_MS,
  WEATHER_REQUEST_TIMEOUT_MS,
  isWeatherCacheFresh,
  legacyWeatherCacheKey,
  oldDataSuffix,
  prefetchWeatherForStoredCity,
  weatherCacheKey,
  type WeatherSnapshot,
} from './weatherCache';
import { useWeather } from './useWeather';

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const NOW = Date.UTC(2026, 10, 16, 12, 0, 0);

const HANGZHOU = {
  name: '杭州',
  latitude: 30.29365,
  longitude: 120.16142,
  admin: '浙江省',
  country: '中国',
};
const SHANGHAI = {
  name: '上海',
  latitude: 31.2304,
  longitude: 121.4737,
  admin: '上海市',
  country: '中国',
};
const CACHE_KEY = weatherCacheKey(HANGZHOU.latitude, HANGZHOU.longitude);
const LAYOUT_KEY = LAYOUT_STORAGE_KEY;

const snapshot = (fetchedAt: number, temperature = 18): WeatherSnapshot => ({
  current: { temperature, apparentTemperature: 17, code: 1, isDay: true },
  days: [
    { date: '2026-11-16', code: 1, max: 22, min: 12 },
    { date: '2026-11-17', code: 2, max: 21, min: 11 },
  ],
  locationName: '杭州',
  isAuto: false,
  fetchedAt,
});

const payload = (temperature = 21) => ({
  current: {
    temperature_2m: temperature,
    apparent_temperature: 20,
    weather_code: 2,
    is_day: 1,
    relative_humidity_2m: 55,
    wind_speed_10m: 9,
  },
  daily: {
    time: ['2026-11-16', '2026-11-17'],
    weather_code: [2, 3],
    temperature_2m_max: [23, 22],
    temperature_2m_min: [13, 12],
  },
});

const jsonResponse = (body: unknown) =>
  new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  });

const useCityWeather = () =>
  useLayoutStore.setState((state) => ({
    widgets: {
      ...state.widgets,
      weather: { locationMode: 'city', city: HANGZHOU },
    },
  }));

/** Let promise chains after a render settle; fake timers mean waitFor cannot be used. */
const settle = async () => {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(0);
  });
};

const advance = async (ms: number) => {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
};

function installChromeStorage(initial: Record<string, unknown> = {}) {
  const data = new Map(Object.entries(initial));
  const chromeMock = {
    storage: {
      local: {
        async get(keys?: string | string[] | null) {
          if (keys === null || keys === undefined) return Object.fromEntries(data);
          const list = Array.isArray(keys) ? keys : [keys];
          return Object.fromEntries(list.filter((key) => data.has(key)).map((key) => [key, data.get(key)]));
        },
        async set(items: Record<string, unknown>) {
          for (const [key, value] of Object.entries(items)) data.set(key, value);
        },
        async remove(keys: string | string[]) {
          for (const key of Array.isArray(keys) ? keys : [keys]) data.delete(key);
        },
      },
    },
  };
  vi.stubGlobal('chrome', chromeMock);
  return data;
}

describe('useWeather cache', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    localStorage.clear();
    useCityWeather();
  });

  afterEach(() => {
    localStorage.clear();
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      value: 'visible',
    });
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('WE-02 fresh = younger than 60 minutes, never in the future', () => {
    expect(isWeatherCacheFresh(NOW - 59 * MINUTE, NOW)).toBe(true);
    expect(isWeatherCacheFresh(NOW - 60 * MINUTE, NOW)).toBe(false);
    expect(isWeatherCacheFresh(NOW + MINUTE, NOW)).toBe(false);
  });

  it('WE-05 a 2-hour-old cache renders at once and survives a hanging request', async () => {
    localStorage.setItem(CACHE_KEY, JSON.stringify(snapshot(NOW - 2 * HOUR)));
    const fetchMock = vi.fn(() => new Promise<Response>(() => {}));
    vi.stubGlobal('fetch', fetchMock);

    const view = render(<WeatherWidget />);
    await settle();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(view.getByTestId('weather-current').textContent).toContain('18°');
    expect(screen.queryByText('正在获取天气…')).toBeNull();

    await advance(WEATHER_REQUEST_TIMEOUT_MS);

    expect(view.getByTestId('weather-current').textContent).toContain('18°');
    expect(screen.queryByText('天气获取失败')).toBeNull();
    view.unmount();
  });

  it('WE-06 no cache: loading, then the timeout error, retry returns to loading', async () => {
    const fetchMock = vi.fn(() => new Promise<Response>(() => {}));
    vi.stubGlobal('fetch', fetchMock);

    const view = render(<WeatherWidget />);
    await settle();

    expect(view.getByTestId('weather-loading').textContent).toContain('杭州');
    expect(screen.getByText('正在获取天气…')).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledTimes(1);

    await advance(WEATHER_REQUEST_TIMEOUT_MS);

    expect(screen.getByText('天气获取失败')).toBeTruthy();
    expect(screen.getByText('网络超时')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: '重试' }));
    await settle();

    expect(view.getByTestId('weather-loading').textContent).toContain('正在获取天气…');
    expect(fetchMock).toHaveBeenCalledTimes(2);
    view.unmount();
  });

  it('WE-06 error reasons: rejected request and non-2xx status', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => {
      throw new TypeError('Failed to fetch');
    }));

    const offline = render(<WeatherWidget />);
    await settle();
    expect(screen.getByText('网络不可用')).toBeTruthy();
    offline.unmount();

    vi.stubGlobal('fetch', vi.fn(async () => new Response('oops', { status: 503 })));

    const service = render(<WeatherWidget />);
    await settle();
    expect(screen.getByText('服务返回 503')).toBeTruthy();
    service.unmount();
  });

  it('WE-07 59 minutes stays cached; 61 minutes refetches once without a loading state', async () => {
    const fetchMock = vi.fn(async () => jsonResponse(payload()));
    vi.stubGlobal('fetch', fetchMock);

    localStorage.setItem(CACHE_KEY, JSON.stringify(snapshot(NOW - 59 * MINUTE)));
    const fresh = render(<WeatherWidget />);
    await settle();

    expect(fetchMock).not.toHaveBeenCalled();
    expect(fresh.getByTestId('weather-current').textContent).toContain('18°');
    fresh.unmount();

    localStorage.setItem(CACHE_KEY, JSON.stringify(snapshot(NOW - 61 * MINUTE)));
    const pending = Promise.withResolvers<Response>();
    fetchMock.mockImplementation(() => pending.promise);

    const stale = render(<WeatherWidget />);
    await settle();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(stale.getByTestId('weather-current').textContent).toContain('18°');
    expect(screen.queryByText('正在获取天气…')).toBeNull();

    pending.resolve(jsonResponse(payload(21)));
    await settle();

    expect(stale.getByTestId('weather-current').textContent).toContain('21°');
    expect(screen.queryByText('正在获取天气…')).toBeNull();
    stale.unmount();
  });

  it('WE-09 stale hints: >6h shows hours, >48h shows days, 1h shows nothing', () => {
    expect(oldDataSuffix(NOW - 7 * HOUR, NOW)).toBe(' · 7小时前');
    expect(oldDataSuffix(NOW - 3 * DAY, NOW)).toBe(' · 3天前');
    expect(oldDataSuffix(NOW - HOUR, NOW)).toBe('');

    const sevenHours = render(
      <CityLabel snapshot={{ ...snapshot(NOW - 7 * HOUR), locationName: '杭州' }} />,
    );
    expect(sevenHours.container.textContent).toBe('杭州 · 7小时前');
    sevenHours.unmount();

    const threeDays = render(<CurrentWeather snapshot={snapshot(NOW - 3 * DAY)} />);
    expect(threeDays.getByTestId('weather-current').textContent).toContain('杭州 · 3天前');
    threeDays.unmount();

    const oneHour = render(<CurrentWeather snapshot={snapshot(NOW - HOUR)} />);
    expect(oneHour.container.textContent).toContain('杭州');
    expect(oneHour.container.textContent).not.toContain('小时前');
    oneHour.unmount();
  });

  it('WE-10 startup prefetch writes the cache; the page then loads it without a request', async () => {
    installChromeStorage({
      [LAYOUT_KEY]: JSON.stringify({
        state: { widgets: { weather: { locationMode: 'city', city: HANGZHOU } } },
        version: 5,
      }),
    });
    const fetchMock = vi.fn(async () => jsonResponse(payload(19)));
    vi.stubGlobal('fetch', fetchMock);

    const prefetched = await prefetchWeatherForStoredCity();
    expect(prefetched?.current.temperature).toBe(19);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const stored = JSON.parse((await chrome.storage.local.get(CACHE_KEY))[CACHE_KEY] as string) as WeatherSnapshot;
    expect(stored.current.temperature).toBe(19);

    const { result, unmount } = renderHook(() => useWeather());
    await settle();

    expect(result.current.status).toBe('ready');
    expect(result.current.snapshot?.current.temperature).toBe(19);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    unmount();
  });

  it('returns unlocated without fetching when city is null', async () => {
    useLayoutStore.setState((state) => ({
      widgets: {
        ...state.widgets,
        weather: { locationMode: 'city', city: null },
      },
    }));
    const fetchMock = vi.fn(async () => jsonResponse(payload()));
    vi.stubGlobal('fetch', fetchMock);

    const { result, unmount } = renderHook(() => useWeather());
    await settle();

    expect(result.current.status).toBe('unlocated');
    expect(result.current.snapshot).toBeNull();
    expect(result.current.error).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
    unmount();
  });

  it('switches to pending immediately, aborts the previous city fetch, and suppresses stale responses on mid-flight city switch', async () => {
    const hangzhouPending = Promise.withResolvers<Response>();
    const shanghaiPending = Promise.withResolvers<Response>();
    const signals: AbortSignal[] = [];

    const fetchMock = vi.fn((input: string | URL | Request, init?: RequestInit) => {
      if (init?.signal) signals.push(init.signal);
      const url = String(input);
      if (url.includes(`latitude=${HANGZHOU.latitude}`)) return hangzhouPending.promise;
      return shanghaiPending.promise;
    });
    vi.stubGlobal('fetch', fetchMock);

    const { result, unmount } = renderHook(() => useWeather());
    await settle();

    expect(result.current.status).toBe('loading');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(signals[0]?.aborted).toBe(false);

    // Switch city while Hangzhou request is still in flight
    act(() => {
      useLayoutStore.setState((state) => ({
        widgets: {
          ...state.widgets,
          weather: { locationMode: 'city', city: SHANGHAI },
        },
      }));
    });

    // Immediately reads as pending for the new city and aborts the previous fetch
    expect(result.current.status).toBe('pending');
    expect(result.current.snapshot).toBeNull();
    expect(signals[0]?.aborted).toBe(true);

    // Let Shanghai cache lookup settle and start fetching
    await settle();
    expect(result.current.status).toBe('loading');
    expect(fetchMock).toHaveBeenCalledTimes(2);

    // Even if Hangzhou's fetch ignores abort and resolves late, it must not overwrite Shanghai
    hangzhouPending.resolve(jsonResponse(payload(11)));
    await settle();
    expect(result.current.status).toBe('loading');
    expect(result.current.snapshot).toBeNull();

    // Resolving Shanghai populates ready state with Shanghai's snapshot
    shanghaiPending.resolve(jsonResponse(payload(26)));
    await settle();
    expect(result.current.status).toBe('ready');
    expect(result.current.snapshot?.locationName).toBe('上海');
    expect(result.current.snapshot?.current.temperature).toBe(26);
    unmount();
  });

  it('adopts newer snapshots from chrome.storage.onChanged and window storage events', async () => {
    // 1. chrome.storage.onChanged path
    type ChangeListener = (changes: Record<string, chrome.storage.StorageChange>, area: string) => void;
    const listeners = new Set<ChangeListener>();
    const data = new Map<string, unknown>([[CACHE_KEY, JSON.stringify(snapshot(NOW - 10 * MINUTE, 18))]]);
    vi.stubGlobal('chrome', {
      storage: {
        local: {
          async get(keys?: string | string[] | null) {
            if (keys === null || keys === undefined) return Object.fromEntries(data);
            const list = Array.isArray(keys) ? keys : [keys];
            return Object.fromEntries(list.filter((key) => data.has(key)).map((key) => [key, data.get(key)]));
          },
          async set(items: Record<string, unknown>) {
            for (const [key, value] of Object.entries(items)) data.set(key, value);
          },
          async remove(keys: string | string[]) {
            for (const key of Array.isArray(keys) ? keys : [keys]) data.delete(key);
          },
        },
        onChanged: {
          addListener: (listener: ChangeListener) => listeners.add(listener),
          removeListener: (listener: ChangeListener) => listeners.delete(listener),
        },
      },
    });
    const fetchMock = vi.fn(async () => jsonResponse(payload()));
    vi.stubGlobal('fetch', fetchMock);

    const chromeHook = renderHook(() => useWeather());
    await settle();
    expect(chromeHook.result.current.snapshot?.current.temperature).toBe(18);
    expect(listeners.size).toBe(1);

    await act(async () => {
      for (const listener of listeners) {
        listener({ [CACHE_KEY]: { newValue: JSON.stringify(snapshot(NOW - MINUTE, 24)) } }, 'local');
      }
    });
    expect(chromeHook.result.current.snapshot?.current.temperature).toBe(24);
    expect(fetchMock).not.toHaveBeenCalled();

    chromeHook.unmount();
    expect(listeners.size).toBe(0);

    // 2. window storage fallback path
    vi.unstubAllGlobals();
    vi.stubGlobal('fetch', fetchMock);
    localStorage.setItem(CACHE_KEY, JSON.stringify(snapshot(NOW - 10 * MINUTE, 18)));

    const windowHook = renderHook(() => useWeather());
    await settle();
    expect(windowHook.result.current.snapshot?.current.temperature).toBe(18);

    await act(async () => {
      window.dispatchEvent(
        new StorageEvent('storage', {
          key: CACHE_KEY,
          newValue: JSON.stringify(snapshot(NOW - MINUTE, 28)),
        }),
      );
    });
    expect(windowHook.result.current.snapshot?.current.temperature).toBe(28);
    expect(fetchMock).not.toHaveBeenCalled();
    windowHook.unmount();
  });

  it('throttles online and visibilitychange retries by WEATHER_MIN_RETRY_GAP_MS', async () => {
    const fetchMock = vi.fn(async () => {
      throw new TypeError('offline');
    });
    vi.stubGlobal('fetch', fetchMock);

    const { unmount } = renderHook(() => useWeather());
    await settle();
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Hide the tab so the 15 s backoff timer does not fire automatically.
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' });
    await advance(WEATHER_MIN_RETRY_GAP_MS - 1000);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Becoming visible at 59 s (< 60 s gap) is throttled.
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' });
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
      window.dispatchEvent(new Event('online'));
    });
    await settle();
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Advance past 60 s gap while staying hidden until visibilitychange triggers opportunisticRefresh.
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' });
    await advance(1000);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' });
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await settle();
    expect(fetchMock).toHaveBeenCalledTimes(2);

    // Immediately firing online again (< 60 s after attempt #2) is throttled.
    await act(async () => {
      window.dispatchEvent(new Event('online'));
    });
    await settle();
    expect(fetchMock).toHaveBeenCalledTimes(2);

    unmount();
  });

  it('cold mount with migration marker set reads only the active city key before rendering and never scans storage', async () => {
    const data = new Map<string, unknown>([
      [CACHE_KEY, JSON.stringify(snapshot(NOW - 10 * MINUTE, 18))],
      [LEGACY_WEATHER_MIGRATED_KEY, '1'],
      ['shining-layout-storage', '{"large":"payload"}'],
    ]);
    const getSpy = vi.fn(async (keys?: string | string[] | null) => {
      if (keys === null || keys === undefined) return Object.fromEntries(data);
      const list = Array.isArray(keys) ? keys : [keys];
      return Object.fromEntries(list.filter((key) => data.has(key)).map((key) => [key, data.get(key)]));
    });
    const getKeysSpy = vi.fn(async () => [...data.keys()]);
    vi.stubGlobal('chrome', {
      storage: {
        local: {
          get: getSpy,
          getKeys: getKeysSpy,
          set: vi.fn(async (items: Record<string, unknown>) => {
            for (const [k, v] of Object.entries(items)) data.set(k, v);
          }),
          remove: vi.fn(async (keys: string | string[]) => {
            for (const k of Array.isArray(keys) ? keys : [keys]) data.delete(k);
          }),
        },
      },
    });
    const fetchMock = vi.fn(async () => jsonResponse(payload()));
    vi.stubGlobal('fetch', fetchMock);

    const { result, unmount } = renderHook(() => useWeather());
    await settle();

    expect(result.current.status).toBe('ready');
    expect(result.current.snapshot?.current.temperature).toBe(18);
    expect(getSpy.mock.calls).toEqual([[CACHE_KEY]]);
    expect(getKeysSpy).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();

    // Even after the deferred idle migration runs, storage.keys() / get(null) is never called.
    await advance(2000);
    expect(getKeysSpy).not.toHaveBeenCalled();
    expect(getSpy).not.toHaveBeenCalledWith(null);
    unmount();
  });

  it('first-time upgrade displays shining_weather_v2 snapshot immediately and migrates all legacy keys on idle', async () => {
    const legacyHangzhouKey = legacyWeatherCacheKey(HANGZHOU.latitude, HANGZHOU.longitude);
    const legacyShanghaiKey = legacyWeatherCacheKey(SHANGHAI.latitude, SHANGHAI.longitude);
    const shanghaiCacheKey = weatherCacheKey(SHANGHAI.latitude, SHANGHAI.longitude);
    const hangzhouLegacy = JSON.stringify(snapshot(NOW - 10 * MINUTE, 19));
    const shanghaiLegacy = JSON.stringify(snapshot(NOW - 20 * MINUTE, 23));

    const data = new Map<string, unknown>([
      [legacyHangzhouKey, hangzhouLegacy],
      [legacyShanghaiKey, shanghaiLegacy],
      [LEGACY_WEATHER_CACHE_KEY, '{"pre_v03":true}'],
    ]);
    const getSpy = vi.fn(async (keys?: string | string[] | null) => {
      if (keys === null || keys === undefined) return Object.fromEntries(data);
      const list = Array.isArray(keys) ? keys : [keys];
      return Object.fromEntries(list.filter((key) => data.has(key)).map((key) => [key, data.get(key)]));
    });
    const getKeysSpy = vi.fn(async () => [...data.keys()]);
    vi.stubGlobal('chrome', {
      storage: {
        local: {
          get: getSpy,
          getKeys: getKeysSpy,
          set: vi.fn(async (items: Record<string, unknown>) => {
            for (const [k, v] of Object.entries(items)) data.set(k, v);
          }),
          remove: vi.fn(async (keys: string | string[]) => {
            for (const k of Array.isArray(keys) ? keys : [keys]) data.delete(k);
          }),
        },
      },
    });

    let idleCallback: (() => void) | null = null;
    const requestIdleCallback = vi.fn((cb: () => void) => {
      idleCallback = cb;
      return 1;
    });
    const cancelIdleCallback = vi.fn();
    vi.stubGlobal('requestIdleCallback', requestIdleCallback);
    vi.stubGlobal('cancelIdleCallback', cancelIdleCallback);

    const fetchMock = vi.fn(async () => jsonResponse(payload()));
    vi.stubGlobal('fetch', fetchMock);

    const { result, unmount } = renderHook(() => useWeather());
    await settle();

    // Renders legacy snapshot immediately without scanning all storage keys.
    expect(result.current.status).toBe('ready');
    expect(result.current.snapshot?.current.temperature).toBe(19);
    expect(getKeysSpy).not.toHaveBeenCalled();
    expect(getSpy).not.toHaveBeenCalledWith(null);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(requestIdleCallback).toHaveBeenCalledTimes(1);

    // Trigger deferred background migration.
    await act(async () => {
      idleCallback?.();
      await vi.advanceTimersByTimeAsync(0);
    });

    expect(getKeysSpy).toHaveBeenCalledTimes(1);
    expect(data.get(CACHE_KEY)).toBe(hangzhouLegacy);
    expect(data.get(shanghaiCacheKey)).toBe(shanghaiLegacy);
    expect(data.has(legacyHangzhouKey)).toBe(false);
    expect(data.has(legacyShanghaiKey)).toBe(false);
    expect(data.has(LEGACY_WEATHER_CACHE_KEY)).toBe(false);
    expect(data.get(LEGACY_WEATHER_MIGRATED_KEY)).toBe('1');
    unmount();
  });
});
