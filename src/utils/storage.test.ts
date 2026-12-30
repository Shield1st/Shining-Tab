// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import storage, {
  flushPending,
  hasPendingWrites,
  onStorageWriteError,
  PERSIST_DEBOUNCE_MS,
  subscribeStorageChange,
} from './storage';

const flush = async () => {
  for (let index = 0; index < 6; index += 1) await Promise.resolve();
};

const LAYOUT_KEY = 'shining-layout-storage';

describe('debounced persist storage', () => {
  let setItemSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
    setItemSpy = vi.spyOn(localStorage, 'setItem');
  });

  afterEach(async () => {
    await flushPending().catch(() => undefined);
    vi.useRealTimers();
    setItemSpy.mockRestore();
    vi.unstubAllGlobals();
  });

  it('B8 batches 20 rapid changes into at most 2 writes and keeps the last value', async () => {
    for (let index = 0; index < 20; index += 1) {
      await storage.setItem(LAYOUT_KEY, JSON.stringify({ index }));
    }

    // Leading edge: the first change is written immediately.
    expect(setItemSpy.mock.calls.length).toBeLessThanOrEqual(1);

    vi.advanceTimersByTime(PERSIST_DEBOUNCE_MS);
    await flush();

    expect(setItemSpy.mock.calls.length).toBeLessThanOrEqual(2);
    expect(JSON.parse(localStorage.getItem(LAYOUT_KEY)!).index).toBe(19);
  });

  it('B8 flushes the last change immediately on pagehide', async () => {
    await storage.setItem(LAYOUT_KEY, JSON.stringify({ value: 'before-hide' }));

    window.dispatchEvent(new Event('pagehide'));
    await flush();

    expect(JSON.parse(localStorage.getItem(LAYOUT_KEY)!).value).toBe('before-hide');
  });

  it('B8 flushes the last change when the tab becomes hidden', async () => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' });
    await storage.setItem(LAYOUT_KEY, JSON.stringify({ value: 'hidden' }));
    document.dispatchEvent(new Event('visibilitychange'));
    await flush();

    expect(JSON.parse(localStorage.getItem(LAYOUT_KEY)!).value).toBe('hidden');
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' });
  });

  it('B8 reads back a pending value before the debounce fires', async () => {
    await storage.setItem(LAYOUT_KEY, 'pending-value');
    await expect(storage.getItem(LAYOUT_KEY)).resolves.toBe('pending-value');
  });

  it('propagates backend write errors from flushPending and allows subsequent writes', async () => {
    await flushPending();
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const protoSetItemSpy = vi.spyOn(Storage.prototype, 'setItem').mockImplementationOnce(() => {
      throw new DOMException('Quota exceeded', 'QuotaExceededError');
    });

    await storage.setItem(LAYOUT_KEY, JSON.stringify({ value: 'fail-once' }));
    await expect(flushPending()).rejects.toThrow('Quota exceeded');

    await storage.setItem(LAYOUT_KEY, JSON.stringify({ value: 'fail-once' }));
    await expect(flushPending()).resolves.toBeUndefined();
    expect(JSON.parse(localStorage.getItem(LAYOUT_KEY)!).value).toBe('fail-once');

    protoSetItemSpy.mockRestore();
    warnSpy.mockRestore();
  });

  it('subscribes to window storage events, updates lastKnown, and suppresses echoes', async () => {
    const listener = vi.fn();
    const unsubscribe = subscribeStorageChange(LAYOUT_KEY, listener);

    const externalValue = JSON.stringify({ from: 'tab-b', seq: 1 });
    localStorage.setItem(LAYOUT_KEY, externalValue);
    setItemSpy.mockClear();

    window.dispatchEvent(
      new StorageEvent('storage', { key: LAYOUT_KEY, newValue: externalValue }),
    );
    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenCalledWith(externalValue);

    // Writing the same value back is suppressed because lastKnown was updated.
    await storage.setItem(LAYOUT_KEY, externalValue);
    await flushPending();
    expect(setItemSpy).not.toHaveBeenCalled();

    // Re-dispatching the same value is suppressed as an echo.
    window.dispatchEvent(
      new StorageEvent('storage', { key: LAYOUT_KEY, newValue: externalValue }),
    );
    expect(listener).toHaveBeenCalledTimes(1);

    // Unrelated keys are ignored.
    window.dispatchEvent(
      new StorageEvent('storage', { key: 'unrelated-key', newValue: 'ignored' }),
    );
    expect(listener).toHaveBeenCalledTimes(1);

    unsubscribe();
    window.dispatchEvent(
      new StorageEvent('storage', { key: LAYOUT_KEY, newValue: JSON.stringify({ seq: 2 }) }),
    );
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('ignores external storage events while local writes are pending or in flight', async () => {
    const listener = vi.fn();
    const unsubscribe = subscribeStorageChange(LAYOUT_KEY, listener);

    // Leading edge write settles first, then a second write stays pending for 250ms.
    await storage.setItem(LAYOUT_KEY, JSON.stringify({ local: 1 }));
    await storage.setItem(LAYOUT_KEY, JSON.stringify({ local: 2 }));
    expect(hasPendingWrites(LAYOUT_KEY)).toBe(true);

    window.dispatchEvent(
      new StorageEvent('storage', {
        key: LAYOUT_KEY,
        newValue: JSON.stringify({ external: 'during-pending' }),
      }),
    );
    expect(listener).not.toHaveBeenCalled();

    // Once the trailing write settles, external updates are delivered again.
    vi.advanceTimersByTime(PERSIST_DEBOUNCE_MS);
    await flushPending();
    expect(hasPendingWrites(LAYOUT_KEY)).toBe(false);

    const afterSettle = JSON.stringify({ external: 'after-settle' });
    window.dispatchEvent(
      new StorageEvent('storage', { key: LAYOUT_KEY, newValue: afterSettle }),
    );
    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenCalledWith(afterSettle);

    unsubscribe();
  });

  it('filters chrome.storage.onChanged to local area and suppresses in-flight & own echoes', async () => {
    type ChangeListener = (
      changes: Record<string, chrome.storage.StorageChange>,
      areaName: string,
    ) => void;
    const chromeListeners = new Set<ChangeListener>();
    const chromeStore = new Map<string, string>();
    let releaseSet: (() => void) | null = null;

    const chromeMock = {
      storage: {
        local: {
          get: vi.fn(async (key: string) => ({ [key]: chromeStore.get(key) })),
          set: vi.fn(
            (items: Record<string, string>) =>
              new Promise<void>((resolve) => {
                releaseSet = () => {
                  for (const [k, v] of Object.entries(items)) chromeStore.set(k, v);
                  resolve();
                };
              }),
          ),
          remove: vi.fn(async (key: string) => {
            chromeStore.delete(key);
          }),
        },
        onChanged: {
          addListener: vi.fn((fn: ChangeListener) => chromeListeners.add(fn)),
          removeListener: vi.fn((fn: ChangeListener) => chromeListeners.delete(fn)),
        },
      },
    };
    vi.stubGlobal('chrome', chromeMock);

    const emitChromeChange = (
      changes: Record<string, chrome.storage.StorageChange>,
      areaName: string,
    ) => {
      for (const fn of chromeListeners) fn(changes, areaName);
    };

    const listener = vi.fn();
    const unsubscribe = subscribeStorageChange(LAYOUT_KEY, listener);
    expect(chromeMock.storage.onChanged.addListener).toHaveBeenCalledTimes(1);

    // Non-local area and unrelated keys are ignored.
    emitChromeChange({ [LAYOUT_KEY]: { newValue: '{"sync":true}' } }, 'sync');
    emitChromeChange({ 'other-key': { newValue: '{"other":true}' } }, 'local');
    expect(listener).not.toHaveBeenCalled();

    // Start a local write that stays in flight until releaseSet() is called.
    const localVal = JSON.stringify({ local: 'in-flight' });
    await storage.setItem(LAYOUT_KEY, localVal);
    expect(hasPendingWrites(LAYOUT_KEY)).toBe(true);

    // External event arriving while local write is in flight is skipped.
    emitChromeChange({ [LAYOUT_KEY]: { newValue: '{"external":"during-inflight"}' } }, 'local');
    expect(listener).not.toHaveBeenCalled();

    // Release in-flight write and flush.
    releaseSet!();
    await flushPending();
    expect(hasPendingWrites(LAYOUT_KEY)).toBe(false);

    // Chrome's own echo of localVal matches lastKnown and is suppressed.
    emitChromeChange({ [LAYOUT_KEY]: { newValue: localVal } }, 'local');
    expect(listener).not.toHaveBeenCalled();

    // External change after settlement is delivered and updates lastKnown.
    const externalVal = JSON.stringify({ external: 'settled' });
    chromeStore.set(LAYOUT_KEY, externalVal);
    emitChromeChange({ [LAYOUT_KEY]: { newValue: externalVal } }, 'local');
    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenCalledWith(externalVal);

    // Writing the external value back is a no-op (no write-back).
    chromeMock.storage.local.set.mockClear();
    await storage.setItem(LAYOUT_KEY, externalVal);
    expect(chromeMock.storage.local.set).not.toHaveBeenCalled();

    unsubscribe();
    expect(chromeMock.storage.onChanged.removeListener).toHaveBeenCalledTimes(1);
  });

  it('logs a warning and returns null when localStorage.getItem throws', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const readError = new DOMException('Access denied', 'SecurityError');
    const getItemSpy = vi.spyOn(Storage.prototype, 'getItem').mockImplementationOnce(() => {
      throw readError;
    });

    await expect(storage.getItem(LAYOUT_KEY)).resolves.toBeNull();
    expect(warnSpy).toHaveBeenCalledWith('[storage] read failed', readError);

    getItemSpy.mockRestore();
    warnSpy.mockRestore();
  });

  it('logs a warning and returns null when chrome.storage.local.get rejects', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const readError = new Error('chrome storage read error');
    const chromeMock = {
      storage: {
        local: {
          get: vi.fn(async () => {
            throw readError;
          }),
          set: vi.fn(async () => undefined),
          remove: vi.fn(async () => undefined),
        },
      },
    };
    vi.stubGlobal('chrome', chromeMock);

    await expect(storage.getItem(LAYOUT_KEY)).resolves.toBeNull();
    expect(warnSpy).toHaveBeenCalledWith('[storage] read failed', readError);

    warnSpy.mockRestore();
  });

  it('clears the recorded flush error after flushPending rejects and does not poison lastKnown', async () => {
    await flushPending();
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);

    const initialValue = JSON.stringify({ step: 'initial' });
    await storage.setItem(LAYOUT_KEY, initialValue);
    await flushPending();
    expect(localStorage.getItem(LAYOUT_KEY)).toBe(initialValue);

    const failedValue = JSON.stringify({ step: 'failed-then-retried' });
    const protoSetItemSpy = vi.spyOn(Storage.prototype, 'setItem').mockImplementationOnce(() => {
      throw new DOMException('Quota exceeded', 'QuotaExceededError');
    });

    // Leading-edge flush fails; immediate flushPending must surface that error.
    await storage.setItem(LAYOUT_KEY, failedValue);
    await expect(flushPending()).rejects.toThrow('Quota exceeded');

    // A second flushPending with no new writes resolves cleanly (error was cleared).
    await expect(flushPending()).resolves.toBeUndefined();
    expect(localStorage.getItem(LAYOUT_KEY)).toBe(initialValue);

    // Retrying the exact same value is NOT skipped because lastKnown was not poisoned.
    protoSetItemSpy.mockClear();
    await storage.setItem(LAYOUT_KEY, failedValue);
    await expect(flushPending()).resolves.toBeUndefined();
    expect(localStorage.getItem(LAYOUT_KEY)).toBe(failedValue);
    expect(protoSetItemSpy).toHaveBeenCalledTimes(1);

    // Once persisted, writing the same value again IS skipped.
    protoSetItemSpy.mockClear();
    await storage.setItem(LAYOUT_KEY, failedValue);
    await flushPending();
    expect(protoSetItemSpy).not.toHaveBeenCalled();

    protoSetItemSpy.mockRestore();
    warnSpy.mockRestore();
  });

  it('does not skip reverting to lastKnown while a newer value is pending or in flight', async () => {
    await flushPending();
    const v1 = JSON.stringify({ version: 1 });
    const v2 = JSON.stringify({ version: 2 });

    await storage.setItem(LAYOUT_KEY, v1);
    await flushPending();

    // Trigger leading edge with an intermediate value, then queue v2 in pending, then revert to v1.
    await storage.setItem(LAYOUT_KEY, JSON.stringify({ version: 0 }));
    await storage.setItem(LAYOUT_KEY, v2);
    // Duplicate pending value is skipped.
    await storage.setItem(LAYOUT_KEY, v2);
    // Reverting back to v1 while key is dirty (pending) must NOT be skipped.
    await storage.setItem(LAYOUT_KEY, v1);

    vi.advanceTimersByTime(PERSIST_DEBOUNCE_MS);
    await flushPending();
    expect(localStorage.getItem(LAYOUT_KEY)).toBe(v1);
  });

  it('recovers cleanly on subsequent saves after a background pagehide flush failure', async () => {
    await flushPending();
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const protoSetItemSpy = vi.spyOn(Storage.prototype, 'setItem').mockImplementationOnce(() => {
      throw new DOMException('Quota exceeded', 'QuotaExceededError');
    });

    const firstValue = JSON.stringify({ attempt: 1 });
    await storage.setItem(LAYOUT_KEY, firstValue);
    window.dispatchEvent(new Event('pagehide'));
    await flush();

    // Next save succeeds without wedging writeChain.
    const secondValue = JSON.stringify({ attempt: 2 });
    await storage.setItem(LAYOUT_KEY, secondValue);
    await expect(flushPending()).resolves.toBeUndefined();
    expect(localStorage.getItem(LAYOUT_KEY)).toBe(secondValue);

    protoSetItemSpy.mockRestore();
    warnSpy.mockRestore();
  });

  it('notifies onStorageWriteError listeners on write and remove failures and supports unsubscribe', async () => {
    await flushPending();
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const listener = vi.fn();
    const throwingListener = vi.fn(() => {
      throw new Error('listener boom');
    });
    const unsubThrowing = onStorageWriteError(throwingListener);
    const unsub = onStorageWriteError(listener);

    const writeErr = new DOMException('Write quota exceeded', 'QuotaExceededError');
    const protoSetSpy = vi.spyOn(Storage.prototype, 'setItem').mockImplementationOnce(() => {
      throw writeErr;
    });

    await storage.setItem(LAYOUT_KEY, JSON.stringify({ trigger: 'write-fail' }));
    await expect(flushPending()).rejects.toBe(writeErr);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenCalledWith(writeErr);
    expect(throwingListener).toHaveBeenCalledTimes(1);

    const removeErr = new Error('remove failed');
    const protoRemoveSpy = vi.spyOn(Storage.prototype, 'removeItem').mockImplementationOnce(() => {
      throw removeErr;
    });

    await storage.removeItem(LAYOUT_KEY);
    await expect(flushPending()).rejects.toBe(removeErr);
    expect(listener).toHaveBeenCalledTimes(2);
    expect(listener).toHaveBeenLastCalledWith(removeErr);

    unsub();
    unsubThrowing();

    const secondWriteErr = new Error('after unsubscribe');
    protoSetSpy.mockImplementationOnce(() => {
      throw secondWriteErr;
    });
    await storage.setItem(LAYOUT_KEY, JSON.stringify({ trigger: 'after-unsub' }));
    await expect(flushPending()).rejects.toBe(secondWriteErr);
    expect(listener).toHaveBeenCalledTimes(2);

    protoSetSpy.mockRestore();
    protoRemoveSpy.mockRestore();
    warnSpy.mockRestore();
  });

  it('preserves the final value on rapid setItem -> removeItem -> setItem with the same value within 250ms', async () => {
    const payload = JSON.stringify({ layout: 'restored-same-value' });

    // Sequence within a single debounce window, verified via timer drain.
    await storage.setItem(LAYOUT_KEY, payload);
    await storage.removeItem(LAYOUT_KEY);
    await storage.setItem(LAYOUT_KEY, payload);

    vi.advanceTimersByTime(PERSIST_DEBOUNCE_MS);
    await flush();
    expect(localStorage.getItem(LAYOUT_KEY)).toBe(payload);
    await expect(storage.getItem(LAYOUT_KEY)).resolves.toBe(payload);

    // After a clean flush, a rapid removeItem -> setItem with the prior value also preserves it via flushPending.
    await flushPending();
    await storage.removeItem(LAYOUT_KEY);
    await storage.setItem(LAYOUT_KEY, payload);
    await flushPending();
    expect(localStorage.getItem(LAYOUT_KEY)).toBe(payload);
    await expect(storage.getItem(LAYOUT_KEY)).resolves.toBe(payload);
  });

  it('reads, writes, and removes values through the chrome.storage.local backend', async () => {
    const chromeStore = new Map<string, string>();
    const chromeMock = {
      storage: {
        local: {
          get: vi.fn(async (key: string) => ({ [key]: chromeStore.get(key) })),
          set: vi.fn(async (items: Record<string, string>) => {
            for (const [k, v] of Object.entries(items)) chromeStore.set(k, v);
          }),
          remove: vi.fn(async (key: string) => {
            chromeStore.delete(key);
          }),
        },
      },
    };
    vi.stubGlobal('chrome', chromeMock);

    const value = JSON.stringify({ backend: 'chrome-local' });
    await storage.setItem(LAYOUT_KEY, value);
    await flushPending();
    expect(chromeMock.storage.local.set).toHaveBeenCalledWith({ [LAYOUT_KEY]: value });
    expect(chromeStore.get(LAYOUT_KEY)).toBe(value);
    await expect(storage.getItem(LAYOUT_KEY)).resolves.toBe(value);
    expect(chromeMock.storage.local.get).toHaveBeenCalledWith(LAYOUT_KEY);

    await storage.removeItem(LAYOUT_KEY);
    await flushPending();
    expect(chromeMock.storage.local.remove).toHaveBeenCalledWith(LAYOUT_KEY);
    expect(chromeStore.has(LAYOUT_KEY)).toBe(false);
    await expect(storage.getItem(LAYOUT_KEY)).resolves.toBeNull();
  });
});
