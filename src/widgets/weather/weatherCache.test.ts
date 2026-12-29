import { describe, expect, it } from 'vitest';
import {
  createMemoryWeatherStorage,
  migrateLegacyWeatherCache,
  readWeatherCache,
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
});
