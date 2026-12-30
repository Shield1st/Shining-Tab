// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { useLayoutStore } from '../store/layoutStore';
import { GridWrapper } from './GridWrapper';
import { SettingsPanel } from '../components/SettingsPanel';
import { ShortcutFolderPanel } from '../components/ShortcutFolderPanel';
import { AddShortcutModal } from '../components/AddShortcutModal';
import { DeletePageDialog } from '../components/DeletePageDialog';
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
    if (typeof window.matchMedia !== 'function') {
      Object.defineProperty(window, 'matchMedia', {
        writable: true,
        value: vi.fn().mockImplementation((query: string) => ({
          matches: false,
          media: query,
          onchange: null,
          addListener: vi.fn(),
          removeListener: vi.fn(),
          addEventListener: vi.fn(),
          removeEventListener: vi.fn(),
          dispatchEvent: vi.fn(),
        })),
      });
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

  it('keeps currentPage at 0 when wheel deltaY=120 is dispatched over rendered SettingsPanel', () => {
    resetStore({
      isSettingsOpen: true,
      pages: [
        [{ i: 'clock-1', x: 0, y: 0, w: 2, h: 2, type: 'clock', pinned: true }],
        [],
      ],
    });
    render(
      <>
        <GridWrapper />
        <SettingsPanel />
      </>,
    );

    const drawer = screen.getByTestId('settings-drawer');
    expect(drawer.getAttribute('role')).toBe('dialog');
    expect(drawer.getAttribute('aria-modal')).toBe('true');
    expect(drawer.hasAttribute('data-overlay-surface')).toBe(true);

    drawer.dispatchEvent(new WheelEvent('wheel', { deltaY: 120, bubbles: true }));
    expect(useLayoutStore.getState().currentPage).toBe(0);
  });

  it('keeps currentPage at 0 and preserves openFolderId when wheel deltaY=120 is dispatched over a 16-item ShortcutFolderPanel', () => {
    const items = Array.from({ length: 16 }, (_, index) => ({
      id: `sc-${index + 1}`,
      title: `Site ${index + 1}`,
      url: `https://example${index + 1}.com`,
      iconMode: 'letter' as const,
    }));

    resetStore({
      openFolderId: 'folder-1',
      pages: [
        [
          {
            i: 'folder-1',
            x: 0,
            y: 0,
            w: 1,
            h: 1,
            type: 'folder',
            data: { title: '常用工具', items },
          },
        ],
        [],
      ],
    });

    render(
      <>
        <GridWrapper />
        <ShortcutFolderPanel />
      </>,
    );

    const folderDialog = screen.getByRole('dialog', { name: '常用工具' });
    expect(folderDialog.getAttribute('aria-modal')).toBe('true');
    expect(folderDialog.hasAttribute('data-overlay-surface')).toBe(true);

    folderDialog.dispatchEvent(new WheelEvent('wheel', { deltaY: 120, bubbles: true }));
    expect(useLayoutStore.getState().currentPage).toBe(0);
    expect(useLayoutStore.getState().openFolderId).toBe('folder-1');
  });

  it('keeps currentPage at 0 when wheel deltaY=120 is dispatched over rendered AddShortcutModal and DeletePageDialog', () => {
    resetStore({
      isAddShortcutOpen: true,
      pages: [
        [{ i: 'clock-1', x: 0, y: 0, w: 2, h: 2, type: 'clock', pinned: true }],
        [],
      ],
    });

    const { rerender } = render(
      <>
        <GridWrapper />
        <AddShortcutModal />
        <DeletePageDialog />
      </>,
    );

    const addModal = screen.getByRole('dialog');
    expect(addModal.getAttribute('aria-modal')).toBe('true');
    expect(addModal.hasAttribute('data-overlay-surface')).toBe(true);

    addModal.dispatchEvent(new WheelEvent('wheel', { deltaY: 120, bubbles: true }));
    expect(useLayoutStore.getState().currentPage).toBe(0);

    useLayoutStore.setState({ isAddShortcutOpen: false, isDeletePageDialogOpen: true });
    rerender(
      <>
        <GridWrapper />
        <AddShortcutModal />
        <DeletePageDialog />
      </>,
    );

    const deleteDialog = screen.getByRole('dialog', { name: '删除页面' });
    expect(deleteDialog.getAttribute('aria-modal')).toBe('true');
    expect(deleteDialog.hasAttribute('data-overlay-surface')).toBe(true);

    deleteDialog.dispatchEvent(new WheelEvent('wheel', { deltaY: 120, bubbles: true }));
    expect(useLayoutStore.getState().currentPage).toBe(0);
  });

  it('ignores wheel events when isZenMode is true', () => {
    resetStore({ isZenMode: true });
    render(<GridWrapper />);

    window.dispatchEvent(new WheelEvent('wheel', { deltaY: 120, bubbles: true }));
    expect(useLayoutStore.getState().currentPage).toBe(0);
  });
});
