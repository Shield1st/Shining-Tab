import { describe, expect, it } from 'vitest';
import { computeAnchoredPosition } from './popoverPosition';

describe('computeAnchoredPosition', () => {
  const viewport = { width: 1280, height: 800 };

  it('centers horizontally for bottom-center and top-center placements', () => {
    const anchor = { top: 400, bottom: 440, left: 540, right: 740, width: 200, height: 40 };
    const popover = { width: 308, height: 260 };

    const below = computeAnchoredPosition(anchor, popover, viewport, {
      placement: 'bottom-center',
      offset: 12,
      viewportPadding: 12,
    });
    expect(below).toEqual({ top: 452, left: 486 });

    const above = computeAnchoredPosition(anchor, popover, viewport, {
      placement: 'top-center',
      offset: 12,
      viewportPadding: 12,
    });
    expect(above).toEqual({ top: 128, left: 486 });
  });

  it('clamps centered placements inside narrow viewports and near edges', () => {
    const nearLeft = computeAnchoredPosition(
      { top: 100, bottom: 136, left: 20, right: 120, width: 100, height: 36 },
      { width: 308, height: 200 },
      viewport,
      { placement: 'bottom-center', offset: 12, viewportPadding: 12 },
    );
    expect(nearLeft.left).toBe(12);

    const nearRight = computeAnchoredPosition(
      { top: 100, bottom: 136, left: 1160, right: 1260, width: 100, height: 36 },
      { width: 308, height: 200 },
      viewport,
      { placement: 'bottom-center', offset: 12, viewportPadding: 12 },
    );
    expect(nearRight.left).toBe(1280 - 12 - 308);

    const narrowViewport = computeAnchoredPosition(
      { top: 20, bottom: 56, left: 100, right: 220, width: 120, height: 36 },
      { width: 308, height: 200 },
      { width: 320, height: 600 },
      { placement: 'bottom-center', offset: 12, viewportPadding: 12 },
    );
    expect(narrowViewport.left).toBe(12);
  });

  it('flips top-center downward and bottom-center upward when overflowing vertically', () => {
    const flippedDown = computeAnchoredPosition(
      { top: 24, bottom: 60, left: 540, right: 740, width: 200, height: 36 },
      { width: 308, height: 260 },
      viewport,
      { placement: 'top-center', offset: 12, viewportPadding: 12 },
    );
    expect(flippedDown).toEqual({ top: 72, left: 486 });

    const flippedUp = computeAnchoredPosition(
      { top: 720, bottom: 756, left: 540, right: 740, width: 200, height: 36 },
      { width: 308, height: 260 },
      viewport,
      { placement: 'bottom-center', offset: 12, viewportPadding: 12 },
    );
    expect(flippedUp).toEqual({ top: 448, left: 486 });
  });

  it('clamps vertically inside short viewports when neither side fits fully', () => {
    const shortViewport = { width: 1024, height: 300 };
    const pos = computeAnchoredPosition(
      { top: 140, bottom: 176, left: 400, right: 600, width: 200, height: 36 },
      { width: 308, height: 260 },
      shortViewport,
      { placement: 'top-center', offset: 12, viewportPadding: 12 },
    );
    expect(pos.top).toBeGreaterThanOrEqual(12);
    expect(pos.top + 260).toBeLessThanOrEqual(shortViewport.height - 12);
  });
});
