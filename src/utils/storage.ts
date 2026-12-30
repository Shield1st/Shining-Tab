import type { StateStorage } from 'zustand/middleware';

/**
 * Debounced storage adapter. Dragging a widget or sliding the wallpaper overlay/blur writes the
 * whole persisted state; batching those writes keeps the UI thread free (DESIGN §13, B8) while
 * `pagehide` / a hidden tab flushes immediately so the last change is never lost.
 */
export const PERSIST_DEBOUNCE_MS = 250;

type Backend = {
  get(name: string): Promise<string | null>;
  set(name: string, value: string): Promise<void>;
  remove(name: string): Promise<void>;
};

const hasChromeStorage = () => typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local;
const hasChromeStorageEvents = () =>
  typeof chrome !== 'undefined' && Boolean(chrome.storage?.onChanged);

type StorageChangeListener = (newValue: string | null) => void;

const backend: Backend = {
  get: async (name) => {
    try {
      if (hasChromeStorage()) {
        const result = await chrome.storage.local.get(name);
        return (result[name] as string) || null;
      }
      return localStorage.getItem(name);
    } catch (error) {
      console.warn('[storage] read failed', error);
      return null;
    }
  },
  set: async (name, value) => {
    if (hasChromeStorage()) {
      await chrome.storage.local.set({ [name]: value });
      return;
    }
    localStorage.setItem(name, value);
  },
  remove: async (name) => {
    if (hasChromeStorage()) {
      await chrome.storage.local.remove(name);
      return;
    }
    localStorage.removeItem(name);
  },
};

const pending = new Map<string, string>();
const removed = new Set<string>();
/** Number of backend writes/deletes currently in flight per key. */
const inFlightCounts = new Map<string, number>();
/** Last value seen by getItem/setItem or external storage events; skips redundant writes and echoes. */
const lastKnown = new Map<string, string | null>();
const changeListeners = new Map<string, Set<StorageChangeListener>>();
let attachedChromeOnChanged: typeof chrome.storage.onChanged | null = null;
let attachedWindowStorage = false;
let timer: ReturnType<typeof setTimeout> | null = null;
/** A burst writes once immediately (leading edge) and once at the end (trailing edge). */
let leadingUsed = false;
/** Serializes flushes so a slow chrome.storage IPC cannot reorder writes. */
let writeChain: Promise<void> = Promise.resolve();
let lastFlushError: unknown = null;

const touchInFlight = (name: string, delta: 1 | -1) => {
  const next = (inFlightCounts.get(name) ?? 0) + delta;
  if (next <= 0) inFlightCounts.delete(name);
  else inFlightCounts.set(name, next);
};

/** Returns true while this tab holds unflushed or in-flight local writes for `name`. */
export const hasPendingWrites = (name: string): boolean =>
  pending.has(name) || removed.has(name) || (inFlightCounts.get(name) ?? 0) > 0;

const handleExternalChange = (key: string, nextValue: string | null) => {
  if (hasPendingWrites(key)) return;
  if (lastKnown.has(key) && lastKnown.get(key) === nextValue) return;
  lastKnown.set(key, nextValue);
  const listeners = changeListeners.get(key);
  if (!listeners || listeners.size === 0) return;
  for (const listener of listeners) {
    listener(nextValue);
  }
};

const onChromeStorageChanged = (
  changes: Record<string, chrome.storage.StorageChange>,
  areaName: string,
) => {
  if (areaName !== 'local') return;
  for (const key of Object.keys(changes)) {
    if (!changeListeners.has(key)) continue;
    const raw: unknown = changes[key]?.newValue;
    handleExternalChange(key, typeof raw === 'string' ? raw : null);
  }
};

const onWindowStorage = (event: StorageEvent) => {
  if (hasChromeStorageEvents()) return;
  if (event.key === null || !changeListeners.has(event.key)) return;
  handleExternalChange(event.key, event.newValue);
};

const ensureChangeListenersAttached = () => {
  if (hasChromeStorageEvents()) {
    if (attachedChromeOnChanged !== chrome.storage.onChanged) {
      attachedChromeOnChanged?.removeListener(onChromeStorageChanged);
      chrome.storage.onChanged.addListener(onChromeStorageChanged);
      attachedChromeOnChanged = chrome.storage.onChanged;
    }
    return;
  }
  if (typeof window !== 'undefined' && !attachedWindowStorage) {
    window.addEventListener('storage', onWindowStorage);
    attachedWindowStorage = true;
  }
};

const detachChangeListenersIfUnused = () => {
  if (changeListeners.size > 0) return;
  if (attachedChromeOnChanged) {
    attachedChromeOnChanged.removeListener(onChromeStorageChanged);
    attachedChromeOnChanged = null;
  }
  if (attachedWindowStorage && typeof window !== 'undefined') {
    window.removeEventListener('storage', onWindowStorage);
    attachedWindowStorage = false;
  }
};

/**
 * Subscribes to external cross-tab changes for `key` via `chrome.storage.onChanged` (local area)
 * in extension contexts or `window` `storage` events in web contexts.
 * Updates `lastKnown` and suppresses echoes / writes while local writes are still in flight.
 */
export const subscribeStorageChange = (
  key: string,
  listener: StorageChangeListener,
): (() => void) => {
  let listeners = changeListeners.get(key);
  if (!listeners) {
    listeners = new Set();
    changeListeners.set(key, listeners);
  }
  listeners.add(listener);
  ensureChangeListenersAttached();

  return () => {
    const current = changeListeners.get(key);
    if (!current) return;
    current.delete(listener);
    if (current.size === 0) changeListeners.delete(key);
    detachChangeListenersIfUnused();
  };
};

const flushWrites = () => {
  if (pending.size === 0 && removed.size === 0) return;
  const writes = [...pending.entries()];
  const deletes = [...removed];
  pending.clear();
  removed.clear();
  for (const [name] of writes) touchInFlight(name, 1);
  for (const name of deletes) touchInFlight(name, 1);

  writeChain = writeChain.then(async () => {
    try {
      for (const [name, value] of writes) {
        await backend.set(name, value);
        lastKnown.set(name, value);
      }
      for (const name of deletes) {
        await backend.remove(name);
        lastKnown.set(name, null);
      }
      lastFlushError = null;
    } catch (error) {
      for (const [name, value] of writes) {
        if (lastKnown.get(name) === value) lastKnown.delete(name);
      }
      for (const name of deletes) {
        if (lastKnown.get(name) === null) lastKnown.delete(name);
      }
      lastFlushError = error;
      console.warn('[storage] flush failed', error);
    } finally {
      for (const [name] of writes) touchInFlight(name, -1);
      for (const name of deletes) touchInFlight(name, -1);
    }
  });
};

const drain = () => {
  if (timer !== null) {
    clearTimeout(timer);
    timer = null;
  }
  leadingUsed = false;
  flushWrites();
};

const schedule = () => {
  if (timer !== null) clearTimeout(timer);
  timer = setTimeout(drain, PERSIST_DEBOUNCE_MS);
  if (!leadingUsed) {
    leadingUsed = true;
    flushWrites();
  }
};

/** Writes every pending value now and resolves when the backend accepted them. */
export const flushPending = async (): Promise<void> => {
  drain();
  await writeChain;
  if (lastFlushError !== null) {
    const error = lastFlushError;
    lastFlushError = null;
    throw error;
  }
};

if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', drain);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') drain();
  });
}

const storage: StateStorage = {
  async getItem(name) {
    if (pending.has(name)) return pending.get(name) ?? null;
    if (removed.has(name)) return null;
    const value = await backend.get(name);
    lastKnown.set(name, value);
    return value;
  },
  async setItem(name, value) {
    if (lastKnown.get(name) === value) return;
    lastKnown.set(name, value);
    pending.set(name, value);
    removed.delete(name);
    schedule();
  },
  async removeItem(name) {
    pending.delete(name);
    removed.add(name);
    schedule();
  },
};

export default storage;
