import { beforeEach, describe, expect, it } from 'vitest';
import { LAYOUT_STORAGE_KEY } from '../utils/storage';
import { useLayoutStore } from './layoutStore';
import { PERSIST_VERSION } from './migrations';

const initialLayoutState = useLayoutStore.getState();

function resetStore() {
  useLayoutStore.setState(
    {
      ...initialLayoutState,
      isEditMode: false,
      isZenMode: false,
      contextMenuTarget: null,
      openFolderId: null,
      hasHydrated: true,
    },
    true,
  );
}

describe('layoutStore Zen mode state', () => {
  beforeEach(() => {
    resetStore();
  });

  it('defaults isZenMode to false and toggles cleanly', () => {
    expect(useLayoutStore.getState().isZenMode).toBe(false);

    useLayoutStore.getState().toggleZenMode();
    expect(useLayoutStore.getState().isZenMode).toBe(true);

    useLayoutStore.getState().toggleZenMode();
    expect(useLayoutStore.getState().isZenMode).toBe(false);
  });

  it('exits edit mode and clears open context menu and folder when entering Zen mode', () => {
    useLayoutStore.setState({
      isEditMode: true,
      contextMenuTarget: { type: 'layout-item', itemId: 'clock' },
      openFolderId: 'folder-1',
    });

    useLayoutStore.getState().setZenMode(true);

    const state = useLayoutStore.getState();
    expect(state.isZenMode).toBe(true);
    expect(state.isEditMode).toBe(false);
    expect(state.contextMenuTarget).toBeNull();
    expect(state.openFolderId).toBeNull();
  });

  it('exits Zen mode if edit mode is explicitly enabled', () => {
    useLayoutStore.getState().setZenMode(true);
    expect(useLayoutStore.getState().isZenMode).toBe(true);

    useLayoutStore.getState().toggleEditMode();
    expect(useLayoutStore.getState().isEditMode).toBe(true);
    expect(useLayoutStore.getState().isZenMode).toBe(false);
  });

  it('includes isZenMode in persisted slice and restores safely from legacy snapshots', async () => {
    const partialize = useLayoutStore.persist.getOptions().partialize;
    expect(partialize).toBeDefined();

    useLayoutStore.getState().setZenMode(true);
    const persistedSlice = partialize!(useLayoutStore.getState()) as { isZenMode?: boolean };
    expect(persistedSlice.isZenMode).toBe(true);

    const merge = useLayoutStore.persist.getOptions().merge!;
    const legacyMerged = merge(
      {
        pages: initialLayoutState.pages,
      },
      useLayoutStore.getState(),
    );
    expect(legacyMerged.isZenMode).toBe(false);

    const zenMerged = merge(
      {
        pages: initialLayoutState.pages,
        isZenMode: true,
      },
      { ...useLayoutStore.getState(), isZenMode: false },
    );
    expect(zenMerged.isZenMode).toBe(true);
    expect(LAYOUT_STORAGE_KEY).toBe('shining-layout-storage');
    expect(PERSIST_VERSION).toBe(6);
  });
});
