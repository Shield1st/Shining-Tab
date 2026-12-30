import { getColorPreset, toneForHex, type TextTone } from './colorPresets';
import { resolveTone } from './tone';
import type { WallpaperMeta } from './types';
import type { AppearanceSettings, WallpaperSettings } from '../store/migrations';

export interface PageTone {
  tone: TextTone;
  pill: boolean;
  isDark: boolean;
  avgColor: string;
  fg: string;
  fgMuted: string;
  textHalo: string;
}

const FALLBACK_AVG = '#e9eef4';
const FALLBACK_TONE: TextTone = 'dark';

const PALETTE = {
  light: {
    fg: '#ffffff',
    fgMuted: 'rgba(255,255,255,.78)',
    textHalo:
      '0 1px 2px rgba(0,0,0,.55), 0 0 6px rgba(0,0,0,.35), 0 0 14px rgba(0,0,0,.2)',
  },
  dark: {
    fg: '#18181b',
    fgMuted: 'rgba(24,24,27,.7)',
    textHalo:
      '0 0 2px rgba(255,255,255,.9), 0 0 8px rgba(255,255,255,.7), 0 0 16px rgba(255,255,255,.4)',
  },
} as const;

/**
 * Text tone for the current page. `meta` null means no wallpaper image: non-color sources
 * fall back to the mist preset, so they use its (dark) tone instead of defaulting to white.
 */
export function computePageTone(
  settings: Pick<WallpaperSettings, 'source' | 'customColor' | 'colorId' | 'dim'>,
  appearance: Pick<AppearanceSettings, 'labelStyle'>,
  meta: WallpaperMeta | null,
): PageTone {
  let colorTone: TextTone | undefined;
  let avgColor: string;

  if (settings.source === 'color') {
    colorTone = settings.customColor
      ? toneForHex(settings.customColor)
      : getColorPreset(settings.colorId).tone;
    avgColor = settings.customColor || getColorPreset(settings.colorId).avgColor;
  } else if (meta) {
    avgColor = meta.avgColor ?? FALLBACK_AVG;
  } else {
    const mist = getColorPreset('mist');
    colorTone = FALLBACK_TONE;
    avgColor = mist.avgColor || FALLBACK_AVG;
  }

  const resolved = meta || settings.source === 'color'
    ? resolveTone({
        labelStyle: appearance.labelStyle,
        source: settings.source,
        colorTone,
        lumaCenter: meta?.lumaCenter,
        dim: settings.dim,
      })
    : resolveTone({
        labelStyle: appearance.labelStyle,
        source: 'color',
        colorTone,
        dim: settings.dim,
      });

  const palette = PALETTE[resolved.tone];
  return {
    tone: resolved.tone,
    pill: resolved.pill,
    isDark: resolved.isDark,
    avgColor,
    ...palette,
  };
}
