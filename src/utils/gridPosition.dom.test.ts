// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { computeGridMetrics } from '../layout/gridMetrics';
import {
  areFolderExtractPreviewsEqual,
  getGridCellRectFromCoordinates,
  getGridPositionFromClientPoint,
  isPointInsideAnyRect,
  type FolderExtractPreviewState,
} from './gridPosition';

describe('gridPosition helpers', () => {
  afterEach(() => {
    document.body.innerHTML = '';
    vi.restoreAllMocks();
  });

  it('uses pre-measured layoutRect without querying the DOM', () => {
    const metrics = computeGridMetrics(1920, 1080, 'md');
    const querySpy = vi.spyOn(document, 'querySelector');
    const preMeasured = { left: 100, top: 88 };

    const stride = metrics.S + metrics.gap;
    const pos = getGridPositionFromClientPoint(
      100 + stride * 2 + 10,
      88 + stride * 1 + 10,
      metrics,
      preMeasured,
    );
    const rect = getGridCellRectFromCoordinates(pos, metrics, preMeasured);

    expect(pos).toEqual({ x: 2, y: 1 });
    expect(rect).toEqual({
      left: 100 + stride * 2,
      top: 88 + stride * 1,
      width: metrics.S,
      height: metrics.S,
    });
    expect(querySpy).not.toHaveBeenCalled();
  });

  it('skips DOM lookup when layoutRect is explicitly null', () => {
    const metrics = computeGridMetrics(1920, 1080, 'md');
    const querySpy = vi.spyOn(document, 'querySelector');

    expect(getGridPositionFromClientPoint(200, 200, metrics, null)).toEqual({ x: 0, y: 0 });
    expect(getGridCellRectFromCoordinates({ x: 1, y: 1 }, metrics, null)).toBeNull();
    expect(querySpy).not.toHaveBeenCalled();
  });

  it('falls back to querying .layout when layoutRect is omitted', () => {
    const metrics = computeGridMetrics(1920, 1080, 'md');
    const layoutEl = document.createElement('div');
    layoutEl.className = 'layout';
    vi.spyOn(layoutEl, 'getBoundingClientRect').mockReturnValue({
      left: 50,
      top: 88,
      right: 1866,
      bottom: 984,
      width: 1816,
      height: 896,
      x: 50,
      y: 88,
      toJSON: () => ({}),
    });
    document.body.appendChild(layoutEl);

    const stride = metrics.S + metrics.gap;
    const pos = getGridPositionFromClientPoint(50 + stride + 5, 88 + 5, metrics);
    const rect = getGridCellRectFromCoordinates(pos, metrics);

    expect(pos).toEqual({ x: 1, y: 0 });
    expect(rect).toEqual({
      left: 50 + stride,
      top: 88,
      width: metrics.S,
      height: metrics.S,
    });
  });

  it('hit-tests cached widget bounding boxes accurately', () => {
    const rects = [
      { left: 10, right: 110, top: 20, bottom: 120 },
      { left: 200, right: 300, top: 20, bottom: 120 },
    ];

    expect(isPointInsideAnyRect(50, 50, rects)).toBe(true);
    expect(isPointInsideAnyRect(10, 20, rects)).toBe(true);
    expect(isPointInsideAnyRect(150, 50, rects)).toBe(false);
    expect(isPointInsideAnyRect(250, 120, rects)).toBe(true);
  });

  it('compares folder extract preview states by mode, coordinates, and rect values', () => {
    const validA: FolderExtractPreviewState = {
      mode: 'valid',
      position: { x: 2, y: 3 },
      rect: { left: 200, top: 300, width: 80, height: 80 },
    };
    const validSame: FolderExtractPreviewState = {
      mode: 'valid',
      position: { x: 2, y: 3 },
      rect: { left: 200, top: 300, width: 80, height: 80 },
    };
    const validDiffCell: FolderExtractPreviewState = {
      mode: 'valid',
      position: { x: 3, y: 3 },
      rect: { left: 296, top: 300, width: 80, height: 80 },
    };
    const invalidA: FolderExtractPreviewState = { mode: 'invalid', left: 116, top: 84 };
    const invalidSame: FolderExtractPreviewState = { mode: 'invalid', left: 116, top: 84 };
    const invalidMoved: FolderExtractPreviewState = { mode: 'invalid', left: 120, top: 84 };

    expect(areFolderExtractPreviewsEqual(null, null)).toBe(true);
    expect(areFolderExtractPreviewsEqual(validA, validSame)).toBe(true);
    expect(areFolderExtractPreviewsEqual(validA, validDiffCell)).toBe(false);
    expect(areFolderExtractPreviewsEqual(invalidA, invalidSame)).toBe(true);
    expect(areFolderExtractPreviewsEqual(invalidA, invalidMoved)).toBe(false);
    expect(areFolderExtractPreviewsEqual(validA, invalidA)).toBe(false);
    expect(areFolderExtractPreviewsEqual(validA, null)).toBe(false);
  });
});
