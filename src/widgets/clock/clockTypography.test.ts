import { describe, expect, it } from 'vitest';
import {
  CLOCK_FONT_STYLE_OPTIONS,
  CLOCK_FONT_WEIGHT_OPTIONS,
  DEFAULT_CLOCK_FONT_FAMILY,
  DEFAULT_CLOCK_FONT_WEIGHT,
  clockTypographyVars,
  resolveClockTypography,
} from './clockTypography';

describe('clockTypography', () => {
  it('defines 4 offline local font styles and 3 numeric font weights', () => {
    expect(CLOCK_FONT_STYLE_OPTIONS.map((o) => [o.id, o.name])).toEqual([
      ['sans', '现代'],
      ['serif', '衬线'],
      ['mono', '等宽'],
      ['rounded', '圆润'],
    ]);
    expect(CLOCK_FONT_WEIGHT_OPTIONS.map((o) => [o.id, o.name, o.fontWeight])).toEqual([
      ['thin', '纤细', 250],
      ['regular', '常规', 400],
      ['bold', '醒目', 600],
    ]);

    for (const option of CLOCK_FONT_STYLE_OPTIONS) {
      expect(option.fontFamily).not.toMatch(/https?:\/\//i);
    }
  });

  it('resolves defaults and each style/weight combination cleanly', () => {
    expect(resolveClockTypography()).toEqual({
      fontFamily: DEFAULT_CLOCK_FONT_FAMILY,
      fontWeight: DEFAULT_CLOCK_FONT_WEIGHT,
    });

    expect(resolveClockTypography({ fontStyle: 'serif', fontWeight: 'bold' })).toEqual({
      fontFamily: CLOCK_FONT_STYLE_OPTIONS[1].fontFamily,
      fontWeight: 600,
    });

    expect(resolveClockTypography({ fontStyle: 'mono', fontWeight: 'regular' })).toEqual({
      fontFamily: CLOCK_FONT_STYLE_OPTIONS[2].fontFamily,
      fontWeight: 400,
    });

    expect(resolveClockTypography({ fontStyle: 'rounded', fontWeight: 'thin' })).toEqual({
      fontFamily: CLOCK_FONT_STYLE_OPTIONS[3].fontFamily,
      fontWeight: 250,
    });
  });

  it('builds CSS custom property style vars from settings', () => {
    const vars = clockTypographyVars({ fontStyle: 'mono', fontWeight: 'bold' }) as Record<
      string,
      string
    >;
    expect(vars['--clock-font-family']).toBe(CLOCK_FONT_STYLE_OPTIONS[2].fontFamily);
    expect(vars['--clock-font-weight']).toBe('600');
  });
});
