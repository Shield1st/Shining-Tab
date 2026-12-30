// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_APPEARANCE,
  DEFAULT_GENERAL_CONFIG,
  DEFAULT_PRODUCTIVITY_STATE,
  DEFAULT_WALLPAPER_SETTINGS,
  DEFAULT_WIDGET_SETTINGS,
  LAYOUT_STORAGE_KEY,
  useLayoutStore,
  type LayoutItem,
} from './layoutStore';
import { PERSIST_VERSION } from './migrations';
import storage, { flushPending, PERSIST_DEBOUNCE_MS } from '../utils/storage';

const flushMicrotasks = async () => {
  for (let index = 0; index < 8; index += 1) await Promise.resolve();
};

const makeShortcut = (id: string, title: string, x = 0, y = 0): LayoutItem => ({
  i: id,
  x,
  y,
  w: 1,
  h: 1,
  type: 'shortcut',
  pinned: false,
  data: { title, url: `https://${id}.test`, iconMode: 'letter' },
});

const makeEnvelope = (overrides: Record<string, unknown> = {}) =>
  JSON.stringify({
    state: {
      pages: [[makeShortcut('sc-1', 'Initial')]],
      wallpaper: { ...DEFAULT_WALLPAPER_SETTINGS },
      appearance: { ...DEFAULT_APPEARANCE },
      widgets: { ...DEFAULT_WIDGET_SETTINGS },
      productivity: { ...DEFAULT_PRODUCTIVITY_STATE },
      general: { ...DEFAULT_GENERAL_CONFIG },
      ...overrides,
    },
    version: PERSIST_VERSION,
  });

describe('layoutStore cross-tab storage sync and local currentPage', () => {
  let storageSetSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(async () => {
    vi.useFakeTimers();
    localStorage.clear();
    await flushPending();
    const seed = makeEnvelope({
      pages: [[makeShortcut('sc-p0', 'Page0')], [makeShortcut('sc-p1', 'Page1')], [makeShortcut('sc-p2', 'Page2')]],
    });
    localStorage.setItem(LAYOUT_STORAGE_KEY, seed);
    await useLayoutStore.persist.rehydrate();
    useLayoutStore.setState({ currentPage: 0, hasHydrated: true });
    await flushPending();
    storageSetSpy = vi.spyOn(storage, 'setItem');
  });

  afterEach(async () => {
    storageSetSpy.mockRestore();
    await flushPending();
    vi.useRealTimers();
  });

  it('rehydrates external changes from another tab without calling storage.setItem', async () => {
    const externalPayload = makeEnvelope({
      pages: [
        [makeShortcut('sc-p0', 'Page0'), makeShortcut('sc-from-tab-a', 'FromTabA', 2, 0)],
        [makeShortcut('sc-p1', 'Page1')],
        [makeShortcut('sc-p2', 'Page2')],
      ],
      wallpaper: { ...DEFAULT_WALLPAPER_SETTINGS, blur: 12 },
    });

    localStorage.setItem(LAYOUT_STORAGE_KEY, externalPayload);
    window.dispatchEvent(
      new StorageEvent('storage', {
        key: LAYOUT_STORAGE_KEY,
        newValue: externalPayload,
      }),
    );
    await flushMicrotasks();

    const state = useLayoutStore.getState();
    expect(state.pages[0].some((item) => item.i === 'sc-from-tab-a')).toBe(true);
    expect(state.wallpaper.blur).toBe(12);
    expect(storageSetSpy).not.toHaveBeenCalled();
  });

  it('keeps currentPage tab-local and never writes to storage when switching pages', async () => {
    // Also verify after rehydrating a legacy/backup payload that still carries currentPage: 0.
    const legacyPayload = makeEnvelope({
      pages: [[makeShortcut('sc-p0', 'Page0')], [makeShortcut('sc-p1', 'Page1')]],
      currentPage: 0,
    });
    localStorage.setItem(LAYOUT_STORAGE_KEY, legacyPayload);
    window.dispatchEvent(
      new StorageEvent('storage', {
        key: LAYOUT_STORAGE_KEY,
        newValue: legacyPayload,
      }),
    );
    await flushMicrotasks();
    storageSetSpy.mockClear();

    useLayoutStore.getState().setCurrentPage(1);
    vi.advanceTimersByTime(PERSIST_DEBOUNCE_MS);
    await flushPending();

    expect(useLayoutStore.getState().currentPage).toBe(1);
    expect(storageSetSpy).not.toHaveBeenCalled();

    // Persisted partialized payload must omit currentPage when a real edit is saved.
    useLayoutStore.getState().setWallpaperSettings({ blur: 8 });
    vi.advanceTimersByTime(PERSIST_DEBOUNCE_MS);
    await flushPending();

    const stored = JSON.parse(localStorage.getItem(LAYOUT_STORAGE_KEY)!) as {
      state: Record<string, unknown>;
    };
    expect('currentPage' in stored.state).toBe(false);
    expect(useLayoutStore.getState().currentPage).toBe(1);
  });

  it('preserves local currentPage when pages remain valid and clamps when external rehydration shrinks pages', async () => {
    useLayoutStore.getState().setCurrentPage(2);
    expect(useLayoutStore.getState().currentPage).toBe(2);

    // Another tab edits page 0 while keeping 3 pages -> local currentPage stays at 2.
    const stillThreePages = makeEnvelope({
      pages: [
        [makeShortcut('sc-p0', 'UpdatedPage0')],
        [makeShortcut('sc-p1', 'Page1')],
        [makeShortcut('sc-p2', 'Page2')],
      ],
    });
    localStorage.setItem(LAYOUT_STORAGE_KEY, stillThreePages);
    window.dispatchEvent(
      new StorageEvent('storage', {
        key: LAYOUT_STORAGE_KEY,
        newValue: stillThreePages,
      }),
    );
    await flushMicrotasks();
    expect(useLayoutStore.getState().currentPage).toBe(2);
    expect(useLayoutStore.getState().pages[0][0].data?.title).toBe('UpdatedPage0');

    // Another tab deletes page 3 -> local currentPage clamps from 2 to 1.
    const shrunkToTwoPages = makeEnvelope({
      pages: [[makeShortcut('sc-p0', 'UpdatedPage0')], [makeShortcut('sc-p1', 'Page1')]],
    });
    localStorage.setItem(LAYOUT_STORAGE_KEY, shrunkToTwoPages);
    window.dispatchEvent(
      new StorageEvent('storage', {
        key: LAYOUT_STORAGE_KEY,
        newValue: shrunkToTwoPages,
      }),
    );
    await flushMicrotasks();
    expect(useLayoutStore.getState().pages).toHaveLength(2);
    expect(useLayoutStore.getState().currentPage).toBe(1);
    expect(storageSetSpy).not.toHaveBeenCalled();
  });

  it('skips external rehydration while local debounced writes are unflushed and batches rapid slider updates into at most 2 writes', async () => {
    const localSetItemSpy = vi.spyOn(localStorage, 'setItem');
    localSetItemSpy.mockClear();

    for (let blur = 1; blur <= 15; blur += 1) {
      useLayoutStore.getState().setWallpaperSettings({ blur });
    }

    // Leading edge wrote at most once; trailing write is still pending.
    expect(localSetItemSpy.mock.calls.length).toBeLessThanOrEqual(1);

    // An external event arriving mid-burst is ignored so local slider state is not clobbered.
    const competingExternal = makeEnvelope({
      wallpaper: { ...DEFAULT_WALLPAPER_SETTINGS, blur: 0 },
    });
    window.dispatchEvent(
      new StorageEvent('storage', {
        key: LAYOUT_STORAGE_KEY,
        newValue: competingExternal,
      }),
    );
    await flushMicrotasks();
    expect(useLayoutStore.getState().wallpaper.blur).toBe(15);

    vi.advanceTimersByTime(PERSIST_DEBOUNCE_MS);
    await flushPending();

    expect(localSetItemSpy.mock.calls.length).toBeLessThanOrEqual(2);
    const persisted = JSON.parse(localStorage.getItem(LAYOUT_STORAGE_KEY)!) as {
      state: { wallpaper: { blur: number } };
    };
    expect(persisted.state.wallpaper.blur).toBe(15);
    localSetItemSpy.mockRestore();
  });

  it('adopts a restored backup payload written by another tab without writing back', async () => {
    const restoredBackup = makeEnvelope({
      pages: [[makeShortcut('sc-restored', 'RestoredFromBackup', 4, 2)]],
      currentPage: 0,
      general: { ...DEFAULT_GENERAL_CONFIG, openInNewTab: false },
    });

    useLayoutStore.getState().setCurrentPage(2);
    storageSetSpy.mockClear();

    localStorage.setItem(LAYOUT_STORAGE_KEY, restoredBackup);
    window.dispatchEvent(
      new StorageEvent('storage', {
        key: LAYOUT_STORAGE_KEY,
        newValue: restoredBackup,
      }),
    );
    await flushMicrotasks();

    expect(useLayoutStore.getState().pages).toHaveLength(1);
    expect(useLayoutStore.getState().pages[0][0].i).toBe('sc-restored');
    expect(useLayoutStore.getState().general.openInNewTab).toBe(false);
    expect(useLayoutStore.getState().currentPage).toBe(0);
    expect(storageSetSpy).not.toHaveBeenCalled();
  });

  it('rehydrates useLayoutStore via chrome.storage.onChanged without echoing writes back', async () => {
    type ChangeListener = (
      changes: Record<string, chrome.storage.StorageChange>,
      areaName: string,
    ) => void;
    const chromeListeners = new Set<ChangeListener>();
    const chromeStore = new Map<string, string>();
    const initial = makeEnvelope({
      pages: [[makeShortcut('sc-init', 'Init')], [makeShortcut('sc-p1', 'P1')]],
    });
    chromeStore.set(LAYOUT_STORAGE_KEY, initial);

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
        onChanged: {
          addListener: vi.fn((fn: ChangeListener) => chromeListeners.add(fn)),
          removeListener: vi.fn((fn: ChangeListener) => chromeListeners.delete(fn)),
        },
      },
    };

    vi.stubGlobal('chrome', chromeMock);
    vi.resetModules();

    try {
      const freshStoreModule = await import('./layoutStore');
      await freshStoreModule.useLayoutStore.persist.rehydrate();
      await flushMicrotasks();

      freshStoreModule.useLayoutStore.getState().setCurrentPage(1);
      chromeMock.storage.local.set.mockClear();

      // External tab deletes page 2 and adds a shortcut on page 1.
      const nextPayload = makeEnvelope({
        pages: [[makeShortcut('sc-init', 'Init'), makeShortcut('sc-ext', 'Ext', 3, 0)]],
      });
      chromeStore.set(LAYOUT_STORAGE_KEY, nextPayload);
      for (const fn of chromeListeners) {
        fn({ [LAYOUT_STORAGE_KEY]: { oldValue: initial, newValue: nextPayload } }, 'local');
      }
      await flushMicrotasks();

      const state = freshStoreModule.useLayoutStore.getState();
      expect(state.pages).toHaveLength(1);
      expect(state.pages[0].some((item) => item.i === 'sc-ext')).toBe(true);
      expect(state.currentPage).toBe(0);
      expect(chromeMock.storage.local.set).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
      vi.resetModules();
    }
  });
});
