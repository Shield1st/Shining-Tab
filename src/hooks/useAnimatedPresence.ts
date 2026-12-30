import { useEffect, useState, useSyncExternalStore } from 'react';

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

function getReducedMotionSnapshot(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia(REDUCED_MOTION_QUERY).matches;
}

function subscribeReducedMotion(onStoreChange: () => void): () => void {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return () => {};
  }

  const mediaQuery = window.matchMedia(REDUCED_MOTION_QUERY);
  if (typeof mediaQuery.addEventListener === 'function') {
    mediaQuery.addEventListener('change', onStoreChange);
    return () => mediaQuery.removeEventListener('change', onStoreChange);
  }

  if (typeof mediaQuery.addListener === 'function') {
    mediaQuery.addListener(onStoreChange);
    return () => mediaQuery.removeListener(onStoreChange);
  }

  return () => {};
}

export function usePrefersReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribeReducedMotion,
    getReducedMotionSnapshot,
    () => false,
  );
}

export interface AnimatedPresenceState {
  shouldRender: boolean;
  isVisible: boolean;
  reducedMotion: boolean;
}

/**
 * Keeps an element mounted until its CSS exit transition completes.
 * Respects `prefers-reduced-motion: reduce` by skipping enter/exit delays.
 */
export function useAnimatedPresence(
  open: boolean,
  durationMs = 200,
): AnimatedPresenceState {
  const reducedMotion = usePrefersReducedMotion();
  const effectiveDuration = reducedMotion ? 0 : Math.max(0, durationMs);

  const [mounted, setMounted] = useState(open);
  const [visible, setVisible] = useState(open && effectiveDuration === 0);
  const [prevOpen, setPrevOpen] = useState(open);

  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) {
      setMounted(true);
      setVisible(effectiveDuration === 0);
    } else {
      setVisible(false);
      if (effectiveDuration === 0) {
        setMounted(false);
      }
    }
  }

  useEffect(() => {
    if (open && mounted && !visible) {
      if (effectiveDuration === 0) {
        const frameId = requestAnimationFrame(() => {
          setVisible(true);
        });
        return () => cancelAnimationFrame(frameId);
      }

      let innerFrameId = 0;
      const outerFrameId = requestAnimationFrame(() => {
        innerFrameId = requestAnimationFrame(() => {
          setVisible(true);
        });
      });

      return () => {
        cancelAnimationFrame(outerFrameId);
        if (innerFrameId) {
          cancelAnimationFrame(innerFrameId);
        }
      };
    }

    if (!open && mounted) {
      const timer = setTimeout(() => {
        setMounted(false);
      }, effectiveDuration);

      return () => clearTimeout(timer);
    }
  }, [open, mounted, visible, effectiveDuration]);

  const shouldRender = open || mounted;
  const isVisible = open && (effectiveDuration === 0 ? true : visible);

  return { shouldRender, isVisible, reducedMotion };
}
