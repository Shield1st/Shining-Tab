import { useMemo, useSyncExternalStore } from 'react';
import { GRID_COLS, GRID_ROWS } from './placement';
import { useLayoutStore } from '../store/layoutStore';
import type { IconSize } from '../store/migrations';

export interface GridMetrics {
  /** Cell edge (square cell), px. */
  S: number;
  /** Gap between cells, px. */
  gap: number;
  /** Grid width, px. */
  width: number;
  /** Height of all GRID_ROWS rows, px. */
  height: number;
  /** Distance from the viewport top to the grid top, px. */
  top: number;
  /** Shortcut / folder icon edge inside a cell, px. */
  iconPx: number;
  /** Shortcut label font size, px. */
  labelPx: number;
}

/** Cell edge bounds (px). */
export const MIN_CELL = 44;
export const MAX_CELL = 160;
/** gap = 0.26 × cell, clamped to [12, 40] px. */
const GAP_RATIO = 0.26;
/** Horizontal / vertical space reserved outside the grid (page margins, header, page dots). */
const RESERVED_X = 96;
const RESERVED_Y = 168;

/**
 * 图标大小 only scales the shortcut icon inside its cell (DESIGN §10.1, revised 2026-11-17):
 * the cell itself always follows the viewport, so 小/中/大 differ visibly at every window size.
 */
export const ICON_RATIO: Record<IconSize, number> = { sm: 0.5, md: 0.62, lg: 0.74 };
export const LABEL_PX: Record<IconSize, number> = { sm: 12, md: 12.5, lg: 13.5 };

/**
 * DESIGN §10.1 (revised): GRID_COLS × GRID_ROWS square cells sized to fill the viewport
 * (width and height both fit), centred horizontally.
 */
export function computeGridMetrics(vw: number, vh: number, iconSize: IconSize = 'md'): GridMetrics {
  const byWidth = (vw - RESERVED_X) / (GRID_COLS + (GRID_COLS - 1) * GAP_RATIO);
  const byHeight = (vh - RESERVED_Y) / (GRID_ROWS + (GRID_ROWS - 1) * GAP_RATIO);
  const S = Math.min(MAX_CELL, Math.max(MIN_CELL, Math.floor(Math.min(byWidth, byHeight))));
  const gap = Math.min(40, Math.max(12, Math.round(S * GAP_RATIO)));

  const width = GRID_COLS * S + (GRID_COLS - 1) * gap;
  const height = GRID_ROWS * S + (GRID_ROWS - 1) * gap;

  return {
    S,
    gap,
    width,
    height,
    top: Math.max(88, Math.round((vh - height) * 0.4)),
    iconPx: Math.round(S * (ICON_RATIO[iconSize] ?? ICON_RATIO.md)),
    labelPx: LABEL_PX[iconSize] ?? LABEL_PX.md,
  };
}

interface ViewportSize {
  vw: number;
  vh: number;
}

const DEFAULT_VIEWPORT: ViewportSize = { vw: 1280, vh: 720 };

const viewportListeners = new Set<() => void>();
let viewportFrame: number | null = null;
let viewportSnapshot: ViewportSize =
  typeof window !== 'undefined'
    ? { vw: window.innerWidth, vh: window.innerHeight }
    : DEFAULT_VIEWPORT;

function syncViewportSnapshot(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  if (vw === viewportSnapshot.vw && vh === viewportSnapshot.vh) {
    return false;
  }
  viewportSnapshot = { vw, vh };
  return true;
}

function flushViewportResize(): void {
  viewportFrame = null;
  if (!syncViewportSnapshot()) {
    return;
  }
  for (const listener of viewportListeners) {
    listener();
  }
}

function scheduleViewportResize(): void {
  if (viewportFrame !== null || typeof window === 'undefined') {
    return;
  }
  viewportFrame = window.requestAnimationFrame(flushViewportResize);
}

function subscribeViewport(listener: () => void): () => void {
  if (typeof window === 'undefined') {
    return () => {};
  }

  viewportListeners.add(listener);
  if (viewportListeners.size === 1) {
    syncViewportSnapshot();
    window.addEventListener('resize', scheduleViewportResize);
  }

  return () => {
    viewportListeners.delete(listener);
    if (viewportListeners.size === 0) {
      window.removeEventListener('resize', scheduleViewportResize);
      if (viewportFrame !== null) {
        window.cancelAnimationFrame(viewportFrame);
        viewportFrame = null;
      }
    }
  };
}

function getViewportSnapshot(): ViewportSize {
  if (typeof window === 'undefined') {
    return DEFAULT_VIEWPORT;
  }
  if (viewportListeners.size === 0) {
    syncViewportSnapshot();
  }
  return viewportSnapshot;
}

function getServerViewportSnapshot(): ViewportSize {
  return DEFAULT_VIEWPORT;
}

/** Current grid metrics; recomputes on resize (shared rAF-throttled listener) and icon size changes. */
export function useGridMetrics(): GridMetrics {
  const iconSize = useLayoutStore((state) => state.appearance.iconSize);
  const viewport = useSyncExternalStore(
    subscribeViewport,
    getViewportSnapshot,
    getServerViewportSnapshot,
  );

  return useMemo(
    () => computeGridMetrics(viewport.vw, viewport.vh, iconSize),
    [viewport.vw, viewport.vh, iconSize],
  );
}
