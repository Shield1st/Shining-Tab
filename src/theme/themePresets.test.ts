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
      expect(light.glassBgElevated).toBe(preset.glassBgElevated.light);
      expect(dark.glassBgElevated).toBe(preset.glassBgElevated.dark);
      expect(light.glassBgElevated).not.toBe(dark.glassBgElevated);
      expect(light.glassBorder).toBe(preset.glassBorder.light);
      expect(dark.glassBorder).toBe(preset.glassBorder.dark);
      expect(light.glassBorder).not.toBe(dark.glassBorder);
      expect(light.glassBlur).toBe(`${preset.glassBlur}px`);
      expect(dark.glassBlur).toBe(`${preset.glassBlur}px`);
      expect(light.accent).toBe(dark.accent);
      expect(light.accentSoft).not.toBe(dark.accentSoft);
    }
  });

  it('clamps glassBlur and falls back to aurora glass surface when themePreset is custom without basePreset', () => {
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
      glassBgElevated: THEME_PRESETS[0].glassBgElevated.dark,
      glassBlur: '32px',
      glassBorder: THEME_PRESETS[0].glassBorder.dark,
      widgetRadius: '16px',
      accent: '#f43f5e',
      accentSoft: 'rgba(244, 63, 94, 0.24)',
    });
  });

  it('preserves basePreset glass surface tokens when tuning blur, radius, or accent on a curated preset', () => {
    const jadePreset = THEME_PRESETS.find((preset) => preset.id === 'jade')!;
    const jadeAppearance = {
      ...DEFAULT_APPEARANCE,
      ...resolvePresetPatch('jade'),
    };
    expect(jadeAppearance.basePreset).toBe('jade');

    const blurTunedPatch = resolveTunedAppearance(jadeAppearance, { glassBlur: 27 });
    expect(blurTunedPatch).toMatchObject({
      glassBlur: 27,
      themePreset: 'custom',
      basePreset: 'jade',
    });

    const blurTunedAppearance = { ...jadeAppearance, ...blurTunedPatch };
    const lightTokens = resolveThemeTokens(blurTunedAppearance, false);
    const darkTokens = resolveThemeTokens(blurTunedAppearance, true);

    expect(lightTokens.glassBg).toBe('rgba(236, 246, 242, 0.72)');
    expect(lightTokens.glassBgElevated).toBe(jadePreset.glassBgElevated.light);
    expect(lightTokens.glassBorder).toBe(jadePreset.glassBorder.light);
    expect(lightTokens.glassBlur).toBe('27px');
    expect(darkTokens.glassBg).toBe(jadePreset.glassBg.dark);

    // Tuning back to the base preset's exact values restores themePreset to 'jade'.
    const restoredPatch = resolveTunedAppearance(blurTunedAppearance, { glassBlur: 28 });
    expect(restoredPatch).toMatchObject({
      glassBlur: 28,
      themePreset: 'jade',
      basePreset: 'jade',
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
      basePreset: 'jade',
    });

    expect(resolveTunedAppearance(jadeAppearance, { glassBlur: 10 })).toMatchObject({
      glassBlur: 10,
      themePreset: 'custom',
      basePreset: 'jade',
    });

    expect(resolveTunedAppearance(jadeAppearance, { widgetRadius: 'sharp' })).toMatchObject({
      widgetRadius: 'sharp',
      themePreset: 'custom',
      basePreset: 'jade',
    });

    expect(resolveTunedAppearance(jadeAppearance, { accentColor: 'rose' })).toMatchObject({
      accentColor: 'rose',
      themePreset: 'custom',
      basePreset: 'jade',
    });
  });
});
