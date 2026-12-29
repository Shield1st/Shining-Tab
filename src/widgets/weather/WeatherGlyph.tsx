import {
  Cloud,
  CloudDrizzle,
  CloudFog,
  CloudLightning,
  CloudMoon,
  CloudRain,
  CloudSnow,
  CloudSun,
  Moon,
  Sun,
} from 'lucide-react';
import type { WeatherIconKey } from './weatherCodes';

const ICONS = {
  sun: Sun,
  moon: Moon,
  'cloud-sun': CloudSun,
  'cloud-moon': CloudMoon,
  cloud: Cloud,
  'cloud-fog': CloudFog,
  'cloud-drizzle': CloudDrizzle,
  'cloud-rain': CloudRain,
  'cloud-snow': CloudSnow,
  'cloud-lightning': CloudLightning,
} as const;

/** Only the sun keeps an accent colour; everything else follows the text colour of the active style. */
const COLORS: Partial<Record<WeatherIconKey, string>> = {
  sun: '#FFC93C',
};

interface WeatherGlyphProps {
  icon: WeatherIconKey;
  /** CSS length, e.g. `18cqw` or `1.6em`. */
  size: string;
  className?: string;
}

export function WeatherGlyph({ icon, size, className }: WeatherGlyphProps) {
  const Icon = ICONS[icon] ?? Cloud;
  return (
    <span
      aria-hidden="true"
      className={className}
      style={{
        display: 'inline-flex',
        width: size,
        height: size,
        flex: 'none',
        color: COLORS[icon] ?? 'currentColor',
      }}
    >
      <Icon style={{ width: '100%', height: '100%' }} strokeWidth={1.6} />
    </span>
  );
}
