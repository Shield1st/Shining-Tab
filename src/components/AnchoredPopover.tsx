import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEventHandler,
  type MouseEventHandler,
  type ReactNode,
  type RefObject,
} from 'react';
import { createPortal } from 'react-dom';
import {
  OVERLAY_Z_INDEX,
  Z_INDEX,
  useOverlayEscape,
  type OverlayLayer,
} from '../utils/overlayGuard';
import {
  clampCoordinate,
  computeAnchoredPosition,
  type PopoverPlacement,
  type PopoverPosition,
  type PopoverSize,
  type ViewportSize,
} from '../utils/popoverPosition';

export interface AnchoredPopoverProps {
  open: boolean;
  anchorRef?: RefObject<HTMLElement | null>;
  onClose: () => void;
  onEscape?: () => boolean | void;
  layer?: OverlayLayer;
  placement?: PopoverPlacement;
  offset?: number;
  viewportPadding?: number;
  matchAnchorWidth?: boolean;
  zIndex?: number;
  id?: string;
  role?: string;
  ariaLabel?: string;
  testId?: string;
  className?: string;
  style?: CSSProperties;
  onMouseDown?: MouseEventHandler<HTMLDivElement>;
  onKeyDown?: KeyboardEventHandler<HTMLDivElement>;
  children: ReactNode;
}

interface PopoverLayout extends PopoverPosition {
  width?: number;
}

export function AnchoredPopover({
  open,
  anchorRef,
  onClose,
  onEscape,
  layer,
  placement = 'bottom-end',
  offset = 6,
  viewportPadding = 12,
  matchAnchorWidth = false,
  zIndex,
  id,
  role,
  ariaLabel,
  testId,
  className,
  style,
  onMouseDown,
  onKeyDown,
  children,
}: AnchoredPopoverProps) {
  const popoverRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<PopoverLayout | null>(null);

  useOverlayEscape(
    layer ?? 'widget-appearance-popover',
    open && Boolean(layer),
    onEscape ?? onClose,
  );

  const updatePosition = useCallback(() => {
    if (typeof window === 'undefined') return;
    const popoverEl = popoverRef.current;
    if (!popoverEl) return;

    const popoverRect = popoverEl.getBoundingClientRect();
    const viewport: ViewportSize = {
      width: window.innerWidth,
      height: window.innerHeight,
    };

    const anchorEl = anchorRef?.current;
    if (!anchorEl) {
      const popoverSize: PopoverSize = {
        width: popoverRect.width || popoverEl.offsetWidth,
        height: popoverRect.height || popoverEl.offsetHeight,
      };
      const fallbackLeft = clampCoordinate(
        viewport.width - viewportPadding - popoverSize.width,
        viewportPadding,
        viewport.width - viewportPadding - popoverSize.width,
      );
      const fallback: PopoverLayout = { top: viewportPadding, left: Math.round(fallbackLeft) };
      setPosition((prev) =>
        prev &&
        prev.top === fallback.top &&
        prev.left === fallback.left &&
        prev.width === fallback.width
          ? prev
          : fallback,
      );
      return;
    }

    const anchorRect = anchorEl.getBoundingClientRect();
    const matchedWidth = matchAnchorWidth ? Math.round(anchorRect.width) : 0;
    const width = matchedWidth > 0 ? matchedWidth : undefined;

    const popoverSize: PopoverSize = {
      width: width ?? (popoverRect.width || popoverEl.offsetWidth),
      height: popoverRect.height || popoverEl.offsetHeight,
    };
    const nextPos = computeAnchoredPosition(anchorRect, popoverSize, viewport, {
      placement,
      offset,
      viewportPadding,
    });
    const next: PopoverLayout = width !== undefined ? { ...nextPos, width } : nextPos;
    setPosition((prev) =>
      prev && prev.top === next.top && prev.left === next.left && prev.width === next.width
        ? prev
        : next,
    );
  }, [anchorRef, placement, offset, viewportPadding, matchAnchorWidth]);

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();

    const rafId = window.requestAnimationFrame(() => {
      updatePosition();
    });

    const handleReposition = () => updatePosition();
    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);

    let resizeObserver: ResizeObserver | undefined;
    if (typeof ResizeObserver !== 'undefined' && popoverRef.current) {
      resizeObserver = new ResizeObserver(handleReposition);
      resizeObserver.observe(popoverRef.current);
      if (anchorRef?.current) {
        resizeObserver.observe(anchorRef.current);
      }
    }

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
      resizeObserver?.disconnect();
    };
  }, [open, updatePosition, anchorRef]);

  useEffect(() => {
    if (!open) return;

    const handleOutsideMouseDown = (event: MouseEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (popoverRef.current?.contains(target)) return;
      if (anchorRef?.current?.contains(target)) return;
      onClose();
    };

    document.addEventListener('mousedown', handleOutsideMouseDown);
    return () => document.removeEventListener('mousedown', handleOutsideMouseDown);
  }, [open, onClose, anchorRef]);

  if (!open || typeof document === 'undefined') {
    return null;
  }

  const resolvedZIndex = zIndex ?? (layer ? OVERLAY_Z_INDEX[layer] : Z_INDEX.popover);

  return createPortal(
    <div
      ref={popoverRef}
      id={id}
      role={role}
      aria-label={ariaLabel}
      data-testid={testId}
      data-overlay-layer={layer ?? 'popover'}
      onMouseDown={onMouseDown}
      onKeyDown={onKeyDown}
      className={className}
      style={{
        position: 'fixed',
        top: position?.top ?? -9999,
        left: position?.left ?? -9999,
        ...(matchAnchorWidth && position?.width ? { width: position.width } : {}),
        visibility: position ? 'visible' : 'hidden',
        zIndex: resolvedZIndex,
        ...style,
      }}
    >
      {children}
    </div>,
    document.body,
  );
}
