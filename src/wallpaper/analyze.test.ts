import { describe, expect, it } from 'vitest';
import { computeColorStats } from './analyze';

const pixels = (
  width: number,
  height: number,
  color: (x: number, y: number) => [number, number, number],
): Uint8ClampedArray => {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const [r, g, b] = color(x, y);
      const index = (y * width + x) * 4;
      data[index] = r;
      data[index + 1] = g;
      data[index + 2] = b;
      data[index + 3] = 255;
    }
  }
  return data;
};

describe('computeColorStats', () => {
  it('reports a pure white image as #ffffff with luma 1', () => {
    const stats = computeColorStats(pixels(4, 4, () => [255, 255, 255]), 4, 4);
    expect(stats.avgColor).toBe('#ffffff');
    expect(stats.lumaCenter).toBeCloseTo(1, 10);
  });

  it('reports a pure black image as #000000 with luma 0', () => {
    const stats = computeColorStats(pixels(4, 4, () => [0, 0, 0]), 4, 4);
    expect(stats.avgColor).toBe('#000000');
    expect(stats.lumaCenter).toBe(0);
  });

  it('averages the center region only for lumaCenter', () => {
    const data = pixels(64, 36, (_x, y) => (y < 18 ? [255, 255, 255] : [0, 0, 0]));
    const stats = computeColorStats(data, 64, 36);
    expect(stats.lumaCenter).toBeCloseTo(0.5, 10);
    expect(stats.avgColor).toBe('#808080');
  });

  it('ignores the outer margin when computing lumaCenter', () => {
    // White frame, black center: full-image average is bright, center region is black.
    const data = pixels(20, 20, (x, y) =>
      x < 2 || x >= 18 || y < 2 || y >= 18 ? [255, 255, 255] : [0, 0, 0],
    );
    const stats = computeColorStats(data, 20, 20);
    expect(stats.lumaCenter).toBe(0);
    expect(stats.avgColor).not.toBe('#000000');
  });

  it('rejects pixel buffers that are too short', () => {
    expect(() => computeColorStats(new Uint8ClampedArray(4), 2, 2)).toThrow('像素数据长度不匹配');
  });
});
