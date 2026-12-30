import { describe, expect, it } from 'vitest';
import { resolveTone } from './tone';

describe('resolveTone', () => {
  it('L-01 auto picks dark text on bright walls and light text after dimming', () => {
    expect(
      resolveTone({ labelStyle: 'auto', source: 'bing', lumaCenter: 0.8, dim: 0 }),
    ).toEqual({ tone: 'dark', pill: false, isDark: false });

    expect(
      resolveTone({ labelStyle: 'auto', source: 'bing', lumaCenter: 0.2, dim: 0 }),
    ).toEqual({ tone: 'light', pill: false, isDark: true });

    expect(
      resolveTone({ labelStyle: 'auto', source: 'bing', lumaCenter: 0.8, dim: 40 }),
    ).toEqual({ tone: 'light', pill: false, isDark: true });
  });

  it('L-01 auto treats a missing lumaCenter as 0.4', () => {
    expect(resolveTone({ labelStyle: 'auto', source: 'wallhaven', dim: 0 }).tone).toBe('light');
  });

  it('L-02 manual light/dark override the wallpaper', () => {
    expect(
      resolveTone({ labelStyle: 'light', source: 'bing', lumaCenter: 0.95, dim: 0 }),
    ).toEqual({ tone: 'light', pill: false, isDark: true });

    expect(
      resolveTone({ labelStyle: 'dark', source: 'bing', lumaCenter: 0.05, dim: 0 }),
    ).toEqual({ tone: 'dark', pill: false, isDark: false });
  });

  it('L-02 pill resolves page tone adaptively while keeping pill backdrop enabled', () => {
    expect(
      resolveTone({ labelStyle: 'pill', source: 'bing', lumaCenter: 0.99, dim: 0 }),
    ).toEqual({ tone: 'dark', pill: true, isDark: false });

    expect(
      resolveTone({ labelStyle: 'pill', source: 'bing', lumaCenter: 0.8, dim: 40 }),
    ).toEqual({ tone: 'light', pill: true, isDark: true });

    expect(
      resolveTone({ labelStyle: 'pill', source: 'bing', lumaCenter: 0.58, dim: 0 }),
    ).toEqual({ tone: 'light', pill: true, isDark: true });

    expect(
      resolveTone({ labelStyle: 'pill', source: 'bing', lumaCenter: 0.2, dim: 0 }),
    ).toEqual({ tone: 'light', pill: true, isDark: true });

    expect(
      resolveTone({ labelStyle: 'pill', source: 'wallhaven', dim: 0 }),
    ).toEqual({ tone: 'light', pill: true, isDark: true });

    expect(
      resolveTone({ labelStyle: 'pill', source: 'color', colorTone: 'dark', dim: 40 }),
    ).toEqual({ tone: 'dark', pill: true, isDark: false });

    expect(
      resolveTone({ labelStyle: 'pill', source: 'color', colorTone: 'light', dim: 0 }),
    ).toEqual({ tone: 'light', pill: true, isDark: true });
  });

  it('L-02 color source uses the preset tone instead of luma', () => {
    expect(
      resolveTone({ labelStyle: 'auto', source: 'color', colorTone: 'dark', dim: 40 }).tone,
    ).toBe('dark');
    expect(resolveTone({ labelStyle: 'auto', source: 'color', colorTone: 'light', dim: 0 }).tone).toBe(
      'light',
    );
  });
});
