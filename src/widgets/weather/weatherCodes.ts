/** WMO weather codes, labels and background groups (DESIGN §10.4). */

export type WeatherGroup = 'clear' | 'cloudy' | 'fog' | 'rain' | 'snow' | 'thunder';

export type WeatherIconKey =
  | 'sun'
  | 'moon'
  | 'cloud-sun'
  | 'cloud-moon'
  | 'cloud'
  | 'cloud-fog'
  | 'cloud-drizzle'
  | 'cloud-rain'
  | 'cloud-snow'
  | 'cloud-lightning';

export interface WeatherCodeInfo {
  label: string;
  group: WeatherGroup;
  icon: WeatherIconKey;
}

const CLEAR: WeatherCodeInfo = { label: '晴', group: 'clear', icon: 'sun' };
const PARTLY: WeatherCodeInfo = { label: '大部晴朗', group: 'clear', icon: 'cloud-sun' };
const CLOUDY: WeatherCodeInfo = { label: '多云', group: 'cloudy', icon: 'cloud-sun' };
const OVERCAST: WeatherCodeInfo = { label: '阴', group: 'cloudy', icon: 'cloud' };
const FOG: WeatherCodeInfo = { label: '雾', group: 'fog', icon: 'cloud-fog' };
const DRIZZLE: WeatherCodeInfo = { label: '毛毛雨', group: 'rain', icon: 'cloud-drizzle' };
const FREEZING_DRIZZLE: WeatherCodeInfo = { label: '冻毛毛雨', group: 'rain', icon: 'cloud-drizzle' };
const LIGHT_RAIN: WeatherCodeInfo = { label: '小雨', group: 'rain', icon: 'cloud-rain' };
const MODERATE_RAIN: WeatherCodeInfo = { label: '中雨', group: 'rain', icon: 'cloud-rain' };
const HEAVY_RAIN: WeatherCodeInfo = { label: '大雨', group: 'rain', icon: 'cloud-rain' };
const FREEZING_RAIN: WeatherCodeInfo = { label: '冻雨', group: 'rain', icon: 'cloud-rain' };
const LIGHT_SNOW: WeatherCodeInfo = { label: '小雪', group: 'snow', icon: 'cloud-snow' };
const MODERATE_SNOW: WeatherCodeInfo = { label: '中雪', group: 'snow', icon: 'cloud-snow' };
const HEAVY_SNOW: WeatherCodeInfo = { label: '大雪', group: 'snow', icon: 'cloud-snow' };
const SNOW_GRAINS: WeatherCodeInfo = { label: '雪粒', group: 'snow', icon: 'cloud-snow' };
const RAIN_SHOWERS: WeatherCodeInfo = { label: '阵雨', group: 'rain', icon: 'cloud-rain' };
const SNOW_SHOWERS: WeatherCodeInfo = { label: '阵雪', group: 'snow', icon: 'cloud-snow' };
const THUNDERSTORM: WeatherCodeInfo = { label: '雷阵雨', group: 'thunder', icon: 'cloud-lightning' };
const THUNDERSTORM_HAIL: WeatherCodeInfo = {
  label: '雷阵雨伴冰雹',
  group: 'thunder',
  icon: 'cloud-lightning',
};

const CODE_TABLE: Record<number, WeatherCodeInfo> = {
  0: CLEAR,
  1: PARTLY,
  2: CLOUDY,
  3: OVERCAST,
  45: FOG,
  48: FOG,
  51: DRIZZLE,
  53: DRIZZLE,
  55: DRIZZLE,
  56: FREEZING_DRIZZLE,
  57: FREEZING_DRIZZLE,
  61: LIGHT_RAIN,
  63: MODERATE_RAIN,
  65: HEAVY_RAIN,
  66: FREEZING_RAIN,
  67: FREEZING_RAIN,
  71: LIGHT_SNOW,
  73: MODERATE_SNOW,
  75: HEAVY_SNOW,
  77: SNOW_GRAINS,
  80: RAIN_SHOWERS,
  81: RAIN_SHOWERS,
  82: RAIN_SHOWERS,
  85: SNOW_SHOWERS,
  86: SNOW_SHOWERS,
  95: THUNDERSTORM,
  96: THUNDERSTORM_HAIL,
  99: THUNDERSTORM_HAIL,
};

const UNKNOWN: WeatherCodeInfo = { label: '未知', group: 'cloudy', icon: 'cloud' };

export function weatherInfo(code: number): WeatherCodeInfo {
  return CODE_TABLE[code] ?? UNKNOWN;
}

/** 0 is a clear sun, 1–2 use sun-behind-cloud variants; night swaps to the moon. */
export function weatherIcon(code: number, isDay: boolean): WeatherIconKey {
  const info = weatherInfo(code);
  if (info.icon === 'sun') return isDay ? 'sun' : 'moon';
  if (info.icon === 'cloud-sun') return isDay ? 'cloud-sun' : 'cloud-moon';
  return info.icon;
}

