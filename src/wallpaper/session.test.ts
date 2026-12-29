import { describe, expect, it } from 'vitest';
import { isNewBrowserSession, SESSION_STARTED_KEY, type LockManagerLike, type SessionStorageLike } from './session';

const createStorage = (): SessionStorageLike & { values: Map<string, unknown> } => {
  const values = new Map<string, unknown>();
  return {
    values,
    get: async (key) => ({ [key]: values.get(key) }),
    set: async (items) => {
      for (const [key, value] of Object.entries(items)) values.set(key, value);
    },
  };
};

/** Serializes callbacks like the real Web Locks API. */
const createLocks = (): LockManagerLike => {
  let tail: Promise<unknown> = Promise.resolve();
  return {
    request: <T>(name: string, callback: () => Promise<T>): Promise<T> => {
      void name;
      const run = tail.then(callback, callback);
      tail = run.then(
        () => undefined,
        () => undefined,
      );
      return run;
    },
  };
};

describe('isNewBrowserSession', () => {
  it('W-21 two concurrent tabs produce exactly one new session', async () => {
    const storage = createStorage();
    const locks = createLocks();

    const [first, second] = await Promise.all([
      isNewBrowserSession({ storage, locks }),
      isNewBrowserSession({ storage, locks }),
    ]);

    expect([first, second].sort()).toEqual([false, true]);
    expect(storage.values.get(SESSION_STARTED_KEY)).toEqual(expect.any(Number));
    await expect(isNewBrowserSession({ storage, locks })).resolves.toBe(false);
  });

  it('W-21 returns false when chrome.storage.session is unavailable', async () => {
    await expect(isNewBrowserSession({ storage: null })).resolves.toBe(false);
  });
});
