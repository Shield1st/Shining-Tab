/**
 * Minimal promise wrapper over IndexedDB for the wallpaper library.
 * CORE MODULE (docs/redesign/DESIGN.md §9).
 *
 * Rule for callers: inside `run(...)` only await requests made through the given `Tx`.
 * Awaiting anything else (fetch, FileReader, timers) lets the transaction auto-commit.
 */

export const WALLPAPER_DB_NAME = 'shining-wallpaper';
const DB_VERSION = 1;

export const STORE_META = 'meta';
export const STORE_BLOBS = 'blobs';
export const STORE_THUMBS = 'thumbs';
export const STORE_STATE = 'state';
export type StoreName = typeof STORE_META | typeof STORE_BLOBS | typeof STORE_THUMBS | typeof STORE_STATE;
export const ALL_STORES: StoreName[] = [STORE_META, STORE_BLOBS, STORE_THUMBS, STORE_STATE];

const request = <T>(req: IDBRequest<T>): Promise<T> =>
  new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });

export interface Tx {
  get<T>(store: StoreName, key: IDBValidKey): Promise<T | undefined>;
  getAll<T>(store: StoreName): Promise<T[]>;
  put(store: StoreName, value: unknown, key?: IDBValidKey): Promise<void>;
  delete(store: StoreName, key: IDBValidKey): Promise<void>;
  clear(store: StoreName): Promise<void>;
}

export interface WallpaperDb {
  run<T>(stores: StoreName[], mode: IDBTransactionMode, fn: (tx: Tx) => Promise<T>): Promise<T>;
}

const isInvalidStateError = (error: unknown): boolean =>
  typeof error === 'object' &&
  error !== null &&
  'name' in error &&
  (error as { name?: unknown }).name === 'InvalidStateError';

export const openWallpaperDb = (
  factory: IDBFactory = indexedDB,
  name: string = WALLPAPER_DB_NAME,
): WallpaperDb => {
  let dbPromise: Promise<IDBDatabase> | null = null;

  const open = (): Promise<IDBDatabase> => {
    if (dbPromise) return dbPromise;
    let req: IDBOpenDBRequest;
    try {
      req = factory.open(name, DB_VERSION);
    } catch (error) {
      dbPromise = null;
      return Promise.reject(error);
    }
    dbPromise = new Promise((resolve, reject) => {
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_META)) db.createObjectStore(STORE_META, { keyPath: 'id' });
        if (!db.objectStoreNames.contains(STORE_BLOBS)) db.createObjectStore(STORE_BLOBS);
        if (!db.objectStoreNames.contains(STORE_THUMBS)) db.createObjectStore(STORE_THUMBS);
        if (!db.objectStoreNames.contains(STORE_STATE)) db.createObjectStore(STORE_STATE);
      };
      req.onsuccess = () => {
        const db = req.result;
        db.onversionchange = () => {
          db.close();
          dbPromise = null;
        };
        db.onclose = () => {
          dbPromise = null;
        };
        resolve(db);
      };
      req.onerror = () => {
        dbPromise = null;
        reject(req.error);
      };
      req.onblocked = () => {
        dbPromise = null;
        reject(new Error('壁纸数据库被占用，请关闭其它新标签页后重试'));
      };
    });
    return dbPromise;
  };

  const openTransaction = async (
    stores: StoreName[],
    mode: IDBTransactionMode,
  ): Promise<IDBTransaction> => {
    let db = await open();
    try {
      return db.transaction(stores, mode);
    } catch (error) {
      if (!isInvalidStateError(error)) throw error;
      dbPromise = null;
      db = await open();
      return db.transaction(stores, mode);
    }
  };

  const run = async <T>(
    stores: StoreName[],
    mode: IDBTransactionMode,
    fn: (tx: Tx) => Promise<T>,
  ): Promise<T> => {
    const transaction = await openTransaction(stores, mode);
    const done = new Promise<void>((resolve, reject) => {
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error ?? new Error('IndexedDB transaction aborted'));
    });

    const tx: Tx = {
      get: <V>(store: StoreName, key: IDBValidKey) =>
        request(transaction.objectStore(store).get(key)) as Promise<V | undefined>,
      getAll: <V>(store: StoreName) => request(transaction.objectStore(store).getAll()) as Promise<V[]>,
      put: async (store, value, key) => {
        await request(transaction.objectStore(store).put(value, key));
      },
      delete: async (store, key) => {
        await request(transaction.objectStore(store).delete(key));
      },
      clear: async (store) => {
        await request(transaction.objectStore(store).clear());
      },
    };

    let result: T;
    try {
      result = await fn(tx);
    } catch (error) {
      try {
        transaction.abort();
      } catch {
        // already finished
      }
      await done.catch(() => undefined);
      throw error;
    }
    await done;
    return result;
  };

  return { run };
};
