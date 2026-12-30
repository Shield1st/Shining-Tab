// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { useLayoutStore } from '../store/layoutStore';
import { GridWrapper } from './GridWrapper';
import { resetOverlayStackForTests } from '../utils/overlayGuard';

const initialLayoutState = useLayoutStore.getState();

function resetStore(overrides: Partial<ReturnType<typeof useLayoutStore.getState>> = {}) {
  useLayoutStore.setState(
    {
      ...initialLayoutState,
      hasHydrated: true,
      isEditMode: false,
      isZenMode: false,
      isSettingsOpen: false,
      isProductivityOpen: false,
      isAddShortcutOpen: false,
      isDeletePageDialogOpen: false,
      isCommandPaletteOpen: false,
      openFolderId: null,
      contextMenuTarget: null,
      draggingFolderShortcut: null,
      currentPage: 0,
      pages: [
        [{ i: 'clock-1', x: 0, y: 0, w: 2, h: 2, type: 'clock', pinned: true }],
        [],
        [],
      ],
      ...overrides,
    },
    true,
  );
}

describe('GridWrapper wheel page-switch guards', () => {
  beforeEach(() => {
    resetOverlayStackForTests();
    resetStore();
    if (typeof globalThis.ResizeObserver === 'undefined') {
      globalThis.ResizeObserver = class ResizeObserver {
        observe() {}
        unobserve() {}
        disconnect() {}
      };
    }
  });

  afterEach(() => {
    cleanup();
    resetOverlayStackForTests();
    vi.restoreAllMocks();
  });

  it('switches pages on wheel events when no overlay is open and target is not scrollable', () => {
    render(<GridWrapper />);

    window.dispatchEvent(new WheelEvent('wheel', { deltaY: 100, bubbles: true }));
    expect(useLayoutStore.getState().currentPage).toBe(1);
  });

  it('ignores wheel events when SettingsPanel or ShortcutFolderPanel is open', () => {
    resetStore({ isSettingsOpen: true });
    render(<GridWrapper />);

    window.dispatchEvent(new WheelEvent('wheel', { deltaY: 120, bubbles: true }));
    expect(useLayoutStore.getState().currentPage).toBe(0);

    useLayoutStore.setState({ isSettingsOpen: false, openFolderId: 'folder-1' });
    window.dispatchEvent(new WheelEvent('wheel', { deltaY: 120, bubbles: true }));
    expect(useLayoutStore.getState().currentPage).toBe(0);
  });

  it('ignores wheel events originating inside a scrollable ancestor container', () => {
    render(<GridWrapper />);

    const scrollBox = document.createElement('div');
    scrollBox.style.overflowY = 'auto';
    Object.defineProperty(scrollBox, 'scrollHeight', { configurable: true, value: 800 });
    Object.defineProperty(scrollBox, 'clientHeight', { configurable: true, value: 300 });
    const inner = document.createElement('div');
    scrollBox.appendChild(inner);
    document.body.appendChild(scrollBox);

    inner.dispatchEvent(new WheelEvent('wheel', { deltaY: 120, bubbles: true }));
    expect(useLayoutStore.getState().currentPage).toBe(0);

    scrollBox.remove();
  });

  it('ignores wheel events when isZenMode is true', () => {
    resetStore({ isZenMode: true });
    render(<GridWrapper />);

    window.dispatchEvent(new WheelEvent('wheel', { deltaY: 120, bubbles: true }));
    expect(useLayoutStore.getState().currentPage).toBe(0);
  });
});
