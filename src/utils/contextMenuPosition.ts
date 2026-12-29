export interface Point {
  x: number;
  y: number;
}

export interface Size {
  width: number;
  height: number;
}

export interface Rect {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
}

export interface ClampMenuPositionInput {
  anchor: Point;
  menuSize: Size;
  viewport: Size;
  margin?: number;
}

export interface ComputeSubmenuPositionInput {
  parentMenuRect: Rect;
  triggerRect: Rect;
  submenuSize: Size;
  viewport: Size;
  margin?: number;
  gap?: number;
  verticalOffset?: number;
}

export interface SubmenuPlacement {
  side: 'right' | 'left';
  left: number;
  top: number;
  offsetLeft: number;
  offsetTop: number;
}

export const DEFAULT_VIEWPORT_MARGIN = 8;
export const DEFAULT_SUBMENU_GAP = 8;
export const DEFAULT_SUBMENU_VERTICAL_OFFSET = -6;

function clampCoordinate(value: number, size: number, viewportSize: number, margin: number): number {
  const max = viewportSize - size - margin;
  if (max <= margin) {
    return margin;
  }
  return Math.min(Math.max(value, margin), max);
}

/**
 * Clamps a root context menu's top-left corner so its measured box stays within
 * [margin, viewport - size - margin], falling back to `margin` when oversized.
 */
export function clampMenuPosition({
  anchor,
  menuSize,
  viewport,
  margin = DEFAULT_VIEWPORT_MARGIN,
}: ClampMenuPositionInput): Point {
  return {
    x: clampCoordinate(anchor.x, menuSize.width, viewport.width, margin),
    y: clampCoordinate(anchor.y, menuSize.height, viewport.height, margin),
  };
}

/**
 * Computes submenu side ('right' or 'left') and clamped coordinates relative to both
 * the viewport (`left`, `top`) and the trigger container (`offsetLeft`, `offsetTop`).
 */
export function computeSubmenuPosition({
  parentMenuRect,
  triggerRect,
  submenuSize,
  viewport,
  margin = DEFAULT_VIEWPORT_MARGIN,
  gap = DEFAULT_SUBMENU_GAP,
  verticalOffset = DEFAULT_SUBMENU_VERTICAL_OFFSET,
}: ComputeSubmenuPositionInput): SubmenuPlacement {
  const rightSpace = viewport.width - parentMenuRect.right - margin;
  const leftSpace = parentMenuRect.left - margin;
  const requiredWidth = submenuSize.width + gap;

  let side: 'right' | 'left';
  if (rightSpace >= requiredWidth) {
    side = 'right';
  } else if (leftSpace >= requiredWidth) {
    side = 'left';
  } else {
    side = leftSpace > rightSpace ? 'left' : 'right';
  }

  const rawLeft =
    side === 'right'
      ? parentMenuRect.right + gap
      : parentMenuRect.left - gap - submenuSize.width;
  const left = clampCoordinate(rawLeft, submenuSize.width, viewport.width, margin);

  const rawTop = triggerRect.top + verticalOffset;
  const top = clampCoordinate(rawTop, submenuSize.height, viewport.height, margin);

  return {
    side,
    left,
    top,
    offsetLeft: left - triggerRect.left,
    offsetTop: top - triggerRect.top,
  };
}
