import { useEffect, useId, useSyncExternalStore } from 'react';

export const ZEN_CHROME_IDLE_MS = 2500;

export interface UseZenChromeVisibilityOptions {
  pinned?: boolean;
}

const activeConsumers = new Set<string>();
const pinnedConsumers = new Set<string>();
const listeners = new Set<() => void>();

let awake = true;
let idleTimer: ReturnType<typeof setTimeout> | null = null;
let pointerListenersAttached = false;

function notify(): void {
  for (const listener of listeners) {
    listener();
  }
}

function clearIdleTimer(): void {
  if (idleTimer !== null) {
    clearTimeout(idleTimer);
    idleTimer = null;
  }
}

function scheduleIdleFade(): void {
  clearIdleTimer();
  if (activeConsumers.size === 0 || pinnedConsumers.size > 0) return;

  idleTimer = setTimeout(() => {
    idleTimer = null;
    if (activeConsumers.size === 0 || pinnedConsumers.size > 0) return;
    if (awake) {
      awake = false;
      notify();
    }
  }, ZEN_CHROME_IDLE_MS);
}

function wakeChrome(): void {
  if (activeConsumers.size === 0) return;
  const changed = !awake;
  awake = true;
  if (pinnedConsumers.size === 0) {
    scheduleIdleFade();
  } else {
    clearIdleTimer();
  }
  if (changed) {
    notify();
  }
}

function handlePointerActivity(): void {
  wakeChrome();
}

function attachPointerListeners(): void {
  if (typeof window === 'undefined' || pointerListenersAttached) return;
  window.addEventListener('pointermove', handlePointerActivity, { passive: true });
  window.addEventListener('pointerdown', handlePointerActivity, { passive: true });
  pointerListenersAttached = true;
}

function detachPointerListeners(): void {
  if (typeof window === 'undefined' || !pointerListenersAttached) return;
  window.removeEventListener('pointermove', handlePointerActivity);
  window.removeEventListener('pointerdown', handlePointerActivity);
  pointerListenersAttached = false;
}

function registerConsumer(id: string): void {
  const wasEmpty = activeConsumers.size === 0;
  activeConsumers.add(id);
  if (wasEmpty) {
    awake = true;
    attachPointerListeners();
    scheduleIdleFade();
    notify();
  }
}

function unregisterConsumer(id: string): void {
  activeConsumers.delete(id);
  pinnedConsumers.delete(id);
  if (activeConsumers.size === 0) {
    clearIdleTimer();
    detachPointerListeners();
    awake = true;
    notify();
  } else if (pinnedConsumers.size === 0 && awake && idleTimer === null) {
    scheduleIdleFade();
  }
}

function setConsumerPinned(id: string, pinned: boolean): void {
  if (pinned) {
    const hadPin = pinnedConsumers.has(id);
    pinnedConsumers.add(id);
    clearIdleTimer();
    const changed = !awake;
    awake = true;
    if (!hadPin || changed) {
      notify();
    }
  } else if (pinnedConsumers.delete(id)) {
    if (activeConsumers.size > 0 && pinnedConsumers.size === 0) {
      scheduleIdleFade();
    }
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): boolean {
  return awake;
}

/**
 * Coordinates Pure Wallpaper (Zen) mode chrome visibility across controls.
 * Wakes chrome immediately on entering Zen mode and on viewport pointer activity,
 * keeps it visible while any control is hovered/focused/open, and fades it out
 * after 2.5 seconds of inactivity.
 */
export function useZenChromeVisibility(
  isZenMode: boolean,
  options: UseZenChromeVisibilityOptions = {},
): boolean {
  const id = useId();
  const pinned = Boolean(isZenMode && options.pinned);
  const isAwake = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);

  useEffect(() => {
    if (!isZenMode) return;
    registerConsumer(id);
    return () => {
      unregisterConsumer(id);
    };
  }, [id, isZenMode]);

  useEffect(() => {
    if (!isZenMode) return;
    setConsumerPinned(id, pinned);
    return () => {
      setConsumerPinned(id, false);
    };
  }, [id, isZenMode, pinned]);

  return isZenMode ? isAwake || pinned : true;
}

export function resetZenChromeVisibilityForTests(): void {
  clearIdleTimer();
  detachPointerListeners();
  activeConsumers.clear();
  pinnedConsumers.clear();
  awake = true;
  notify();
}
