import { afterEach, describe, expect, it, vi } from 'vitest';
import { LAYOUT_STORAGE_KEY } from '../../utils/storage';
import {
  LEGACY_WEATHER_CACHE_KEY,
  LEGACY_WEATHER_MIGRATED_KEY,
  WeatherRequestError,
  createBrowserWeatherStorage,
  createMemoryWeatherStorage,
  migrateLegacyWeatherCache,
  parseForecast,
  parseWeatherSnapshot,
  prefetchWeatherForStoredCity,
  readWeatherCache,
  requestWeather,
  weatherCacheKey,
  type WeatherSnapshot,
} from './weatherCache';

const HANGZHOU = { name: '杭州', latitude: 30.29365, longitude: 120.16142 };
const snapshot = (fetchedAt: number, temperature: number): WeatherSnapshot => ({
  current: { temperature, apparentTemperature: temperature - 1, code: 1, isDay: true },
  days: [{ date: '2026-11-16', code: 1, max: 22, min: 12 }],
  locationName: HANGZHOU.name,
  isAuto: false,
  fetchedAt,
});

const forecastPayload = (temperature = 21) => ({
  current: {
    temperature_2m: temperature,
    apparent_temperature: temperature - 1,
    weather_code: 2,
    is_day: 1,
    relative_humidity_2m: 60,
    wind_speed_10m: 12,
  },
  daily: {
    time: ['2026-11-16', '2026-11-17', '2026-11-18', '2026-11-19', '2026-11-20', '2026-11-21'],
    weather_code: [1, 2, 3, 45, 61, 80],
    temperature_2m_max: [22, 21, 20, 19, 18, 17],
    temperature_2m_min: [12, 11, 10, 9, 8, 7],
  },
});

const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });

/** Deterministic in-memory Web Locks double supporting exclusive wait and ifAvailable skip modes. */
function installMemoryLocks() {
  const held = new Map<string, boolean>();
  const queues = new Map<string, Array<() => void>>();

  const release = (name: string) => {
    const next = queues.get(name)?.shift();
    if (next) {
      next();
    } else {
      held.set(name, false);
    }
  };

  const locks = {
    request: async <T,>(
      name: string,
      optionsOrCallback:
        | { ifAvailable?: boolean }
        | ((lock: { name: string } | null) => Promise<T> | T),
      maybeCallback?: (lock: { name: string } | null) => Promise<T> | T,
    ): Promise<T> => {
      const hasOptions = typeof optionsOrCallback === 'object' && optionsOrCallback !== null;
      const options = hasOptions ? optionsOrCallback : {};
      const callback = hasOptions ? maybeCallback! : optionsOrCallback;

      if (held.get(name)) {
        if (options.ifAvailable) {
          return await callback(null);
        }
        await new Promise<void>((resolve) => {
          const queue = queues.get(name) ?? [];
          queue.push(resolve);
          queues.set(name, queue);
        });
      } else {
        held.set(name, true);
      }

      try {
        return await callback({ name });
      } finally {
        release(name);
      }
    },
  };

  vi.stubGlobal('navigator', { ...globalThis.navigator, locks });
  return locks;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('weatherCache migration', () => {
  it('WE-11 copies shining_weather_v2:* to weather_cache:* and deletes the old keys', async () => {
    const oldValue = JSON.stringify(snapshot(1000, 18));
    const storage = createMemoryWeatherStorage({
      'shining_weather_v2:30.29,120.16': oldValue,
      shining_weather: '{"ignored":true}',
    });

    await migrateLegacyWeatherCache(storage);

    expect(await storage.get(weatherCacheKey(HANGZHOU.latitude, HANGZHOU.longitude))).toBe(oldValue);
    expect(await storage.get('shining_weather_v2:30.29,120.16')).toBeNull();
    expect(await storage.get('shining_weather')).toBeNull();
    expect((await readWeatherCache(weatherCacheKey(HANGZHOU.latitude, HANGZHOU.longitude), storage))?.current.temperature).toBe(18);
  });

  it('WE-12 never overwrites an existing weather_cache entry', async () => {
    const key = weatherCacheKey(HANGZHOU.latitude, HANGZHOU.longitude);
    const newer = JSON.stringify(snapshot(2000, 21));
    const storage = createMemoryWeatherStorage({
      [key]: newer,
      'shining_weather_v2:30.29,120.16': JSON.stringify(snapshot(1000, 18)),
    });

    await migrateLegacyWeatherCache(storage);

    expect(await storage.get(key)).toBe(newer);
    expect(await storage.get('shining_weather_v2:30.29,120.16')).toBeNull();
  });

  it('persists completion marker on success and skips storage.keys() on subsequent calls', async () => {
    const storage = createMemoryWeatherStorage({
      'shining_weather_v2:30.29,120.16': JSON.stringify(snapshot(1000, 18)),
    });
    const keysSpy = vi.spyOn(storage, 'keys');

    await migrateLegacyWeatherCache(storage);

    expect(keysSpy).toHaveBeenCalledTimes(1);
    expect(await storage.get(LEGACY_WEATHER_MIGRATED_KEY)).toBe('1');

    await migrateLegacyWeatherCache(storage);
    expect(keysSpy).toHaveBeenCalledTimes(1);
  });

  it('persists completion marker even when no legacy keys exist', async () => {
    const storage = createMemoryWeatherStorage();
    const keysSpy = vi.spyOn(storage, 'keys');

    await migrateLegacyWeatherCache(storage);
    expect(keysSpy).toHaveBeenCalledTimes(1);
    expect(await storage.get(LEGACY_WEATHER_MIGRATED_KEY)).toBe('1');

    await migrateLegacyWeatherCache(storage);
    expect(keysSpy).toHaveBeenCalledTimes(1);
  });

  it('keeps completion marker unset when migrating or deleting a legacy key fails, then retries', async () => {
    const base = createMemoryWeatherStorage({
      'shining_weather_v2:30.29,120.16': JSON.stringify(snapshot(1000, 18)),
      [LEGACY_WEATHER_CACHE_KEY]: '{"old":true}',
    });
    let failSet = true;
    let failRemoveLegacy = false;
    const flakyStorage = {
      get: (key: string) => base.get(key),
      set: async (key: string, value: string) => {
        if (failSet && key === weatherCacheKey(HANGZHOU.latitude, HANGZHOU.longitude)) {
          throw new Error('quota');
        }
        return base.set(key, value);
      },
      remove: async (key: string) => {
        if (failRemoveLegacy && key === LEGACY_WEATHER_CACHE_KEY) {
          throw new Error('remove-failed');
        }
        return base.remove(key);
      },
      keys: () => base.keys(),
    };

    // 1. Failure migrating a shining_weather_v2:* key leaves marker unset.
    await migrateLegacyWeatherCache(flakyStorage);
    expect(await base.get(LEGACY_WEATHER_MIGRATED_KEY)).toBeNull();
    expect(await base.get('shining_weather_v2:30.29,120.16')).not.toBeNull();

    // 2. Failure deleting shining_weather also leaves marker unset.
    failSet = false;
    failRemoveLegacy = true;
    await base.set(LEGACY_WEATHER_CACHE_KEY, '{"old":true}');
    await migrateLegacyWeatherCache(flakyStorage);
    expect(await base.get(LEGACY_WEATHER_MIGRATED_KEY)).toBeNull();
    expect(await base.get(weatherCacheKey(HANGZHOU.latitude, HANGZHOU.longitude))).not.toBeNull();

    // 3. Subsequent retry succeeds and writes the marker.
    failRemoveLegacy = false;
    await migrateLegacyWeatherCache(flakyStorage);
    expect(await base.get(LEGACY_WEATHER_CACHE_KEY)).toBeNull();
    expect(await base.get(LEGACY_WEATHER_MIGRATED_KEY)).toBe('1');
  });

  it('createBrowserWeatherStorage().keys() prefers chrome.storage.local.getKeys() and falls back to get(null)', async () => {
    const getKeys = vi.fn(async () => ['weather_cache:30.29,120.16', 'shining-layout-storage']);
    const get = vi.fn(async () => ({ shouldNotBeCalled: '1' }));
    vi.stubGlobal('chrome', {
      storage: {
        local: { getKeys, get, set: vi.fn(), remove: vi.fn() },
      },
    });

    const storage = createBrowserWeatherStorage();
    expect(await storage.keys()).toEqual(['weather_cache:30.29,120.16', 'shining-layout-storage']);
    expect(getKeys).toHaveBeenCalledTimes(1);
    expect(get).not.toHaveBeenCalled();

    const fallbackGet = vi.fn(async () => ({ a: '1', b: '2' }));
    vi.stubGlobal('chrome', {
      storage: {
        local: { get: fallbackGet, set: vi.fn(), remove: vi.fn() },
      },
    });

    expect(await storage.keys()).toEqual(['a', 'b']);
    expect(fallbackGet).toHaveBeenCalledWith(null);
  });
});

describe('parseWeatherSnapshot', () => {
  it('rejects null, empty, malformed JSON, and non-object payloads', () => {
    expect(parseWeatherSnapshot(null)).toBeNull();
    expect(parseWeatherSnapshot('')).toBeNull();
    expect(parseWeatherSnapshot('{not-json')).toBeNull();
    expect(parseWeatherSnapshot('null')).toBeNull();
    expect(parseWeatherSnapshot('42')).toBeNull();
    expect(parseWeatherSnapshot('"hello"')).toBeNull();
  });

  it('rejects snapshots with missing or corrupt top-level, current, or day fields', () => {
    const valid = snapshot(1000, 20);

    expect(parseWeatherSnapshot(JSON.stringify({ ...valid, fetchedAt: '1000' }))).toBeNull();
    expect(parseWeatherSnapshot(JSON.stringify({ ...valid, locationName: 123 }))).toBeNull();
    expect(parseWeatherSnapshot(JSON.stringify({ ...valid, isAuto: 'no' }))).toBeNull();
    expect(parseWeatherSnapshot(JSON.stringify({ ...valid, days: 'bad' }))).toBeNull();
    expect(
      parseWeatherSnapshot(JSON.stringify({ ...valid, days: [{ date: '2026-11-16', code: '1', max: 20, min: 10 }] })),
    ).toBeNull();
    expect(parseWeatherSnapshot(JSON.stringify({ ...valid, days: [null] }))).toBeNull();
    expect(parseWeatherSnapshot(JSON.stringify({ ...valid, current: null }))).toBeNull();
    expect(
      parseWeatherSnapshot(JSON.stringify({ ...valid, current: { ...valid.current, temperature: 'hot' } })),
    ).toBeNull();
    expect(
      parseWeatherSnapshot(JSON.stringify({ ...valid, current: { ...valid.current, isDay: 1 } })),
    ).toBeNull();
  });

  it('preserves finite optional humidity/windSpeed and drops non-finite optional values', () => {
    const withOptionals = {
      ...snapshot(1000, 20),
      current: { ...snapshot(1000, 20).current, humidity: 55, windSpeed: 12.5 },
    };
    const parsed = parseWeatherSnapshot(JSON.stringify(withOptionals));
    expect(parsed?.current.humidity).toBe(55);
    expect(parsed?.current.windSpeed).toBe(12.5);

    const withBadOptionals = {
      ...snapshot(1000, 20),
      current: { ...snapshot(1000, 20).current, humidity: '55', windSpeed: null },
    };
    const parsedFallback = parseWeatherSnapshot(JSON.stringify(withBadOptionals));
    expect(parsedFallback).not.toBeNull();
    expect(parsedFallback?.current.humidity).toBeUndefined();
    expect(parsedFallback?.current.windSpeed).toBeUndefined();
  });
});

describe('parseForecast', () => {
  it('slices daily forecast to 5 days, converts is_day to boolean, and preserves optional metrics', () => {
    const parsed = parseForecast({
      ...forecastPayload(19),
      current: { ...forecastPayload(19).current, is_day: 0 },
    });

    expect(parsed.current).toEqual({
      temperature: 19,
      apparentTemperature: 18,
      code: 2,
      isDay: false,
      humidity: 60,
      windSpeed: 12,
    });
    expect(parsed.days).toHaveLength(5);
    expect(parsed.days[4]).toEqual({ date: '2026-11-20', code: 61, max: 18, min: 8 });
  });

  it('throws WeatherRequestError(network) on missing or invalid current/daily shapes', () => {
    const base = forecastPayload();

    const invalidPayloads: Parameters<typeof parseForecast>[0][] = [
      {},
      { ...base, current: { ...base.current, temperature_2m: Number.NaN } },
      { ...base, current: { ...base.current, is_day: undefined } },
      { ...base, daily: undefined },
      { ...base, daily: { ...base.daily, time: undefined } },
      { ...base, daily: { ...base.daily, temperature_2m_max: [22] } },
      { ...base, daily: { ...base.daily, weather_code: [1, Number.NaN, 3, 4, 5] } },
    ];

    for (const bad of invalidPayloads) {
      let caught: unknown;
      try {
        parseForecast(bad);
      } catch (error) {
        caught = error;
      }
      expect(caught).toBeInstanceOf(WeatherRequestError);
      expect((caught as WeatherRequestError).reason).toBe('network');
    }
  });
});

describe('withWeatherLock via requestWeather', () => {
  it('skip mode returns null without fetching while another request holds the lock', async () => {
    installMemoryLocks();
    const storage = createMemoryWeatherStorage();
    const firstFetch = Promise.withResolvers<Response>();
    const fetchMock = vi.fn(() => firstFetch.promise);
    vi.stubGlobal('fetch', fetchMock);

    const first = requestWeather(HANGZHOU, { storage, lock: 'wait' });
    const skipped = await requestWeather(HANGZHOU, { storage, lock: 'skip' });

    expect(skipped).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);

    firstFetch.resolve(jsonResponse(forecastPayload(22)));
    const result = await first;
    expect(result?.current.temperature).toBe(22);
  });

  it('wait mode queues behind an in-flight request and reuses fresh cache when reuseFreshCache is true', async () => {
    installMemoryLocks();
    const storage = createMemoryWeatherStorage();
    const firstFetch = Promise.withResolvers<Response>();
    const fetchMock = vi.fn(() => firstFetch.promise);
    vi.stubGlobal('fetch', fetchMock);

    const first = requestWeather(HANGZHOU, { storage, lock: 'wait' });
    const waiting = requestWeather(HANGZHOU, { storage, lock: 'wait', reuseFreshCache: true });

    expect(fetchMock).toHaveBeenCalledTimes(1);

    firstFetch.resolve(jsonResponse(forecastPayload(23)));
    const [firstResult, secondResult] = await Promise.all([first, waiting]);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(firstResult?.current.temperature).toBe(23);
    expect(secondResult?.current.temperature).toBe(23);
  });

  it('wait mode runs sequentially without reusing cache when reuseFreshCache is false', async () => {
    installMemoryLocks();
    const storage = createMemoryWeatherStorage();
    const firstFetch = Promise.withResolvers<Response>();
    const secondFetch = Promise.withResolvers<Response>();
    const fetchMock = vi
      .fn<() => Promise<Response>>()
      .mockImplementationOnce(() => firstFetch.promise)
      .mockImplementationOnce(() => secondFetch.promise);
    vi.stubGlobal('fetch', fetchMock);

    const first = requestWeather(HANGZHOU, { storage, lock: 'wait' });
    const second = requestWeather(HANGZHOU, { storage, lock: 'wait', reuseFreshCache: false });

    expect(fetchMock).toHaveBeenCalledTimes(1);

    firstFetch.resolve(jsonResponse(forecastPayload(20)));
    const firstResult = await first;
    expect(firstResult?.current.temperature).toBe(20);
    expect(fetchMock).toHaveBeenCalledTimes(2);

    secondFetch.resolve(jsonResponse(forecastPayload(24)));
    const secondResult = await second;
    expect(secondResult?.current.temperature).toBe(24);
  });

  it('returns null without fetching if the signal is already aborted when lock is acquired', async () => {
    installMemoryLocks();
    const storage = createMemoryWeatherStorage();
    const fetchMock = vi.fn(async () => jsonResponse(forecastPayload(20)));
    vi.stubGlobal('fetch', fetchMock);

    const controller = new AbortController();
    controller.abort();

    const result = await requestWeather(HANGZHOU, { storage, signal: controller.signal });
    expect(result).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('prefetchWeatherForStoredCity failure paths', () => {
  it('returns null without fetching for missing, corrupt, or incomplete layout storage', async () => {
    const fetchMock = vi.fn(async () => jsonResponse(forecastPayload()));
    vi.stubGlobal('fetch', fetchMock);

    const cases: Array<Record<string, string>> = [
      {},
      { [LAYOUT_STORAGE_KEY]: '{invalid-json' },
      { [LAYOUT_STORAGE_KEY]: 'null' },
      { [LAYOUT_STORAGE_KEY]: JSON.stringify({ state: null }) },
      { [LAYOUT_STORAGE_KEY]: JSON.stringify({ state: { widgets: {} } }) },
      { [LAYOUT_STORAGE_KEY]: JSON.stringify({ state: { widgets: { weather: { city: null } } } }) },
      {
        [LAYOUT_STORAGE_KEY]: JSON.stringify({
          state: { widgets: { weather: { city: { name: 123, latitude: 30, longitude: 120 } } } },
        }),
      },
      {
        [LAYOUT_STORAGE_KEY]: JSON.stringify({
          state: { widgets: { weather: { city: { name: '杭州', latitude: '30', longitude: 120 } } } },
        }),
      },
    ];

    for (const initial of cases) {
      const result = await prefetchWeatherForStoredCity(createMemoryWeatherStorage(initial));
      expect(result).toBeNull();
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('swallows network and HTTP errors and returns null', async () => {
    const storage = createMemoryWeatherStorage({
      [LAYOUT_STORAGE_KEY]: JSON.stringify({
        state: { widgets: { weather: { locationMode: 'city', city: HANGZHOU } } },
      }),
    });

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('offline');
      }),
    );
    await expect(prefetchWeatherForStoredCity(storage)).resolves.toBeNull();

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('fail', { status: 502 })),
    );
    await expect(prefetchWeatherForStoredCity(storage)).resolves.toBeNull();
  });

  it('returns null when the weather lock is already held', async () => {
    installMemoryLocks();
    const storage = createMemoryWeatherStorage({
      [LAYOUT_STORAGE_KEY]: JSON.stringify({
        state: { widgets: { weather: { locationMode: 'city', city: HANGZHOU } } },
      }),
    });
    const pending = Promise.withResolvers<Response>();
    const fetchMock = vi.fn(() => pending.promise);
    vi.stubGlobal('fetch', fetchMock);

    const active = requestWeather(HANGZHOU, { storage, lock: 'wait' });
    await expect(prefetchWeatherForStoredCity(storage)).resolves.toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);

    pending.resolve(jsonResponse(forecastPayload(21)));
    await active;
  });
});
