/**
 * Weather cache + request pipeline shared by the new-tab page and the service worker
 * (DESIGN §10.4.1). No React imports here: the service worker imports this module directly.
 */
export interface WeatherCurrent {
  temperature: number;
  apparentTemperature: number;
  code: number;
  isDay: boolean;
  /** % (optional: older cached snapshots lack it) */
  humidity?: number;
  /** km/h */
  windSpeed?: number;
}

export interface WeatherDay {
  /** `YYYY-MM-DD` from Open-Meteo. */
  date: string;
  code: number;
  max: number;
  min: number;
}

export interface WeatherSnapshot {
  current: WeatherCurrent;
  days: WeatherDay[];
  locationName: string;
  isAuto: boolean;
  fetchedAt: number;
}

export interface WeatherCity {
  name: string;
  latitude: number;
  longitude: number;
}

/** `chrome.storage.local` key prefix; one entry per coordinate (DESIGN §10.4.1). */
export const WEATHER_CACHE_PREFIX = 'weather_cache:';
/** Pre-v0.3.2 keys, migrated once and then deleted. */
export const LEGACY_WEATHER_CACHE_PREFIX = 'shining_weather_v2:';
/** Even older single-slot key, deleted without migration. */
export const LEGACY_WEATHER_CACHE_KEY = 'shining_weather';
/** One-time marker written after legacy weather cache keys are migrated and cleaned up. */
export const LEGACY_WEATHER_MIGRATED_KEY = 'weather_cache_migrated';
export const LAYOUT_STORAGE_KEY = 'shining-layout-storage';

/** Page refreshes a cached snapshot this much older in the background. */
export const WEATHER_REFRESH_INTERVAL_MS = 60 * 60 * 1000;
/** DESIGN §10.4.1: the forecast endpoint can take ~30s on the user's network, so requests abort at 60s. */
export const WEATHER_REQUEST_TIMEOUT_MS = 60_000;
/** DESIGN §10.4.1: waits after consecutive failures (15 s → 30 s → 1 → 2 → 5 → 15 min, then every 15 min). */
export const WEATHER_RETRY_DELAYS_MS = [15, 30, 60, 120, 300, 900].map((seconds) => seconds * 1000);
/** Open pages re-render (relative age / day labels) and re-check staleness this often. */
export const WEATHER_TICK_MS = 60_000;
/** `online` / becoming visible retries immediately, but not within this long of the last attempt. */
export const WEATHER_MIN_RETRY_GAP_MS = 60_000;
/** One in-flight request across page + service worker. */
export const WEATHER_LOCK_NAME = 'shining-weather';

export type WeatherErrorReason = 'timeout' | 'network' | 'service';

/** User-visible failure reason (`网络超时` / `网络不可用` / `服务返回 <code>`). */
export class WeatherRequestError extends Error {
  readonly reason: WeatherErrorReason;

  constructor(message: string, reason: WeatherErrorReason) {
    super(message);
    this.name = 'WeatherRequestError';
    this.reason = reason;
  }
}

const isFiniteNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);

export function weatherCacheKey(latitude: number, longitude: number): string {
  return `${WEATHER_CACHE_PREFIX}${latitude.toFixed(2)},${longitude.toFixed(2)}`;
}

export function legacyWeatherCacheKey(latitude: number, longitude: number): string {
  return `${LEGACY_WEATHER_CACHE_PREFIX}${latitude.toFixed(2)},${longitude.toFixed(2)}`;
}

/** True when a snapshot is younger than the 60-minute background-refresh threshold. */
export function isWeatherCacheFresh(
  fetchedAt: number,
  now: number,
  maxAge = WEATHER_REFRESH_INTERVAL_MS,
): boolean {
  return isFiniteNumber(fetchedAt) && fetchedAt <= now && now - fetchedAt < maxAge;
}

/** `''`, ` · 7小时前` (>6h) or ` · 3天前` (>48h) — DESIGN §10.4.1 old-data hint. */
export function oldDataSuffix(fetchedAt: number, now = Date.now()): string {
  if (!isFiniteNumber(fetchedAt)) return '';
  const age = now - fetchedAt;
  if (age <= 6 * 60 * 60 * 1000) return '';
  if (age > 48 * 60 * 60 * 1000) return ` · ${Math.floor(age / (24 * 60 * 60 * 1000))}天前`;
  return ` · ${Math.floor(age / (60 * 60 * 1000))}小时前`;
}

/* --------------------------------------------------------------------------------------------- */
/* Storage (chrome.storage.local in the extension, localStorage in the Vite dev page / jsdom)     */
/* --------------------------------------------------------------------------------------------- */

export interface WeatherCacheStorage {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  remove(key: string): Promise<void>;
  keys(): Promise<string[]>;
}

const hasChromeStorage = (): boolean =>
  typeof chrome !== 'undefined' && Boolean(chrome.storage && chrome.storage.local);

const hasLocalStorage = (): boolean => typeof localStorage !== 'undefined';

export function createBrowserWeatherStorage(): WeatherCacheStorage {
  return {
    async get(key) {
      if (hasChromeStorage()) {
        const result = await chrome.storage.local.get(key);
        const value: unknown = result[key];
        return typeof value === 'string' ? value : null;
      }
      if (hasLocalStorage()) return localStorage.getItem(key);
      return null;
    },
    async set(key, value) {
      if (hasChromeStorage()) {
        await chrome.storage.local.set({ [key]: value });
        return;
      }
      localStorage.setItem(key, value);
    },
    async remove(key) {
      if (hasChromeStorage()) {
        await chrome.storage.local.remove(key);
        return;
      }
      localStorage.removeItem(key);
    },
    async keys() {
      if (hasChromeStorage()) {
        if (typeof chrome.storage.local.getKeys === 'function') {
          return chrome.storage.local.getKeys();
        }
        return Object.keys(await chrome.storage.local.get(null));
      }
      if (hasLocalStorage()) return Object.keys(localStorage);
      return [];
    },
  };
}

/** Test/injection double; the hook and the background use `createBrowserWeatherStorage()` by default. */
export function createMemoryWeatherStorage(initial: Record<string, string> = {}): WeatherCacheStorage {
  const store = new Map(Object.entries(initial));
  return {
    async get(key) {
      return store.get(key) ?? null;
    },
    async set(key, value) {
      store.set(key, value);
    },
    async remove(key) {
      store.delete(key);
    },
    async keys() {
      return [...store.keys()];
    },
  };
}

function isWeatherDay(value: unknown): value is WeatherDay {
  if (typeof value !== 'object' || value === null) return false;
  const day = value as Partial<WeatherDay>;
  return (
    typeof day.date === 'string' &&
    isFiniteNumber(day.code) &&
    isFiniteNumber(day.max) &&
    isFiniteNumber(day.min)
  );
}

/** Tolerant of the pre-v0.3.2 snapshot shape (same fields, humidity/wind optional). */
export function parseWeatherSnapshot(raw: string | null): WeatherSnapshot | null {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return null;
    const cached = parsed as Partial<WeatherSnapshot>;
    if (
      !isFiniteNumber(cached.fetchedAt) ||
      typeof cached.locationName !== 'string' ||
      typeof cached.isAuto !== 'boolean' ||
      !Array.isArray(cached.days) ||
      !cached.days.every(isWeatherDay)
    ) {
      return null;
    }

    const current: Partial<WeatherCurrent> | null =
      typeof cached.current === 'object' ? cached.current : null;
    if (!current) return null;
    if (
      !isFiniteNumber(current.temperature) ||
      !isFiniteNumber(current.apparentTemperature) ||
      !isFiniteNumber(current.code) ||
      typeof current.isDay !== 'boolean'
    ) {
      return null;
    }

    return {
      current: {
        temperature: current.temperature,
        apparentTemperature: current.apparentTemperature,
        code: current.code,
        isDay: current.isDay,
        humidity: isFiniteNumber(current.humidity) ? current.humidity : undefined,
        windSpeed: isFiniteNumber(current.windSpeed) ? current.windSpeed : undefined,
      },
      days: cached.days,
      locationName: cached.locationName,
      isAuto: cached.isAuto,
      fetchedAt: cached.fetchedAt,
    };
  } catch {
    return null;
  }
}

export async function readWeatherCache(
  key: string,
  storage: WeatherCacheStorage = createBrowserWeatherStorage(),
): Promise<WeatherSnapshot | null> {
  try {
    return parseWeatherSnapshot(await storage.get(key));
  } catch {
    return null;
  }
}

export async function writeWeatherCache(
  key: string,
  snapshot: WeatherSnapshot,
  storage: WeatherCacheStorage = createBrowserWeatherStorage(),
): Promise<void> {
  try {
    await storage.set(key, JSON.stringify(snapshot));
  } catch {
    // Storage is best effort; a full quota must not break the widget.
  }
}

export async function hasLegacyWeatherMigrated(
  storage: WeatherCacheStorage = createBrowserWeatherStorage(),
): Promise<boolean> {
  try {
    return Boolean(await storage.get(LEGACY_WEATHER_MIGRATED_KEY));
  } catch {
    return false;
  }
}

/**
 * Copies `shining_weather_v2:<coord>` into `weather_cache:<coord>` (never overwriting a newer
 * entry), deletes the old keys plus the pre-v0.3 single-slot `shining_weather` key, and writes
 * a one-time completion marker when every legacy key is handled without error.
 */
export async function migrateLegacyWeatherCache(
  storage: WeatherCacheStorage = createBrowserWeatherStorage(),
): Promise<void> {
  try {
    if (await storage.get(LEGACY_WEATHER_MIGRATED_KEY)) return;
    const keys = await storage.keys();
    let hadError = false;
    for (const key of keys) {
      if (!key.startsWith(LEGACY_WEATHER_CACHE_PREFIX)) continue;
      try {
        const nextKey = `${WEATHER_CACHE_PREFIX}${key.slice(LEGACY_WEATHER_CACHE_PREFIX.length)}`;
        const [value, existing] = await Promise.all([storage.get(key), storage.get(nextKey)]);
        if (value !== null && existing === null) await storage.set(nextKey, value);
        await storage.remove(key);
      } catch {
        hadError = true;
        // Leave this key for the next attempt.
      }
    }
    if (keys.includes(LEGACY_WEATHER_CACHE_KEY)) {
      try {
        await storage.remove(LEGACY_WEATHER_CACHE_KEY);
      } catch {
        hadError = true;
      }
    }
    if (!hadError) {
      await storage.set(LEGACY_WEATHER_MIGRATED_KEY, '1');
    }
  } catch {
    // Migration is best effort; leave completion marker unset so the next load retries.
  }
}

/* --------------------------------------------------------------------------------------------- */
/* Request pipeline                                                                              */
/* --------------------------------------------------------------------------------------------- */

interface WeatherForecastResponse {
  current?: {
    temperature_2m?: number;
    apparent_temperature?: number;
    weather_code?: number;
    is_day?: number;
    relative_humidity_2m?: number;
    wind_speed_10m?: number;
  };
  daily?: {
    time?: string[];
    weather_code?: number[];
    temperature_2m_max?: number[];
    temperature_2m_min?: number[];
  };
}

export function parseForecast(
  data: WeatherForecastResponse,
): Pick<WeatherSnapshot, 'current' | 'days'> {
  const current = data.current;
  const daily = data.daily;
  const { temperature_2m: temperature, apparent_temperature: apparent, weather_code: code, is_day } =
    current ?? {};
  if (
    !isFiniteNumber(temperature) ||
    !isFiniteNumber(apparent) ||
    !isFiniteNumber(code) ||
    !isFiniteNumber(is_day)
  ) {
    throw new WeatherRequestError('网络不可用', 'network');
  }

  const times = daily?.time;
  const codes = daily?.weather_code;
  const maxes = daily?.temperature_2m_max;
  const mins = daily?.temperature_2m_min;
  if (
    !Array.isArray(times) ||
    !Array.isArray(codes) ||
    !Array.isArray(maxes) ||
    !Array.isArray(mins)
  ) {
    throw new WeatherRequestError('网络不可用', 'network');
  }

  const days: WeatherDay[] = times.slice(0, 5).map((date, index) => {
    const max = maxes[index];
    const min = mins[index];
    const dayCode = codes[index];
    if (
      typeof date !== 'string' ||
      !isFiniteNumber(max) ||
      !isFiniteNumber(min) ||
      !isFiniteNumber(dayCode)
    ) {
      throw new WeatherRequestError('网络不可用', 'network');
    }
    return { date, code: dayCode, max, min };
  });

  return {
    current: {
      temperature,
      apparentTemperature: apparent,
      code,
      isDay: is_day === 1,
      humidity: isFiniteNumber(current?.relative_humidity_2m) ? current.relative_humidity_2m : undefined,
      windSpeed: isFiniteNumber(current?.wind_speed_10m) ? current.wind_speed_10m : undefined,
    },
    days,
  };
}

export async function fetchWeather(
  latitude: number,
  longitude: number,
  signal?: AbortSignal,
): Promise<Pick<WeatherSnapshot, 'current' | 'days'>> {
  const params = new URLSearchParams({
    latitude: String(latitude),
    longitude: String(longitude),
    current: 'temperature_2m,weather_code,is_day,apparent_temperature,relative_humidity_2m,wind_speed_10m',
    daily: 'weather_code,temperature_2m_max,temperature_2m_min',
    forecast_days: '6',
    timezone: 'auto',
  });

  const response = await fetch(`https://api.open-meteo.com/v1/forecast?${params.toString()}`, {
    signal,
  });
  if (!response.ok) {
    throw new WeatherRequestError(`服务返回 ${response.status}`, 'service');
  }

  return parseForecast((await response.json()) as WeatherForecastResponse);
}

/** Fetch + 60s timeout (the user's network can take ~30s); the timer settles the race even if `fetch` ignores the abort signal. */
async function fetchWeatherWithTimeout(
  city: WeatherCity,
  externalSignal?: AbortSignal,
): Promise<Pick<WeatherSnapshot, 'current' | 'days'>> {
  const controller = new AbortController();
  const abort = () => controller.abort();
  externalSignal?.addEventListener('abort', abort, { once: true });

  const timedOut = Promise.withResolvers<never>();
  const timer = setTimeout(() => {
    controller.abort();
    timedOut.reject(new WeatherRequestError('网络超时', 'timeout'));
  }, WEATHER_REQUEST_TIMEOUT_MS);

  try {
    return await Promise.race([
      fetchWeather(city.latitude, city.longitude, controller.signal),
      timedOut.promise,
    ]);
  } catch (error) {
    if (error instanceof WeatherRequestError) throw error;
    if (externalSignal?.aborted) throw error;
    throw new WeatherRequestError('网络不可用', 'network');
  } finally {
    clearTimeout(timer);
    externalSignal?.removeEventListener('abort', abort);
  }
}

type WeatherLockMode = 'wait' | 'skip';

/**
 * `wait` queues behind an in-flight request; `skip` gives up immediately so an alarm cannot
 * stack a second request while the page is already fetching.
 */
async function withWeatherLock<T>(
  mode: WeatherLockMode,
  task: () => Promise<T>,
): Promise<T | null> {
  const locks = typeof navigator !== 'undefined' && 'locks' in navigator ? navigator.locks : undefined;
  if (!locks) return task();

  if (mode === 'skip') {
    let ran = false;
    let result: T | null = null;
    await locks.request(WEATHER_LOCK_NAME, { ifAvailable: true }, async (lock) => {
      if (!lock) return;
      ran = true;
      result = await task();
    });
    return ran ? result : null;
  }

  return locks.request(WEATHER_LOCK_NAME, () => task());
}

export interface RequestWeatherOptions {
  storage?: WeatherCacheStorage;
  signal?: AbortSignal;
  /** After acquiring the lock, reuse a cache younger than 60 minutes (another tab/worker wrote it). */
  reuseFreshCache?: boolean;
  /** `skip` = leave the request to whoever holds the lock (service worker alarms). */
  lock?: WeatherLockMode;
}

/**
 * Fetches, stamps `fetchedAt = now`, and writes the shared cache. Returns `null` when the lock was
 * skipped; throws `WeatherRequestError` on timeout / network / non-2xx.
 */
export async function requestWeather(
  city: WeatherCity,
  options: RequestWeatherOptions = {},
): Promise<WeatherSnapshot | null> {
  const storage = options.storage ?? createBrowserWeatherStorage();

  return withWeatherLock(options.lock ?? 'wait', async () => {
    if (options.signal?.aborted) return null;

    const key = weatherCacheKey(city.latitude, city.longitude);
    if (options.reuseFreshCache) {
      const cached = await readWeatherCache(key, storage);
      if (cached && isWeatherCacheFresh(cached.fetchedAt, Date.now())) {
        return { ...cached, locationName: city.name, isAuto: false };
      }
    }

    const data = await fetchWeatherWithTimeout(city, options.signal);
    const snapshot: WeatherSnapshot = {
      ...data,
      locationName: city.name,
      isAuto: false,
      fetchedAt: Date.now(),
    };
    await writeWeatherCache(key, snapshot, storage);
    return snapshot;
  });
}

/**
 * Service-worker entry point for `chrome.alarms` 'weather-refresh' and `runtime.onStartup`:
 * reads the saved city and refreshes the shared cache. Never throws.
 */
export async function prefetchWeatherForStoredCity(
  storage: WeatherCacheStorage = createBrowserWeatherStorage(),
): Promise<WeatherSnapshot | null> {
  try {
    const raw = await storage.get(LAYOUT_STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return null;
    const state = (parsed as { state?: unknown }).state;
    if (typeof state !== 'object' || state === null) return null;
    const widgets = (state as { widgets?: unknown }).widgets;
    if (typeof widgets !== 'object' || widgets === null) return null;
    const weather = (widgets as { weather?: unknown }).weather;
    if (typeof weather !== 'object' || weather === null) return null;
    const city = (weather as { city?: unknown }).city;
    if (typeof city !== 'object' || city === null) return null;
    const { name, latitude, longitude } = city as Partial<WeatherCity>;
    if (
      typeof name !== 'string' ||
      !isFiniteNumber(latitude) ||
      !isFiniteNumber(longitude)
    ) {
      return null;
    }
    return await requestWeather({ name, latitude, longitude }, { storage, lock: 'skip' });
  } catch {
    return null;
  }
}
