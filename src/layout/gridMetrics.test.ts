import { describe, expect, it } from 'vitest';
import { computeGridMetrics } from './gridMetrics';

describe('computeGridMetrics', () => {
  it('G-01 computes exact 16-column metrics', () => {
    expect(computeGridMetrics(1920, 1080, 'md')).toEqual({
      S: 91,
      gap: 24,
      width: 1816,
      height: 896,
      top: 88,
      iconPx: 56,
      labelPx: 12.5,
    });
    expect(computeGridMetrics(1280, 720, 'md')).toEqual({
      S: 56,
      gap: 15,
      width: 1121,
      height: 553,
      top: 88,
      iconPx: 35,
      labelPx: 12.5,
    });
    expect(computeGridMetrics(2560, 1440, 'lg')).toEqual({
      S: 123,
      gap: 32,
      width: 2448,
      height: 1208,
      top: 93,
      iconPx: 91,
      labelPx: 13.5,
    });
    expect(computeGridMetrics(3840, 2160, 'md')).toMatchObject({ S: 160, gap: 40 });
  });

  it('G-01 图标大小 only scales the icon at a fixed viewport', () => {
    const sm = computeGridMetrics(1920, 1080, 'sm');
    const md = computeGridMetrics(1920, 1080, 'md');
    const lg = computeGridMetrics(1920, 1080, 'lg');

    expect(sm.S).toBe(91);
    expect(md.S).toBe(sm.S);
    expect(lg.S).toBe(sm.S);
    expect(sm.iconPx).toBe(46);
    expect(md.iconPx).toBe(56);
    expect(lg.iconPx).toBe(67);
    expect(sm.iconPx).toBeLessThan(md.iconPx);
    expect(md.iconPx).toBeLessThan(lg.iconPx);
  });
});
