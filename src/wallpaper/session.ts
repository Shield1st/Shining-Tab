/**
 * Browser-session detection for the `session` rotation mode (docs/redesign/DESIGN.md §5.2).
 *
 * The marker lives in `chrome.storage.session` (in-memory, cleared on browser restart).
 * Checking and writing happen inside the `shining-session` Web Lock so several tabs restored
 * at once count as a single new session.
 */

export const SESSION_LOCK = 'shining-session';
export const SESSION_STARTED_KEY = 'shiningSessionStarted';

export interface SessionStorageLike {
  get(keys: string): Promise<Record<string, unknown>>;
  set(items: Record<string, unknown>): Promise<void>;
}

export interface LockManagerLike {
  request<T>(name: string, callback: () => Promise<T>): Promise<T>;
}

export interface SessionDeps {
  storage?: SessionStorageLike | null;
  locks?: LockManagerLike | null;
  now?: () => number;
}

const defaultStorage = (): SessionStorageLike | null => {
  if (typeof chrome === 'undefined') return null;
  const session = chrome.storage?.session;
  if (!session) return null;
  return {
    get: (keys) => session.get(keys),
    set: (items) => session.set(items),
  };
};

const defaultLocks = (): LockManagerLike | null => {
  if (typeof navigator === 'undefined' || !navigator.locks) return null;
  const locks = navigator.locks;
  return {
    // lib.dom types the callback as returning T, so passing a promise infers Promise<Promise<T>>;
    // awaiting the outer request yields the callback result (the runtime flattens it).
    request: async <T>(name: string, callback: () => Promise<T>): Promise<T> =>
      await locks.request(name, () => callback()),
  };
};

/**
 * True exactly once per browser session (across all tabs).
 * Returns false in development (Vite) where `chrome.storage.session` is unavailable.
 */
export async function isNewBrowserSession(deps: SessionDeps = {}): Promise<boolean> {
  const storage = deps.storage === undefined ? defaultStorage() : deps.storage;
  const locks = deps.locks === undefined ? defaultLocks() : deps.locks;
  const now = deps.now ?? (() => Date.now());
  if (!storage) return false;

  const check = async (): Promise<boolean> => {
    const result = await storage.get(SESSION_STARTED_KEY);
    if (result[SESSION_STARTED_KEY] !== undefined && result[SESSION_STARTED_KEY] !== null) {
      return false;
    }
    await storage.set({ [SESSION_STARTED_KEY]: now() });
    return true;
  };

  if (!locks) return check();
  return locks.request(SESSION_LOCK, check);
}
