import { GRID_COLS } from '../layout/placement';
import type { GridMetrics } from '../layout/gridMetrics';

export interface GridCoordinates {
  x: number;
  y: number;
}

export interface GridCellRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface LayoutRect {
  left: number;
  top: number;
}

export interface ClientRectBounds {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

export type FolderExtractPreviewState =
  | {
      mode: 'valid';
      rect: GridCellRect;
      position: GridCoordinates;
    }
  | {
      mode: 'invalid';
      left: number;
      top: number;
    }
  | null;

const LAYOUT_SELECTOR = '.layout';

export function getLayoutRect(): DOMRect | null {
  const layoutElement = document.querySelector(LAYOUT_SELECTOR);
  return layoutElement ? layoutElement.getBoundingClientRect() : null;
}

export function isPointInsideAnyRect(
  clientX: number,
  clientY: number,
  rects: readonly ClientRectBounds[],
): boolean {
  return rects.some(
    (rect) =>
      clientX >= rect.left &&
      clientX <= rect.right &&
      clientY >= rect.top &&
      clientY <= rect.bottom,
  );
}

export function areFolderExtractPreviewsEqual(
  previous: FolderExtractPreviewState,
  next: FolderExtractPreviewState,
): boolean {
  if (previous === next) {
    return true;
  }
  if (!previous || !next || previous.mode !== next.mode) {
    return false;
  }
  if (previous.mode === 'invalid' && next.mode === 'invalid') {
    return previous.left === next.left && previous.top === next.top;
  }
  if (previous.mode === 'valid' && next.mode === 'valid') {
    return (
      previous.position.x === next.position.x &&
      previous.position.y === next.position.y &&
      previous.rect.left === next.rect.left &&
      previous.rect.top === next.rect.top &&
      previous.rect.width === next.rect.width &&
      previous.rect.height === next.rect.height
    );
  }
  return false;
}

/** Converts a client point into a grid cell using the same metrics as the rendered grid. */
export function getGridPositionFromClientPoint(
  clientX: number,
  clientY: number,
  metrics: GridMetrics,
  layoutRect?: LayoutRect | null,
): GridCoordinates {
  const rect = layoutRect === undefined ? getLayoutRect() : layoutRect;
  if (!rect) {
    return { x: 0, y: 0 };
  }

  const stride = metrics.S + metrics.gap;
  const x = Math.max(0, Math.min(Math.floor((clientX - rect.left) / stride), GRID_COLS - 1));
  const y = Math.max(0, Math.floor((clientY - rect.top) / stride));

  return { x, y };
}

/** Cell rectangle in client coordinates (1×1 cell edge = metrics.S). */
export function getGridCellRectFromCoordinates(
  coordinates: GridCoordinates,
  metrics: GridMetrics,
  layoutRect?: LayoutRect | null,
): GridCellRect | null {
  const rect = layoutRect === undefined ? getLayoutRect() : layoutRect;
  if (!rect) {
    return null;
  }

  const stride = metrics.S + metrics.gap;
  const x = Math.max(0, Math.min(coordinates.x, GRID_COLS - 1));
  const y = Math.max(0, coordinates.y);

  return {
    left: rect.left + x * stride,
    top: rect.top + y * stride,
    width: metrics.S,
    height: metrics.S,
  };
}
