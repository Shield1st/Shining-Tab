import { describe, expect, it } from 'vitest';
import { DEFAULT_APPEARANCE } from '../store/migrations';
import {
  ACCENT_PALETTE,
  THEME_PRESETS,
  WIDGET_RADIUS_OPTIONS,
  clampGlassBlur,
  resolvePresetPatch,
  resolveThemeTokens,
  resolveTunedAppearance,
} from './themePresets';

describe('themePresets', () => {
  it('defines 4 curated presets and 6 accent swatches with indigo matching Tailwind 4 indigo-500', () => {
    expect(THEME_PRESETS.map((p) => p.id)).toEqual(['aurora', 'crystal', 'jade', 'warm-paper']);
    expect(THEME_PRESETS.map((p) => p.name)).toEqual([
      '极光磨砂',
      '晶透清玻璃',
      '墨玉深邃',
      '暖纸柔光',
    ]);
    expect(ACCENT_PALETTE).toHaveLength(6);
    expect(ACCENT_PALETTE[0]).toMatchObject({ id: 'indigo', color: '#615fff' });
    expect(WIDGET_RADIUS_OPTIONS.map((r) => [r.id, r.px])).toEqual([
      ['sharp', '16px'],
      ['rounded', '24px'],
      ['pill', '32px'],
    ]);
  });

  it('resolves calibrated light and dark tokens for every curated preset', () => {
    for (const preset of THEME_PRESETS) {
      const appearance = { ...DEFAULT_APPEARANCE, ...resolvePresetPatch(preset.id) };
      const light = resolveThemeTokens(appearance, false);
      const dark = resolveThemeTokens(appearance, true);

      expect(light.glassBg).toBe(preset.glassBg.light);
      expect(dark.glassBg).toBe(preset.glassBg.dark);
      expect(light.glassBg).not.toBe(dark.glassBg);
      expect(light.glassBlur).toBe(`${preset.glassBlur}px`);
      expect(dark.glassBlur).toBe(`${preset.glassBlur}px`);
      expect(light.accent).toBe(dark.accent);
      expect(light.accentSoft).not.toBe(dark.accentSoft);
    }
  });

  it('clamps glassBlur and falls back to aurora glass surface when themePreset is custom', () => {
    expect(clampGlassBlur(-10)).toBe(0);
    expect(clampGlassBlur(99)).toBe(32);
    expect(clampGlassBlur(15.6)).toBe(16);
    expect(clampGlassBlur(Number.NaN)).toBe(24);

    const customTokens = resolveThemeTokens(
      {
        themePreset: 'custom',
        glassBlur: 50,
        widgetRadius: 'sharp',
        accentColor: 'rose',
      },
      true,
    );

    expect(customTokens).toEqual({
      glassBg: THEME_PRESETS[0].glassBg.dark,
      glassBlur: '32px',
      widgetRadius: '16px',
      accent: '#f43f5e',
      accentSoft: 'rgba(244, 63, 94, 0.24)',
    });
  });

  it('switches themePreset to custom when fine-grained tuning diverges and preserves preset when unchanged', () => {
    const jadeAppearance = {
      ...DEFAULT_APPEARANCE,
      ...resolvePresetPatch('jade'),
    };

    expect(resolveTunedAppearance(jadeAppearance, { glassBlur: 28 })).toMatchObject({
      glassBlur: 28,
      themePreset: 'jade',
    });

    expect(resolveTunedAppearance(jadeAppearance, { glassBlur: 10 })).toMatchObject({
      glassBlur: 10,
      themePreset: 'custom',
    });

    expect(resolveTunedAppearance(jadeAppearance, { widgetRadius: 'sharp' })).toMatchObject({
      widgetRadius: 'sharp',
      themePreset: 'custom',
    });

    expect(resolveTunedAppearance(jadeAppearance, { accentColor: 'rose' })).toMatchObject({
      accentColor: 'rose',
      themePreset: 'custom',
    });
  });
});
