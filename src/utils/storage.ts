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

const backend: Backend = {
  get: async (name) => {
    if (hasChromeStorage()) {
      const result = await chrome.storage.local.get(name);
      return (result[name] as string) || null;
    }
    return localStorage.getItem(name);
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
/** Last value seen by getItem/setItem; skips redundant writes (e.g. persist's post-hydration echo). */
const lastKnown = new Map<string, string | null>();
let timer: ReturnType<typeof setTimeout> | null = null;
/** A burst writes once immediately (leading edge) and once at the end (trailing edge). */
let leadingUsed = false;
/** Serializes flushes so a slow chrome.storage IPC cannot reorder writes. */
let writeChain: Promise<void> = Promise.resolve();
let lastFlushError: unknown = null;

const flushWrites = () => {
  if (pending.size === 0 && removed.size === 0) return;
  const writes = [...pending.entries()];
  const deletes = [...removed];
  pending.clear();
  removed.clear();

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
