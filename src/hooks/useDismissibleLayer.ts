import { useEffect, useRef, type RefObject } from 'react';
import { useOverlayEscape, type OverlayLayer } from '../utils/overlayGuard';

export interface UseDismissibleLayerOptions {
  /** Whether the overlay layer is currently open/active. */
  open: boolean;
  /** Layer identifier used for priority and stack-ordered Escape dismissal. */
  layer: OverlayLayer;
  /** Called when the layer should dismiss (outside click or default Escape). */
  onDismiss: () => void;
  /** Optional custom Escape handler; falls back to `onDismiss` when omitted. */
  onEscape?: () => boolean | void;
  /** Optional ref to the floating surface container for outside-click detection. */
  containerRef?: RefObject<HTMLElement | null>;
  /** Optional ref to the trigger element so clicking it toggles instead of close+reopen. */
  triggerRef?: RefObject<HTMLElement | null>;
  /** Enable outside mousedown dismissal. Defaults to `Boolean(containerRef)`. */
  dismissOnOutsideClick?: boolean;
  /** Enable stack-aware Escape dismissal. Defaults to `true`. */
  dismissOnEscape?: boolean;
}

/**
 * Shared stack-aware dismissible layer hook for menus, popovers, drawers, and modals.
 * - Registers active overlays in the shared overlay stack so Escape dismisses only the topmost layer.
 * - Optionally dismisses on outside `mousedown`, exempting clicks inside `containerRef` and `triggerRef`
 *   so pointer clicks on a menu trigger toggle cleanly instead of closing and immediately reopening.
 */
export function useDismissibleLayer({
  open,
  layer,
  onDismiss,
  onEscape,
  containerRef,
  triggerRef,
  dismissOnOutsideClick,
  dismissOnEscape = true,
}: UseDismissibleLayerOptions): void {
  const onDismissRef = useRef(onDismiss);
  useEffect(() => {
    onDismissRef.current = onDismiss;
  });

  useOverlayEscape(
    layer,
    open && dismissOnEscape,
    onEscape ?? (() => onDismissRef.current()),
  );

  useEffect(() => {
    const shouldHandleOutsideClick = dismissOnOutsideClick ?? containerRef !== undefined;
    if (!open || !shouldHandleOutsideClick) return;

    const handleOutsideMouseDown = (event: MouseEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (containerRef?.current?.contains(target)) return;
      if (triggerRef?.current?.contains(target)) return;
      onDismissRef.current();
    };

    document.addEventListener('mousedown', handleOutsideMouseDown);
    return () => {
      document.removeEventListener('mousedown', handleOutsideMouseDown);
    };
  }, [open, dismissOnOutsideClick, containerRef, triggerRef]);
}
