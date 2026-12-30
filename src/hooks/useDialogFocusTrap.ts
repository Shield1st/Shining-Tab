import { useEffect, useRef, type RefObject } from 'react';

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'area[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

function isElementVisible(element: HTMLElement, boundary: HTMLElement): boolean {
  let current: HTMLElement | null = element;
  while (current && current !== boundary) {
    if (
      current.hidden ||
      current.getAttribute('aria-hidden') === 'true' ||
      current.hasAttribute('inert') ||
      current.classList.contains('hidden')
    ) {
      return false;
    }
    if (typeof window !== 'undefined' && typeof window.getComputedStyle === 'function') {
      const style = window.getComputedStyle(current);
      if (style.display === 'none' || style.visibility === 'hidden') {
        return false;
      }
    }
    current = current.parentElement;
  }
  return true;
}

export function getFocusableElements(container: HTMLElement): HTMLElement[] {
  const candidates = Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR));
  return candidates.filter((element) => {
    if (element.tabIndex < 0) return false;
    return isElementVisible(element, container);
  });
}

export interface UseDialogFocusTrapOptions {
  /**
   * When true, suspends the Tab keydown trap (e.g. while a higher-priority nested modal
   * is open) without restoring focus to the original trigger.
   */
  paused?: boolean;
}

/**
 * Lightweight native dialog focus trap:
 * - Moves focus into the dialog container when opened.
 * - Wraps Tab / Shift+Tab within visible focusable elements inside the dialog.
 * - Suspends Tab trapping when `paused` is true without triggering focus restoration.
 * - Restores focus to the previously focused element only when `active` transitions true -> false.
 */
export function useDialogFocusTrap(
  containerRef: RefObject<HTMLElement | null>,
  active: boolean,
  options?: UseDialogFocusTrapOptions,
): void {
  const paused = Boolean(options?.paused);
  const previousActiveRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!active) return;
    const container = containerRef.current;
    if (!container) return;

    previousActiveRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;

    return () => {
      const previousActive = previousActiveRef.current;
      previousActiveRef.current = null;
      if (previousActive && previousActive.isConnected) {
        previousActive.focus();
      }
    };
  }, [containerRef, active]);

  useEffect(() => {
    if (!active || paused) return;
    const container = containerRef.current;
    if (!container) return;

    if (!container.contains(document.activeElement)) {
      const focusables = getFocusableElements(container);
      const initialTarget = focusables[0] ?? container;
      initialTarget.focus();
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Tab') return;

      const focusables = getFocusableElements(container);
      if (focusables.length === 0) {
        event.preventDefault();
        container.focus();
        return;
      }

      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const activeElement =
        document.activeElement instanceof HTMLElement ? document.activeElement : null;

      if (!activeElement || !container.contains(activeElement)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
        return;
      }

      if (event.shiftKey) {
        if (activeElement === first || activeElement === container) {
          event.preventDefault();
          last.focus();
        }
      } else if (activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [containerRef, active, paused]);
}
