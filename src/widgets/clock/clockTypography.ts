import type { CSSProperties } from 'react';
import type { ClockFontStyle, ClockFontWeight } from '../../store/migrations';
import type { ClockSettings } from './types';

export interface ClockFontStyleOption {
  id: ClockFontStyle;
  name: string;
  fontFamily: string;
}

export interface ClockFontWeightOption {
  id: ClockFontWeight;
  name: string;
  fontWeight: number;
}

export interface ResolvedClockTypography {
  fontFamily: string;
  fontWeight: number;
}

export const DEFAULT_CLOCK_FONT_FAMILY =
  '"Inter", "SF Pro Display", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
export const DEFAULT_CLOCK_FONT_WEIGHT = 250;

export const CLOCK_FONT_STYLE_OPTIONS: readonly ClockFontStyleOption[] = [
  {
    id: 'sans',
    name: '现代',
    fontFamily: DEFAULT_CLOCK_FONT_FAMILY,
  },
  {
    id: 'serif',
    name: '衬线',
    fontFamily: 'Georgia, "New York", "Songti SC", "Noto Serif SC", "Times New Roman", serif',
  },
  {
    id: 'mono',
    name: '等宽',
    fontFamily: '"SF Mono", "JetBrains Mono", ui-monospace, "Cascadia Mono", Consolas, monospace',
  },
  {
    id: 'rounded',
    name: '圆润',
    fontFamily:
      '"SF Pro Rounded", ui-rounded, "Hiragino Maru Gothic ProN", "PingFang SC", "Segoe UI", sans-serif',
  },
] as const;

export const CLOCK_FONT_WEIGHT_OPTIONS: readonly ClockFontWeightOption[] = [
  { id: 'thin', name: '纤细', fontWeight: 250 },
  { id: 'regular', name: '常规', fontWeight: 400 },
  { id: 'bold', name: '醒目', fontWeight: 600 },
] as const;

export function resolveClockTypography(
  clock?: Partial<Pick<ClockSettings, 'fontStyle' | 'fontWeight'>>,
): ResolvedClockTypography {
  const styleOption =
    CLOCK_FONT_STYLE_OPTIONS.find((option) => option.id === clock?.fontStyle) ??
    CLOCK_FONT_STYLE_OPTIONS[0];
  const weightOption =
    CLOCK_FONT_WEIGHT_OPTIONS.find((option) => option.id === clock?.fontWeight) ??
    CLOCK_FONT_WEIGHT_OPTIONS[0];
  return {
    fontFamily: styleOption.fontFamily,
    fontWeight: weightOption.fontWeight,
  };
}

export function applyClockTypography(
  root: HTMLElement,
  clock?: Partial<Pick<ClockSettings, 'fontStyle' | 'fontWeight'>>,
): ResolvedClockTypography {
  const resolved = resolveClockTypography(clock);
  root.style.setProperty('--clock-font-family', resolved.fontFamily);
  root.style.setProperty('--clock-font-weight', String(resolved.fontWeight));
  return resolved;
}

export function clockTypographyVars(
  clock?: Partial<Pick<ClockSettings, 'fontStyle' | 'fontWeight'>>,
): CSSProperties {
  const resolved = resolveClockTypography(clock);
  return {
    '--clock-font-family': resolved.fontFamily,
    '--clock-font-weight': String(resolved.fontWeight),
  } as CSSProperties;
}

export const CLOCK_TIME_TYPOGRAPHY_STYLE: CSSProperties = {
  fontFamily: 'var(--clock-font-family)',
  fontWeight: 'var(--clock-font-weight)' as unknown as number,
  fontVariantNumeric: 'tabular-nums',
};
