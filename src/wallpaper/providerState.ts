/**
 * Small KV store shared by the wallpaper providers (DESIGN §12.4).
 *
 * Providers persist their pagination cursor, candidate cache and rate-limit bookkeeping here so
 * the page and the background service worker see the same state. Defaults to
 * `chrome.storage.local`; outside the extension (unit tests, `vite dev`) it degrades to a
 * module-level Map. Tests inject their own implementation.
 */
export interface ProviderStateStore {
  get<T = unknown>(key: string): Promise<T | undefined>;
  set<T = unknown>(key: string, value: T): Promise<void>;
}

export const createMemoryProviderState = (
  seed: Record<string, unknown> = {},
): ProviderStateStore => {
  const map = new Map<string, unknown>(Object.entries(seed));
  return {
    async get<T>(key: string): Promise<T | undefined> {
      return map.get(key) as T | undefined;
    },
    async set<T>(key: string, value: T): Promise<void> {
      map.set(key, value);
    },
  };
};

const memory = createMemoryProviderState();

export const providerState: ProviderStateStore = {
  async get<T>(key: string): Promise<T | undefined> {
    if (typeof chrome === 'undefined' || !chrome.storage?.local) return memory.get<T>(key);
    try {
      const stored = await chrome.storage.local.get(key);
      return stored[key] as T | undefined;
    } catch {
      return memory.get<T>(key);
    }
  },

  async set<T>(key: string, value: T): Promise<void> {
    if (typeof chrome === 'undefined' || !chrome.storage?.local) return memory.set(key, value);
    try {
      await chrome.storage.local.set({ [key]: value });
    } catch {
      await memory.set(key, value);
    }
  },
};
