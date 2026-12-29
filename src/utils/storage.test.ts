// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import storage, { flushPending, PERSIST_DEBOUNCE_MS } from './storage';

const flush = async () => {
  for (let index = 0; index < 6; index += 1) await Promise.resolve();
};

describe('debounced persist storage', () => {
  let setItemSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
    setItemSpy = vi.spyOn(localStorage, 'setItem');
  });

  afterEach(() => {
    vi.useRealTimers();
    setItemSpy.mockRestore();
  });

  it('B8 batches 20 rapid changes into at most 2 writes and keeps the last value', async () => {
    for (let index = 0; index < 20; index += 1) {
      await storage.setItem('shining-layout-storage', JSON.stringify({ index }));
    }

    // Leading edge: the first change is written immediately.
    expect(setItemSpy.mock.calls.length).toBeLessThanOrEqual(1);

    vi.advanceTimersByTime(PERSIST_DEBOUNCE_MS);
    await flush();

    expect(setItemSpy.mock.calls.length).toBeLessThanOrEqual(2);
    expect(JSON.parse(localStorage.getItem('shining-layout-storage')!).index).toBe(19);
  });

  it('B8 flushes the last change immediately on pagehide', async () => {
    await storage.setItem('shining-layout-storage', JSON.stringify({ value: 'before-hide' }));

    window.dispatchEvent(new Event('pagehide'));
    await flush();

    expect(JSON.parse(localStorage.getItem('shining-layout-storage')!).value).toBe('before-hide');
  });

  it('B8 flushes the last change when the tab becomes hidden', async () => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' });
    await storage.setItem('shining-layout-storage', JSON.stringify({ value: 'hidden' }));
    document.dispatchEvent(new Event('visibilitychange'));
    await flush();

    expect(JSON.parse(localStorage.getItem('shining-layout-storage')!).value).toBe('hidden');
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' });
  });

  it('B8 reads back a pending value before the debounce fires', async () => {
    await storage.setItem('shining-layout-storage', 'pending-value');
    await expect(storage.getItem('shining-layout-storage')).resolves.toBe('pending-value');
  });

  it('propagates backend write errors from flushPending and allows subsequent writes', async () => {
    await flushPending();
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const protoSetItemSpy = vi.spyOn(Storage.prototype, 'setItem').mockImplementationOnce(() => {
      throw new DOMException('Quota exceeded', 'QuotaExceededError');
    });

    await storage.setItem('shining-layout-storage', JSON.stringify({ value: 'fail-once' }));
    await expect(flushPending()).rejects.toThrow('Quota exceeded');

    await storage.setItem('shining-layout-storage', JSON.stringify({ value: 'fail-once' }));
    await expect(flushPending()).resolves.toBeUndefined();
    expect(JSON.parse(localStorage.getItem('shining-layout-storage')!).value).toBe('fail-once');

    protoSetItemSpy.mockRestore();
    warnSpy.mockRestore();
  });
});
