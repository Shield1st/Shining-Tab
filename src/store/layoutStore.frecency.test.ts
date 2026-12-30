import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { MAX_SHORTCUT_LAUNCH_HISTORY, useLayoutStore } from './layoutStore';
import { useToastStore } from './toastStore';

const initialState = useLayoutStore.getState();

function resetStores() {
  useToastStore.getState().toasts.forEach((t) => useToastStore.getState().remove(t.id));
  useToastStore.setState({ toasts: [] });
  useLayoutStore.setState(
    {
      ...initialState,
      pages: [
        [
          {
            i: 'sc-github',
            x: 0,
            y: 0,
            w: 1,
            h: 1,
            type: 'shortcut',
            data: { title: 'GitHub', url: 'https://github.com' },
          },
          {
            i: 'folder-dev',
            x: 1,
            y: 0,
            w: 1,
            h: 1,
            type: 'folder',
            data: {
              title: '常用工具',
              items: [
                { id: 'sc-mdn', title: 'MDN', url: 'https://developer.mozilla.org' },
                { id: 'sc-vite', title: 'Vite', url: 'https://vite.dev' },
              ],
            },
          },
        ],
        [
          {
            i: 'sc-page2',
            x: 0,
            y: 0,
            w: 1,
            h: 1,
            type: 'shortcut',
            data: { title: 'Linear', url: 'https://linear.app' },
          },
        ],
      ],
      pageMeta: [{ name: '' }, { name: '' }],
      currentPage: 0,
      shortcutLaunchHistory: {},
    },
    true,
  );
}

describe('layoutStore shortcut launch history', () => {
  beforeEach(() => {
    resetStores();
  });

  afterEach(() => {
    resetStores();
  });

  it('records launch counts and timestamps and ignores blank shortcut IDs', () => {
    const store = useLayoutStore.getState();
    store.recordShortcutLaunch('   ', 1000);
    expect(useLayoutStore.getState().shortcutLaunchHistory).toEqual({});

    store.recordShortcutLaunch('sc-github', 1000);
    store.recordShortcutLaunch('sc-github', 2500);
    expect(useLayoutStore.getState().shortcutLaunchHistory['sc-github']).toEqual({
      count: 2,
      lastUsedAt: 2500,
    });
  });

  it('bounds launch history to 100 entries by evicting the lowest-score oldest records', () => {
    const store = useLayoutStore.getState();
    const baseTime = 1_700_000_000_000;

    // Seed 100 entries where sc-0 is the oldest with count 1
    for (let i = 0; i < MAX_SHORTCUT_LAUNCH_HISTORY; i += 1) {
      store.recordShortcutLaunch(`sc-${i}`, baseTime + i * 60_000);
    }
    expect(Object.keys(useLayoutStore.getState().shortcutLaunchHistory)).toHaveLength(
      MAX_SHORTCUT_LAUNCH_HISTORY,
    );

    // Give sc-0 extra launches so sc-1 becomes the lowest-score oldest entry
    store.recordShortcutLaunch('sc-0', baseTime + 200 * 60_000);
    store.recordShortcutLaunch('sc-0', baseTime + 201 * 60_000);

    // Adding a 101st distinct entry evicts sc-1 while keeping sc-0 and the new entry
    store.recordShortcutLaunch('sc-new', baseTime + 202 * 60_000);

    const history = useLayoutStore.getState().shortcutLaunchHistory;
    expect(Object.keys(history)).toHaveLength(MAX_SHORTCUT_LAUNCH_HISTORY);
    expect(history['sc-1']).toBeUndefined();
    expect(history['sc-0']).toBeDefined();
    expect(history['sc-new']).toEqual({ count: 1, lastUsedAt: baseTime + 202 * 60_000 });
  });

  it('prunes launch history on shortcut and folder deletion and restores it on undo', () => {
    const store = useLayoutStore.getState();
    store.recordShortcutLaunch('sc-github', 1000);
    store.recordShortcutLaunch('sc-mdn', 2000);
    store.recordShortcutLaunch('sc-vite', 3000);

    // Deleting a single shortcut removes its launch history entry
    store.removeItem('sc-github');
    expect(useLayoutStore.getState().shortcutLaunchHistory['sc-github']).toBeUndefined();
    expect(useLayoutStore.getState().shortcutLaunchHistory['sc-mdn']).toBeDefined();

    // Clicking Undo restores both the shortcut and its launch history
    const undoToast = useToastStore.getState().toasts.at(-1);
    undoToast?.onAction?.();
    expect(useLayoutStore.getState().shortcutLaunchHistory['sc-github']).toEqual({
      count: 1,
      lastUsedAt: 1000,
    });

    // Deleting a shortcut inside a folder removes its launch history
    useLayoutStore.getState().removeShortcutFromFolder('folder-dev', 'sc-mdn');
    expect(useLayoutStore.getState().shortcutLaunchHistory['sc-mdn']).toBeUndefined();
    expect(useLayoutStore.getState().shortcutLaunchHistory['sc-vite']).toBeDefined();
  });

  it('prunes launch history for shortcuts on a deleted page', () => {
    const store = useLayoutStore.getState();
    store.recordShortcutLaunch('sc-github', 1000);
    store.recordShortcutLaunch('sc-page2', 2000);

    store.removePage(1);

    const history = useLayoutStore.getState().shortcutLaunchHistory;
    expect(history['sc-github']).toBeDefined();
    expect(history['sc-page2']).toBeUndefined();
  });
});
