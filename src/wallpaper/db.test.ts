import { describe, expect, it, vi } from 'vitest';
import { IDBFactory } from 'fake-indexeddb';
import { openWallpaperDb, STORE_STATE } from './db';

describe('openWallpaperDb error recovery', () => {
  it('resets cached dbPromise when factory.open throws synchronously so a later call succeeds', async () => {
    const realFactory = new IDBFactory();
    let shouldThrow = true;
    const factory = {
      open: vi.fn((name: string, version?: number) => {
        if (shouldThrow) {
          shouldThrow = false;
          throw new DOMException('IndexedDB blocked', 'SecurityError');
        }
        return realFactory.open(name, version);
      }),
    } as unknown as IDBFactory;

    const db = openWallpaperDb(factory, 'sync-throw-recovery');

    await expect(
      db.run([STORE_STATE], 'readonly', (tx) => tx.get(STORE_STATE, 'k')),
    ).rejects.toThrow('IndexedDB blocked');

    await db.run([STORE_STATE], 'readwrite', (tx) => tx.put(STORE_STATE, 'ok', 'k'));
    await expect(
      db.run([STORE_STATE], 'readonly', (tx) => tx.get<string>(STORE_STATE, 'k')),
    ).resolves.toBe('ok');
    expect(factory.open).toHaveBeenCalledTimes(2);
  });

  it('retries once on a new connection when db.transaction throws InvalidStateError', async () => {
    const realFactory = new IDBFactory();
    const openSpy = vi.spyOn(realFactory, 'open');
    const db = openWallpaperDb(realFactory, 'invalid-state-retry');

    await db.run([STORE_STATE], 'readwrite', (tx) => tx.put(STORE_STATE, 'v1', 'k'));
    expect(openSpy).toHaveBeenCalledTimes(1);

    // Simulate a stale/closing connection where db.transaction throws InvalidStateError
    // without having fired db.onclose yet.
    const firstDb = openSpy.mock.results[0]?.value?.result as IDBDatabase;
    const txSpy = vi.spyOn(firstDb, 'transaction').mockImplementationOnce(() => {
      throw new DOMException('The database connection is closing.', 'InvalidStateError');
    });

    await expect(
      db.run([STORE_STATE], 'readonly', (tx) => tx.get<string>(STORE_STATE, 'k')),
    ).resolves.toBe('v1');
    expect(txSpy).toHaveBeenCalledTimes(1);
    expect(openSpy).toHaveBeenCalledTimes(2);
  });

  it('stops after one retry when InvalidStateError persists', async () => {
    const fakeDb = {
      transaction: vi.fn(() => {
        throw new DOMException('The database connection is closing.', 'InvalidStateError');
      }),
      close: vi.fn(),
      onversionchange: null as (() => void) | null,
      onclose: null as (() => void) | null,
    } as unknown as IDBDatabase;

    const factory = {
      open: vi.fn(() => {
        const req = {
          result: fakeDb,
          error: null,
          onupgradeneeded: null as (() => void) | null,
          onsuccess: null as (() => void) | null,
          onerror: null as (() => void) | null,
          onblocked: null as (() => void) | null,
        };
        queueMicrotask(() => req.onsuccess?.());
        return req as unknown as IDBOpenDBRequest;
      }),
    } as unknown as IDBFactory;

    const db = openWallpaperDb(factory, 'persistent-invalid-state');

    await expect(
      db.run([STORE_STATE], 'readonly', (tx) => tx.get(STORE_STATE, 'k')),
    ).rejects.toThrow('The database connection is closing.');
    expect(factory.open).toHaveBeenCalledTimes(2);
    expect(fakeDb.transaction).toHaveBeenCalledTimes(2);
  });

  it('does not retry non-InvalidStateError transaction failures', async () => {
    const realFactory = new IDBFactory();
    const openSpy = vi.spyOn(realFactory, 'open');
    const db = openWallpaperDb(realFactory, 'non-invalid-state');

    await db.run([STORE_STATE], 'readwrite', (tx) => tx.put(STORE_STATE, 'v1', 'k'));
    const firstDb = openSpy.mock.results[0]?.value?.result as IDBDatabase;
    vi.spyOn(firstDb, 'transaction').mockImplementationOnce(() => {
      throw new DOMException('Store not found', 'NotFoundError');
    });

    await expect(
      db.run([STORE_STATE], 'readonly', (tx) => tx.get(STORE_STATE, 'k')),
    ).rejects.toThrow('Store not found');
    expect(openSpy).toHaveBeenCalledTimes(1);
  });
});
