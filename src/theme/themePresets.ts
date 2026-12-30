import type {
  AccentColorId,
  AppearanceSettings,
  ThemePresetId,
  WidgetRadiusId,
} from '../store/migrations';

export type CuratedThemePresetId = Exclude<ThemePresetId, 'custom'>;

export interface ResolvedThemeTokens {
  glassBg: string;
  glassBlur: string;
  widgetRadius: string;
  accent: string;
  accentSoft: string;
}

export interface ThemePresetDefinition {
  id: CuratedThemePresetId;
  name: string;
  subtitle: string;
  glassBlur: number;
  widgetRadius: WidgetRadiusId;
  accentColor: AccentColorId;
  glassBg: {
    light: string;
    dark: string;
  };
  previewBackdrop: string;
}

export interface AccentSwatch {
  id: AccentColorId;
  name: string;
  color: string;
  softLight: string;
  softDark: string;
}

export interface WidgetRadiusOption {
  id: WidgetRadiusId;
  name: string;
  px: string;
}

export const GLASS_BLUR_MIN = 0;
export const GLASS_BLUR_MAX = 32;

export const WIDGET_RADIUS_OPTIONS: readonly WidgetRadiusOption[] = [
  { id: 'sharp', name: '微圆', px: '16px' },
  { id: 'rounded', name: '柔和', px: '24px' },
  { id: 'pill', name: '大圆角', px: '32px' },
] as const;

export const ACCENT_PALETTE: readonly AccentSwatch[] = [
  {
    id: 'indigo',
    name: '靛蓝',
    // Exact Tailwind 4 indigo-500 (#615fff / rgb(97, 95, 255)) for visual & E2E parity
    color: '#615fff',
    softLight: 'rgba(97, 95, 255, 0.16)',
    softDark: 'rgba(97, 95, 255, 0.24)',
  },
  {
    id: 'sky',
    name: '天青',
    color: '#0ea5e9',
    softLight: 'rgba(14, 165, 233, 0.16)',
    softDark: 'rgba(14, 165, 233, 0.24)',
  },
  {
    id: 'emerald',
    name: '翡翠',
    color: '#10b981',
    softLight: 'rgba(16, 185, 129, 0.16)',
    softDark: 'rgba(16, 185, 129, 0.24)',
  },
  {
    id: 'amber',
    name: '琥珀',
    color: '#d97706',
    softLight: 'rgba(217, 119, 6, 0.16)',
    softDark: 'rgba(217, 119, 6, 0.24)',
  },
  {
    id: 'rose',
    name: '玫红',
    color: '#f43f5e',
    softLight: 'rgba(244, 63, 94, 0.16)',
    softDark: 'rgba(244, 63, 94, 0.24)',
  },
  {
    id: 'violet',
    name: '紫罗兰',
    color: '#8b5cf6',
    softLight: 'rgba(139, 92, 246, 0.16)',
    softDark: 'rgba(139, 92, 246, 0.24)',
  },
] as const;

export const THEME_PRESETS: readonly ThemePresetDefinition[] = [
  {
    id: 'aurora',
    name: '极光磨砂',
    subtitle: '均衡通透',
    glassBlur: 24,
    widgetRadius: 'pill',
    accentColor: 'indigo',
    glassBg: {
      light: 'rgba(255, 255, 255, 0.62)',
      dark: 'rgba(12, 14, 24, 0.34)',
    },
    previewBackdrop: 'linear-gradient(135deg, #6366f1 0%, #38bdf8 55%, #a855f7 100%)',
  },
  {
    id: 'crystal',
    name: '晶透清玻璃',
    subtitle: '轻薄高透',
    glassBlur: 12,
    widgetRadius: 'rounded',
    accentColor: 'sky',
    glassBg: {
      light: 'rgba(255, 255, 255, 0.42)',
      dark: 'rgba(15, 23, 42, 0.24)',
    },
    previewBackdrop: 'linear-gradient(135deg, #0ea5e9 0%, #67e8f9 55%, #e0f2fe 100%)',
  },
  {
    id: 'jade',
    name: '墨玉深邃',
    subtitle: '沉稳护眼',
    glassBlur: 28,
    widgetRadius: 'rounded',
    accentColor: 'emerald',
    glassBg: {
      light: 'rgba(236, 246, 242, 0.72)',
      dark: 'rgba(9, 20, 18, 0.56)',
    },
    previewBackdrop: 'linear-gradient(135deg, #064e3b 0%, #0f766e 55%, #10b981 100%)',
  },
  {
    id: 'warm-paper',
    name: '暖纸柔光',
    subtitle: '温润舒缓',
    glassBlur: 18,
    widgetRadius: 'sharp',
    accentColor: 'amber',
    glassBg: {
      light: 'rgba(252, 248, 240, 0.76)',
      dark: 'rgba(34, 28, 22, 0.54)',
    },
    previewBackdrop: 'linear-gradient(135deg, #f59e0b 0%, #fde68a 55%, #fed7aa 100%)',
  },
] as const;

const DEFAULT_PRESET = THEME_PRESETS[0];
const DEFAULT_ACCENT = ACCENT_PALETTE[0];
const DEFAULT_RADIUS = WIDGET_RADIUS_OPTIONS[2];

export function getThemePreset(id: ThemePresetId): ThemePresetDefinition | undefined {
  return THEME_PRESETS.find((preset) => preset.id === id);
}

export function getAccentSwatch(id: AccentColorId): AccentSwatch {
  return ACCENT_PALETTE.find((swatch) => swatch.id === id) ?? DEFAULT_ACCENT;
}

export function getWidgetRadiusPx(id: WidgetRadiusId): string {
  return WIDGET_RADIUS_OPTIONS.find((option) => option.id === id)?.px ?? DEFAULT_RADIUS.px;
}

export function clampGlassBlur(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_PRESET.glassBlur;
  return Math.min(GLASS_BLUR_MAX, Math.max(GLASS_BLUR_MIN, Math.round(value)));
}

export function resolveThemeTokens(
  appearance: Pick<AppearanceSettings, 'themePreset' | 'glassBlur' | 'widgetRadius' | 'accentColor'>,
  isDark: boolean,
): ResolvedThemeTokens {
  const preset = getThemePreset(appearance.themePreset) ?? DEFAULT_PRESET;
  const accent = getAccentSwatch(appearance.accentColor);
  const blurPx = clampGlassBlur(appearance.glassBlur);

  return {
    glassBg: isDark ? preset.glassBg.dark : preset.glassBg.light,
    glassBlur: `${blurPx}px`,
    widgetRadius: getWidgetRadiusPx(appearance.widgetRadius),
    accent: accent.color,
    accentSoft: isDark ? accent.softDark : accent.softLight,
  };
}

export function applyThemeTokens(
  root: HTMLElement,
  tokens: Partial<ResolvedThemeTokens>,
): void {
  if (typeof tokens.glassBg === 'string' && tokens.glassBg) {
    root.style.setProperty('--glass-bg', tokens.glassBg);
  }
  if (typeof tokens.glassBlur === 'string' && tokens.glassBlur) {
    root.style.setProperty('--glass-blur', tokens.glassBlur);
  }
  if (typeof tokens.widgetRadius === 'string' && tokens.widgetRadius) {
    root.style.setProperty('--widget-radius', tokens.widgetRadius);
  }
  if (typeof tokens.accent === 'string' && tokens.accent) {
    root.style.setProperty('--accent', tokens.accent);
  }
  if (typeof tokens.accentSoft === 'string' && tokens.accentSoft) {
    root.style.setProperty('--accent-soft', tokens.accentSoft);
  }
}

export function resolvePresetPatch(
  presetId: CuratedThemePresetId,
): Pick<AppearanceSettings, 'themePreset' | 'glassBlur' | 'widgetRadius' | 'accentColor'> {
  const preset = getThemePreset(presetId) ?? DEFAULT_PRESET;
  return {
    themePreset: preset.id,
    glassBlur: preset.glassBlur,
    widgetRadius: preset.widgetRadius,
    accentColor: preset.accentColor,
  };
}

/**
 * Computes an appearance patch after tuning glassBlur, widgetRadius, or accentColor.
 * Switches themePreset to `'custom'` whenever the resulting values diverge from the active preset.
 */
export function resolveTunedAppearance(
  current: AppearanceSettings,
  patch: Partial<Pick<AppearanceSettings, 'glassBlur' | 'widgetRadius' | 'accentColor'>>,
): Partial<AppearanceSettings> {
  const nextBlur =
    patch.glassBlur !== undefined ? clampGlassBlur(patch.glassBlur) : current.glassBlur;
  const nextRadius = patch.widgetRadius ?? current.widgetRadius;
  const nextAccent = patch.accentColor ?? current.accentColor;

  const activePreset = getThemePreset(current.themePreset);
  const matchesActivePreset =
    activePreset !== undefined &&
    activePreset.glassBlur === nextBlur &&
    activePreset.widgetRadius === nextRadius &&
    activePreset.accentColor === nextAccent;

  return {
    ...patch,
    ...(patch.glassBlur !== undefined ? { glassBlur: nextBlur } : {}),
    themePreset: matchesActivePreset ? activePreset.id : 'custom',
  };
}
