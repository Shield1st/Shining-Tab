import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SUBMENU_GAP,
  DEFAULT_VIEWPORT_MARGIN,
  clampMenuPosition,
  computeSubmenuPosition,
} from './contextMenuPosition';

describe('clampMenuPosition', () => {
  it('keeps coordinates unchanged when menu fits comfortably inside the viewport', () => {
    expect(
      clampMenuPosition({
        anchor: { x: 200, y: 150 },
        menuSize: { width: 224, height: 328 },
        viewport: { width: 1280, height: 800 },
      }),
    ).toEqual({ x: 200, y: 150 });
  });

  it('clamps right and bottom edges with 8px margin at 1280x800', () => {
    expect(
      clampMenuPosition({
        anchor: { x: 1200, y: 750 },
        menuSize: { width: 224, height: 328 },
        viewport: { width: 1280, height: 800 },
      }),
    ).toEqual({
      x: 1280 - 224 - DEFAULT_VIEWPORT_MARGIN,
      y: 800 - 328 - DEFAULT_VIEWPORT_MARGIN,
    });
  });

  it('clamps top and left edges to at least the viewport margin', () => {
    expect(
      clampMenuPosition({
        anchor: { x: -20, y: 2 },
        menuSize: { width: 200, height: 240 },
        viewport: { width: 1280, height: 800 },
      }),
    ).toEqual({ x: DEFAULT_VIEWPORT_MARGIN, y: DEFAULT_VIEWPORT_MARGIN });
  });

  it('clamps to margin (8px) when menu exceeds viewport dimensions', () => {
    expect(
      clampMenuPosition({
        anchor: { x: 180, y: 250 },
        menuSize: { width: 320, height: 420 },
        viewport: { width: 280, height: 360 },
      }),
    ).toEqual({ x: DEFAULT_VIEWPORT_MARGIN, y: DEFAULT_VIEWPORT_MARGIN });
  });
});

describe('computeSubmenuPosition', () => {
  it('opens to the right when sufficient rightward space exists', () => {
    const placement = computeSubmenuPosition({
      parentMenuRect: { left: 200, top: 100, right: 424, bottom: 428, width: 224, height: 328 },
      triggerRect: { left: 200, top: 140, right: 424, bottom: 176, width: 224, height: 36 },
      submenuSize: { width: 192, height: 120 },
      viewport: { width: 1280, height: 800 },
    });

    expect(placement.side).toBe('right');
    expect(placement.left).toBe(424 + DEFAULT_SUBMENU_GAP);
    expect(placement.top).toBe(134);
    expect(placement.offsetLeft).toBe(424 + DEFAULT_SUBMENU_GAP - 200);
    expect(placement.offsetTop).toBe(-6);
  });

  it('flips to the left when rightward space is smaller than submenu width plus margin', () => {
    const placement = computeSubmenuPosition({
      parentMenuRect: { left: 1048, top: 464, right: 1272, bottom: 792, width: 224, height: 328 },
      triggerRect: { left: 1048, top: 506, right: 1272, bottom: 542, width: 224, height: 36 },
      submenuSize: { width: 192, height: 120 },
      viewport: { width: 1280, height: 800 },
    });

    expect(placement.side).toBe('left');
    expect(placement.left).toBe(1048 - DEFAULT_SUBMENU_GAP - 192);
    expect(placement.left).toBeGreaterThanOrEqual(DEFAULT_VIEWPORT_MARGIN);
    expect(placement.left + 192).toBeLessThanOrEqual(1280 - DEFAULT_VIEWPORT_MARGIN);
    expect(placement.top).toBe(500);
  });

  it('clamps vertical position inside viewport when submenu would overflow the bottom', () => {
    const placement = computeSubmenuPosition({
      parentMenuRect: { left: 1048, top: 640, right: 1272, bottom: 792, width: 224, height: 152 },
      triggerRect: { left: 1048, top: 720, right: 1272, bottom: 756, width: 224, height: 36 },
      submenuSize: { width: 208, height: 160 },
      viewport: { width: 1280, height: 800 },
    });

    expect(placement.side).toBe('left');
    expect(placement.top).toBe(800 - 160 - DEFAULT_VIEWPORT_MARGIN);
    expect(placement.top + 160).toBeLessThanOrEqual(800 - DEFAULT_VIEWPORT_MARGIN);
    expect(placement.offsetTop).toBe(placement.top - 720);
  });

  it('clamps horizontally inside narrow viewports where neither side fits completely', () => {
    const placement = computeSubmenuPosition({
      parentMenuRect: { left: 80, top: 100, right: 300, bottom: 400, width: 220, height: 300 },
      triggerRect: { left: 80, top: 140, right: 300, bottom: 176, width: 220, height: 36 },
      submenuSize: { width: 208, height: 120 },
      viewport: { width: 360, height: 600 },
    });

    expect(placement.left).toBeGreaterThanOrEqual(DEFAULT_VIEWPORT_MARGIN);
    expect(placement.left + 208).toBeLessThanOrEqual(360 - DEFAULT_VIEWPORT_MARGIN);
  });
});
