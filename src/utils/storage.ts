import type { StateStorage } from 'zustand/middleware';

/**
 * Debounced storage adapter. Dragging a widget or sliding the wallpaper overlay/blur writes the
 * whole persisted state; batching those writes keeps the UI thread free (DESIGN §13, B8) while
 * `pagehide` / a hidden tab flushes immediately so the last change is never lost.
 */
export const PERSIST_DEBOUNCE_MS = 250;
export const LAYOUT_STORAGE_KEY = 'shining-layout-storage';

type Backend = {
  get(name: string): Promise<string | null>;
  set(name: string, value: string): Promise<void>;
  remove(name: string): Promise<void>;
};

const hasChromeStorage = () => typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local;
const hasChromeStorageEvents = () =>
  typeof chrome !== 'undefined' && Boolean(chrome.storage?.onChanged);

type StorageChangeListener = (newValue: string | null) => void;
type StorageWriteErrorListener = (error: unknown) => void;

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
/** Last value persisted to backend, read by getItem, or received via external storage events; skips redundant writes and echoes. */
const lastKnown = new Map<string, string | null>();
const changeListeners = new Map<string, Set<StorageChangeListener>>();
const writeErrorListeners = new Set<StorageWriteErrorListener>();
let attachedChromeOnChanged: typeof chrome.storage.onChanged | null = null;
let attachedWindowStorage = false;
let timer: ReturnType<typeof setTimeout> | null = null;
/** A burst writes once immediately (leading edge) and once at the end (trailing edge). */
let leadingUsed = false;
/** Serializes flushes so a slow chrome.storage IPC cannot reorder writes; resolves to the flush error or null. */
let writeChain: Promise<unknown> = Promise.resolve(null);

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

/** Subscribes to background storage write/delete errors. Returns an unsubscribe function. */
export const onStorageWriteError = (listener: StorageWriteErrorListener): (() => void) => {
  writeErrorListeners.add(listener);
  return () => {
    writeErrorListeners.delete(listener);
  };
};

const notifyWriteError = (error: unknown) => {
  for (const listener of [...writeErrorListeners]) {
    try {
      listener(error);
    } catch (listenerError) {
      console.warn('[storage] write error listener failed', listenerError);
    }
  }
};

const flushWrites = () => {
  if (pending.size === 0 && removed.size === 0) return;
  const writes = [...pending.entries()];
  const deletes = [...removed];
  pending.clear();
  removed.clear();
  for (const [name] of writes) touchInFlight(name, 1);
  for (const name of deletes) touchInFlight(name, 1);

  writeChain = writeChain.then(async (): Promise<unknown> => {
    try {
      for (const [name, value] of writes) {
        await backend.set(name, value);
        lastKnown.set(name, value);
      }
      for (const name of deletes) {
        await backend.remove(name);
        lastKnown.set(name, null);
      }
      return null;
    } catch (error) {
      console.warn('[storage] flush failed', error);
      notifyWriteError(error);
      return error;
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
  const currentChain = writeChain;
  const error = await currentChain;
  if (writeChain === currentChain) {
    writeChain = Promise.resolve(null);
  }
  if (error !== null) {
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
    if (pending.has(name) && pending.get(name) === value) return;
    if (!hasPendingWrites(name) && lastKnown.get(name) === value) return;
    pending.set(name, value);
    removed.delete(name);
    schedule();
  },
  async removeItem(name) {
    pending.delete(name);
    removed.add(name);
    lastKnown.set(name, null);
    schedule();
  },
};

export default storage;
