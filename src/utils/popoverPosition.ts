export type PopoverPlacement =
  | 'bottom-start'
  | 'bottom-center'
  | 'bottom-end'
  | 'top-start'
  | 'top-center'
  | 'top-end';

export interface AnchorRectLike {
  top: number;
  bottom: number;
  left: number;
  right: number;
  width: number;
  height: number;
}

export interface PopoverSize {
  width: number;
  height: number;
}

export interface ViewportSize {
  width: number;
  height: number;
}

export interface ComputeAnchoredPositionOptions {
  placement?: PopoverPlacement;
  offset?: number;
  viewportPadding?: number;
}

export interface PopoverPosition {
  top: number;
  left: number;
}

export function clampCoordinate(value: number, min: number, max: number): number {
  if (max < min) return min;
  return Math.min(Math.max(value, min), max);
}

/**
 * Pure positioning helper that places a floating popover relative to its trigger rect,
 * flips vertically when overflowing the viewport with more room on the opposite side,
 * and clamps both axes inside the viewport padding.
 */
export function computeAnchoredPosition(
  anchorRect: AnchorRectLike,
  popoverSize: PopoverSize,
  viewport: ViewportSize,
  options: ComputeAnchoredPositionOptions = {},
): PopoverPosition {
  const { placement = 'bottom-end', offset = 6, viewportPadding = 12 } = options;
  const isTopPreferred = placement.startsWith('top');
  const isEndAligned = placement.endsWith('end');
  const isCenterAligned = placement.endsWith('center');

  const rawLeft = isEndAligned
    ? anchorRect.right - popoverSize.width
    : isCenterAligned
      ? anchorRect.left + (anchorRect.width - popoverSize.width) / 2
      : anchorRect.left;

  const maxLeft = viewport.width - viewportPadding - popoverSize.width;
  const left = clampCoordinate(rawLeft, viewportPadding, maxLeft);

  const belowTop = anchorRect.bottom + offset;
  const aboveTop = anchorRect.top - offset - popoverSize.height;

  const fitsBelow = belowTop + popoverSize.height <= viewport.height - viewportPadding;
  const fitsAbove = aboveTop >= viewportPadding;

  let rawTop: number;
  if (isTopPreferred) {
    if (fitsAbove) {
      rawTop = aboveTop;
    } else if (fitsBelow) {
      rawTop = belowTop;
    } else {
      const spaceAbove = anchorRect.top - viewportPadding;
      const spaceBelow = viewport.height - viewportPadding - anchorRect.bottom;
      rawTop = spaceBelow > spaceAbove ? belowTop : aboveTop;
    }
  } else {
    if (fitsBelow) {
      rawTop = belowTop;
    } else if (fitsAbove) {
      rawTop = aboveTop;
    } else {
      const spaceAbove = anchorRect.top - viewportPadding;
      const spaceBelow = viewport.height - viewportPadding - anchorRect.bottom;
      rawTop = spaceAbove > spaceBelow ? aboveTop : belowTop;
    }
  }

  const maxTop = viewport.height - viewportPadding - popoverSize.height;
  const top = clampCoordinate(rawTop, viewportPadding, maxTop);

  return {
    top: Math.round(top),
    left: Math.round(left),
  };
}
