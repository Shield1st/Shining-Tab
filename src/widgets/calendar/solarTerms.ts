import { formatDateKey } from './lunar';

/** All 24 Chinese solar terms in chronological order within a Gregorian year. */
export const SOLAR_TERMS = [
  '小寒',
  '大寒',
  '立春',
  '雨水',
  '惊蛰',
  '春分',
  '清明',
  '谷雨',
  '立夏',
  '小满',
  '芒种',
  '夏至',
  '小暑',
  '大暑',
  '立秋',
  '处暑',
  '白露',
  '秋分',
  '寒露',
  '霜降',
  '立冬',
  '小雪',
  '大雪',
  '冬至',
] as const;

export type SolarTermName = (typeof SOLAR_TERMS)[number];

const DEG_TO_RAD = Math.PI / 180;
const MS_PER_DAY = 86_400_000;
const BEIJING_OFFSET_MS = 8 * 3_600_000;
const TROPICAL_YEAR_DAYS = 365.2422;

const yearCache = new Map<number, Map<string, SolarTermName>>();

function normalizeDegrees(deg: number): number {
  const mod = deg % 360;
  return mod < 0 ? mod + 360 : mod;
}

function normalizeSignedDegrees(deg: number): number {
  let d = normalizeDegrees(deg);
  if (d > 180) d -= 360;
  return d;
}

/**
 * Apparent geocentric ecliptic longitude of the Sun (degrees) for a given Julian Date.
 * Based on Jean Meeus, "Astronomical Algorithms" (low-precision solar coordinates, ~0.01° accuracy).
 */
function apparentSolarLongitude(jd: number): number {
  const t = (jd - 2451545.0) / 36525.0;
  const t2 = t * t;

  const meanLongitude = normalizeDegrees(280.46646 + 36000.76983 * t + 0.0003032 * t2);
  const meanAnomaly = normalizeDegrees(357.52911 + 35999.05029 * t - 0.0001537 * t2);
  const mRad = meanAnomaly * DEG_TO_RAD;

  const equationOfCenter =
    (1.914602 - 0.004817 * t - 0.000014 * t2) * Math.sin(mRad) +
    (0.019993 - 0.000101 * t) * Math.sin(2 * mRad) +
    0.000289 * Math.sin(3 * mRad);

  const trueLongitude = meanLongitude + equationOfCenter;
  const omega = (125.04 - 1934.136 * t) * DEG_TO_RAD;
  const apparentLongitude = trueLongitude - 0.00569 - 0.00478 * Math.sin(omega);

  return normalizeDegrees(apparentLongitude);
}

/**
 * Finds the UTC+8 (Beijing Time) Gregorian date when the Sun reaches `targetLongitude`
 * during the given Gregorian `year` and solar term `index` (0 = 小寒 .. 23 = 冬至).
 */
function computeSolarTermDate(year: number, index: number): { year: number; month: number; day: number } {
  // 小寒 is 285°, advancing by 15° per term; 春分 (index 5) is 0°.
  const targetLongitude = (285 + index * 15) % 360;
  const approxMonthIndex = Math.floor(index / 2);
  const approxDay = index % 2 === 0 ? 6 : 21;
  const approxUtcMs = Date.UTC(year, approxMonthIndex, approxDay, 0, 0, 0);

  let jd = approxUtcMs / MS_PER_DAY + 2440587.5;
  for (let iter = 0; iter < 6; iter += 1) {
    const diff = normalizeSignedDegrees(apparentSolarLongitude(jd) - targetLongitude);
    jd -= (diff / 360) * TROPICAL_YEAR_DAYS;
    if (Math.abs(diff) < 1e-5) break;
  }

  const utcMs = (jd - 2440587.5) * MS_PER_DAY;
  const beijingDate = new Date(utcMs + BEIJING_OFFSET_MS);
  return {
    year: beijingDate.getUTCFullYear(),
    month: beijingDate.getUTCMonth() + 1,
    day: beijingDate.getUTCDate(),
  };
}

/** Returns a cached map of `YYYY-MM-DD` → `SolarTermName` for all 24 terms in `year`. */
export function getSolarTermsForYear(year: number): ReadonlyMap<string, SolarTermName> {
  const cached = yearCache.get(year);
  if (cached) return cached;

  const map = new Map<string, SolarTermName>();
  for (let i = 0; i < SOLAR_TERMS.length; i += 1) {
    const { year: termYear, month, day } = computeSolarTermDate(year, i);
    map.set(formatDateKey(termYear, month, day), SOLAR_TERMS[i]);
  }

  if (yearCache.size > 64) {
    yearCache.clear();
  }
  yearCache.set(year, map);
  return map;
}

/** Returns the Chinese solar term name for `date`, or `null` if none falls on that day. */
export function getSolarTerm(date: Date): SolarTermName | null {
  if (Number.isNaN(date.getTime())) return null;
  const year = date.getFullYear();
  const key = formatDateKey(year, date.getMonth() + 1, date.getDate());
  return getSolarTermsForYear(year).get(key) ?? null;
}
