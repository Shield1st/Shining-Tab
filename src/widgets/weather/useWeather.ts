import { useCallback, useEffect, useRef, useState } from 'react';
import { useLayoutStore } from '../../store/layoutStore';
import {
  WEATHER_MIN_RETRY_GAP_MS,
  WEATHER_RETRY_DELAYS_MS,
  WEATHER_TICK_MS,
  WeatherRequestError,
  createBrowserWeatherStorage,
  hasLegacyWeatherMigrated,
  isWeatherCacheFresh,
  legacyWeatherCacheKey,
  migrateLegacyWeatherCache,
  parseWeatherSnapshot,
  readWeatherCache,
  requestWeather,
  weatherCacheKey,
  type WeatherSnapshot,
} from './weatherCache';

/** DESIGN §10.4.1: one shared cache per coordinate; the page prefers it over the network. */
export { WEATHER_REFRESH_INTERVAL_MS } from './weatherCache';
export type { WeatherCurrent, WeatherDay, WeatherSnapshot } from './weatherCache';
export { fetchWeather, isWeatherCacheFresh, readWeatherCache, writeWeatherCache } from './weatherCache';

/**
 * `pending` = cache lookup in flight (renders nothing, so a cached snapshot never flashes the
 * spinner); `loading` = no cache and a request is running.
 */
export type WeatherStatus = 'pending' | 'loading' | 'ready' | 'unlocated' | 'error';

export interface WeatherState {
  status: WeatherStatus;
  snapshot: WeatherSnapshot | null;
  /** User-visible reason when `status === 'error'`. */
  error: string | null;
}

const PENDING: WeatherState = { status: 'pending', snapshot: null, error: null };
const UNLOCATED: WeatherState = { status: 'unlocated', snapshot: null, error: null };

/** State tagged with the cache key it belongs to, so a city switch reads as `pending` at once. */
interface KeyedWeatherState extends WeatherState {
  key: string;
}

const isVisible = () => typeof document === 'undefined' || document.visibilityState === 'visible';

const hasChromeStorageEvents = () =>
  typeof chrome !== 'undefined' && Boolean(chrome.storage?.onChanged);

const scheduleIdle = (task: () => void): (() => void) => {
  const win = window as Window & {
    requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
    cancelIdleCallback?: (id: number) => void;
  };
  if (typeof win.requestIdleCallback === 'function') {
    const id = win.requestIdleCallback(task, { timeout: 2000 });
    return () => win.cancelIdleCallback?.(id);
  }
  const id = window.setTimeout(task, 1500);
  return () => window.clearTimeout(id);
};

/**
 * DESIGN §10.4.1. Per city, the open page:
 * - shows the cache immediately and refreshes it in the background once it is ≥ 60 min old;
 * - after a failed refresh retries with backoff (15 s → 30 s → 1 → 2 → 5 → 15 min), immediately on `online`
 *   or when the page becomes visible (not within 60 s of the last attempt);
 * - adopts newer snapshots written by the service worker or another tab (`storage.onChanged`);
 * - re-renders every 60 s so `N小时前` and `今天/昨天` stay current.
 */
export function useWeather(): WeatherState & { retry: () => void } {
  const city = useLayoutStore((state) => state.widgets.weather.city);
  const [keyed, setKeyed] = useState<KeyedWeatherState>({ key: '', ...PENDING });
  const [, setTick] = useState(0);
  const retryRef = useRef<() => void>(() => {});

  useEffect(() => {
    if (!city) return;

    let disposed = false;
    const controller = new AbortController();
    const storage = createBrowserWeatherStorage();
    const cityKey = weatherCacheKey(city.latitude, city.longitude);
    const setState = (next: WeatherState) => setKeyed({ key: cityKey, ...next });

    let snapshot: WeatherSnapshot | null = null;
    let inFlight = false;
    let failures = 0;
    let lastAttemptAt = Number.NEGATIVE_INFINITY;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;

    const clearRetry = () => {
      if (retryTimer !== undefined) clearTimeout(retryTimer);
      retryTimer = undefined;
    };

    /** Shows `next` when it is newer than what is on screen; resets the backoff. */
    const adopt = (next: WeatherSnapshot) => {
      if (snapshot && next.fetchedAt <= snapshot.fetchedAt) return;
      snapshot = { ...next, locationName: city.name, isAuto: false };
      failures = 0;
      clearRetry();
      setState({ status: 'ready', snapshot, error: null });
    };

    const needsRefresh = () => !snapshot || !isWeatherCacheFresh(snapshot.fetchedAt, Date.now());

    const refresh = async () => {
      if (disposed || inFlight) return;
      inFlight = true;
      lastAttemptAt = Date.now();
      clearRetry();
      try {
        const result = await requestWeather(city, {
          storage,
          signal: controller.signal,
          reuseFreshCache: true,
          lock: 'wait',
        });
        if (disposed || !result) return;
        failures = 0;
        adopt(result);
      } catch (error) {
        if (disposed) return;
        const delay = WEATHER_RETRY_DELAYS_MS[Math.min(failures, WEATHER_RETRY_DELAYS_MS.length - 1)];
        failures += 1;
        retryTimer = setTimeout(() => {
          retryTimer = undefined;
          if (isVisible() && needsRefresh()) void refresh();
        }, delay);
        // With a cache the failure stays silent; without one the error state stays up during
        // automatic retries (no flip back to "loading").
        if (!snapshot) {
          const reason = error instanceof WeatherRequestError ? error.message : '网络不可用';
          setState({ status: 'error', snapshot: null, error: reason });
        }
      } finally {
        inFlight = false;
      }
    };

    /** `online` / visible: retry now unless an attempt started under 60 s ago. */
    const opportunisticRefresh = () => {
      if (!isVisible() || !needsRefresh() || inFlight) return;
      if (Date.now() - lastAttemptAt < WEATHER_MIN_RETRY_GAP_MS) return;
      void refresh();
    };

    const onTick = () => {
      if (!isVisible()) return;
      setTick((value) => value + 1);
      // A pending backoff timer owns the next attempt; otherwise refresh once the cache ages out.
      if (retryTimer === undefined && needsRefresh()) void refresh();
    };

    const onVisibilityChange = () => {
      if (!isVisible()) return;
      setTick((value) => value + 1);
      opportunisticRefresh();
    };

    const onChromeStorageChanged = (
      changes: Record<string, chrome.storage.StorageChange>,
      area: string,
    ) => {
      if (area !== 'local' || !(cityKey in changes)) return;
      const raw: unknown = changes[cityKey].newValue;
      const next = parseWeatherSnapshot(typeof raw === 'string' ? raw : null);
      if (next) adopt(next);
    };

    const onWindowStorage = (event: StorageEvent) => {
      if (event.key !== cityKey) return;
      const next = parseWeatherSnapshot(event.newValue);
      if (next) adopt(next);
    };

    retryRef.current = () => {
      if (!snapshot) setState({ status: 'loading', snapshot: null, error: null });
      void refresh();
    };

    const useChromeEvents = hasChromeStorageEvents();
    if (useChromeEvents) chrome.storage.onChanged.addListener(onChromeStorageChanged);
    else window.addEventListener('storage', onWindowStorage);
    window.addEventListener('online', opportunisticRefresh);
    document.addEventListener('visibilitychange', onVisibilityChange);
    const tickTimer = setInterval(onTick, WEATHER_TICK_MS);

    const start = async () => {
      let cached = await readWeatherCache(cityKey, storage);
      if (disposed) return;

      if (!cached && !(await hasLegacyWeatherMigrated(storage))) {
        if (disposed) return;
        cached = await readWeatherCache(legacyWeatherCacheKey(city.latitude, city.longitude), storage);
        if (disposed) return;
      }

      if (cached) adopt(cached);
      else if (!snapshot) setState({ status: 'loading', snapshot: null, error: null });

      // Fresh cache: nothing to do. Stale cache or none: refresh in the background.
      if (needsRefresh()) await refresh();
    };
    void start();

    const cancelMigration = scheduleIdle(() => {
      if (!disposed) void migrateLegacyWeatherCache(storage);
    });

    return () => {
      disposed = true;
      cancelMigration();
      controller.abort();
      clearRetry();
      clearInterval(tickTimer);
      if (useChromeEvents) chrome.storage.onChanged.removeListener(onChromeStorageChanged);
      else window.removeEventListener('storage', onWindowStorage);
      window.removeEventListener('online', opportunisticRefresh);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      retryRef.current = () => {};
    };
  }, [city]);

  const retry = useCallback(() => retryRef.current(), []);

  const currentKey = city ? weatherCacheKey(city.latitude, city.longitude) : null;
  const state: WeatherState =
    currentKey === null ? UNLOCATED : keyed.key === currentKey ? keyed : PENDING;
  return { status: state.status, snapshot: state.snapshot, error: state.error, retry };
}
