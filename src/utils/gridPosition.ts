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

const LAYOUT_SELECTOR = '.layout';

function getLayoutRect(): DOMRect | null {
  const layoutElement = document.querySelector(LAYOUT_SELECTOR);
  return layoutElement ? layoutElement.getBoundingClientRect() : null;
}

/** Converts a client point into a grid cell using the same metrics as the rendered grid. */
export function getGridPositionFromClientPoint(
  clientX: number,
  clientY: number,
  metrics: GridMetrics,
): GridCoordinates {
  const rect = getLayoutRect();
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
): GridCellRect | null {
  const rect = getLayoutRect();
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
