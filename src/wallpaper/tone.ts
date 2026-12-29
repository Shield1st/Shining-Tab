/**
 * Text tone resolution (docs/redesign/DESIGN.md §7.2). Pure function shared by the page and tests.
 *
 * `tone` is the text color: 'light' = white text (dark background), 'dark' = dark text.
 */
import type { TextTone } from './colorPresets';
import type { LabelStyle } from '../store/migrations';
import type { WallpaperSourceId } from './types';

/** Auto mode switches to dark text above this effective luma. */
export const AUTO_DARK_TEXT_LUMA = 0.58;

/** Effective luma used by auto mode when a wallpaper has not been analyzed yet. */
export const DEFAULT_LUMA_CENTER = 0.4;

export interface ToneInput {
  labelStyle: LabelStyle;
  source: WallpaperSourceId;
  /** Preset / custom color tone; only used by the `color` source. */
  colorTone?: TextTone;
  lumaCenter?: number;
  /** Overlay dim, 0–60 (%). */
  dim: number;
}

export interface ResolvedTone {
  tone: TextTone;
  /** True when labels use a pill background instead of halo text. */
  pill: boolean;
  /** UI theme: light text on a dark background. */
  isDark: boolean;
}

export function resolveTone(input: ToneInput): ResolvedTone {
  if (input.labelStyle === 'pill') {
    return { tone: 'light', pill: true, isDark: true };
  }
  if (input.labelStyle === 'light' || input.labelStyle === 'dark') {
    return { tone: input.labelStyle, pill: false, isDark: input.labelStyle === 'light' };
  }

  let tone: TextTone;
  if (input.source === 'color') {
    tone = input.colorTone ?? 'light';
  } else {
    const effectiveLuma = (input.lumaCenter ?? DEFAULT_LUMA_CENTER) * (1 - input.dim / 100);
    tone = effectiveLuma > AUTO_DARK_TEXT_LUMA ? 'dark' : 'light';
  }
  return { tone, pill: false, isDark: tone === 'light' };
}
