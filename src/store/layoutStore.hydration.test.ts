// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PERSIST_DEBOUNCE_MS } from '../utils/storage';

const LAYOUT_STORAGE_KEY = 'shining-layout-storage';

const flushMicrotasks = async () => {
  for (let index = 0; index < 8; index += 1) await Promise.resolve();
};

describe('layoutStore hydration error recovery', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
    vi.resetModules();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    vi.resetModules();
  });

  it('unblocks hydration on corrupt JSON without overwriting persisted storage', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const corruptRaw = '{not valid json';
    localStorage.setItem(LAYOUT_STORAGE_KEY, corruptRaw);

    const storeModule = await import('./layoutStore');
    const storageModule = await import('../utils/storage');
    await flushMicrotasks();
    vi.advanceTimersByTime(PERSIST_DEBOUNCE_MS);
    await storageModule.flushPending();

    const state = storeModule.useLayoutStore.getState();
    expect(state.hasHydrated).toBe(true);
    expect(state.pages.length).toBeGreaterThanOrEqual(1);
    expect(warnSpy).toHaveBeenCalledWith(
      '[layoutStore] failed to rehydrate storage',
      expect.any(SyntaxError),
    );
    expect(localStorage.getItem(LAYOUT_STORAGE_KEY)).toBe(corruptRaw);

    // Non-persisted local changes must also leave corrupt storage intact.
    state.setCurrentPage(0);
    vi.advanceTimersByTime(PERSIST_DEBOUNCE_MS);
    await storageModule.flushPending();
    expect(localStorage.getItem(LAYOUT_STORAGE_KEY)).toBe(corruptRaw);
  });

  it('unblocks hydration when storage backend read fails', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const readError = new Error('storage read failed');
    const chromeMock = {
      storage: {
        local: {
          get: vi.fn(async () => {
            throw readError;
          }),
          set: vi.fn(async () => undefined),
          remove: vi.fn(async () => undefined),
        },
        onChanged: {
          addListener: vi.fn(),
          removeListener: vi.fn(),
        },
      },
    };
    vi.stubGlobal('chrome', chromeMock);

    const storeModule = await import('./layoutStore');
    await flushMicrotasks();

    const state = storeModule.useLayoutStore.getState();
    expect(state.hasHydrated).toBe(true);
    expect(state.pages.length).toBeGreaterThanOrEqual(1);
    expect(warnSpy).toHaveBeenCalledWith('[storage] read failed', readError);
  });

  it('preserves store methods when persisted storage contains crafted store action keys', async () => {
    localStorage.setItem(
      LAYOUT_STORAGE_KEY,
      JSON.stringify({
        state: {
          pages: [
            [
              {
                i: 'sc-1',
                x: 2,
                y: 2,
                w: 1,
                h: 1,
                type: 'shortcut',
                data: { title: 'Safe', url: 'https://example.com' },
              },
            ],
          ],
          currentPage: 0,
          getVisibleLayout: 'corrupted',
          addItem: 123,
          setHydrated: null,
        },
        version: 5,
      }),
    );

    const storeModule = await import('./layoutStore');
    await flushMicrotasks();

    const state = storeModule.useLayoutStore.getState();
    expect(state.hasHydrated).toBe(true);
    expect(typeof state.getVisibleLayout).toBe('function');
    expect(typeof state.addItem).toBe('function');
    expect(typeof state.setHydrated).toBe('function');
    expect(state.getVisibleLayout().map((item) => item.i)).toEqual(['sc-1']);

    // Direct merge guard check
    const merged = storeModule.mergePersistedLayoutState(
      { getVisibleLayout: 'pwned', addItem: false, setHydrated: 'nope', pages: state.pages },
      state,
    );
    expect(typeof merged.getVisibleLayout).toBe('function');
    expect(typeof merged.addItem).toBe('function');
    expect(typeof merged.setHydrated).toBe('function');
  });
});
