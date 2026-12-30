// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/react';
import { useLayoutStore } from '../store/layoutStore';
import { useGlobalShortcuts } from './useGlobalShortcuts';
import { registerOverlay, resetOverlayStackForTests } from '../utils/overlayGuard';

const initialLayoutState = useLayoutStore.getState();

function Harness({ onCloseAddMenu }: { onCloseAddMenu?: () => void }) {
  useGlobalShortcuts({ onCloseAddMenu });
  return (
    <div>
      <input data-search-input type="text" aria-label="搜索" />
      <input data-testid="other-input" type="text" />
      <button type="button" data-testid="canvas-btn">
        Canvas
      </button>
    </div>
  );
}

function resetStore(overrides: Partial<ReturnType<typeof useLayoutStore.getState>> = {}) {
  useLayoutStore.setState(
    {
      ...initialLayoutState,
      hasHydrated: true,
      isEditMode: false,
      isSettingsOpen: false,
      isProductivityOpen: false,
      isAddShortcutOpen: false,
      isDeletePageDialogOpen: false,
      isCommandPaletteOpen: false,
      isShortcutHelpOpen: false,
      openFolderId: null,
      contextMenuTarget: null,
      draggingFolderShortcut: null,
      currentPage: 0,
      pages: [[], [], []],
      ...overrides,
    },
    true,
  );
}

describe('useGlobalShortcuts', () => {
  beforeEach(() => {
    resetOverlayStackForTests();
    resetStore();
  });

  afterEach(() => {
    cleanup();
    resetOverlayStackForTests();
    vi.restoreAllMocks();
  });

  it('switches pages with ArrowLeft and ArrowRight on multi-page layouts and respects guards', () => {
    const { getByTestId } = render(<Harness />);

    fireEvent.keyDown(window, { key: 'ArrowRight' });
    expect(useLayoutStore.getState().currentPage).toBe(1);

    fireEvent.keyDown(window, { key: 'ArrowRight' });
    expect(useLayoutStore.getState().currentPage).toBe(2);

    // Clamps at last page
    fireEvent.keyDown(window, { key: 'ArrowRight' });
    expect(useLayoutStore.getState().currentPage).toBe(2);

    fireEvent.keyDown(window, { key: 'ArrowLeft' });
    expect(useLayoutStore.getState().currentPage).toBe(1);

    // Ignored when input is focused
    const otherInput = getByTestId('other-input');
    fireEvent.keyDown(otherInput, { key: 'ArrowLeft' });
    expect(useLayoutStore.getState().currentPage).toBe(1);

    // Ignored in edit mode
    useLayoutStore.setState({ isEditMode: true });
    fireEvent.keyDown(window, { key: 'ArrowLeft' });
    expect(useLayoutStore.getState().currentPage).toBe(1);

    // Ignored when overlay is open
    useLayoutStore.setState({ isEditMode: false, isSettingsOpen: true });
    fireEvent.keyDown(window, { key: 'ArrowLeft' });
    expect(useLayoutStore.getState().currentPage).toBe(1);
  });

  it('jumps directly to pages 0..4 with Alt+1..5 (key or Digit code) and respects bounds and guards', () => {
    const { getByTestId } = render(<Harness />);

    fireEvent.keyDown(window, { key: '3', altKey: true });
    expect(useLayoutStore.getState().currentPage).toBe(2);

    // macOS Option+1 produces '¡' with code 'Digit1'
    fireEvent.keyDown(window, { key: '¡', code: 'Digit1', altKey: true });
    expect(useLayoutStore.getState().currentPage).toBe(0);

    // Out of bounds page index (only 3 pages exist) does nothing
    fireEvent.keyDown(window, { key: '5', altKey: true });
    expect(useLayoutStore.getState().currentPage).toBe(0);

    // Blocked when input is focused
    const otherInput = getByTestId('other-input');
    fireEvent.keyDown(otherInput, { key: '2', altKey: true });
    expect(useLayoutStore.getState().currentPage).toBe(0);

    // Blocked in edit mode
    useLayoutStore.setState({ isEditMode: true });
    fireEvent.keyDown(window, { key: '2', altKey: true });
    expect(useLayoutStore.getState().currentPage).toBe(0);

    // Blocked when overlay is open
    useLayoutStore.setState({ isEditMode: false, openFolderId: 'folder-1' });
    fireEvent.keyDown(window, { key: '2', altKey: true });
    expect(useLayoutStore.getState().currentPage).toBe(0);
  });

  it('toggles SettingsPanel on Cmd+, and Ctrl+, except when blocking modals or IME are active', () => {
    render(<Harness />);

    fireEvent.keyDown(window, { key: ',', metaKey: true });
    expect(useLayoutStore.getState().isSettingsOpen).toBe(true);

    fireEvent.keyDown(window, { key: ',', ctrlKey: true });
    expect(useLayoutStore.getState().isSettingsOpen).toBe(false);

    // Blocked by AddShortcutModal
    useLayoutStore.setState({ isAddShortcutOpen: true });
    fireEvent.keyDown(window, { key: ',', metaKey: true });
    expect(useLayoutStore.getState().isSettingsOpen).toBe(false);

    // Blocked by DeletePageDialog
    useLayoutStore.setState({ isAddShortcutOpen: false, isDeletePageDialogOpen: true });
    fireEvent.keyDown(window, { key: ',', ctrlKey: true });
    expect(useLayoutStore.getState().isSettingsOpen).toBe(false);

    // Blocked by IME composition
    useLayoutStore.setState({ isDeletePageDialogOpen: false });
    const composing = new KeyboardEvent('keydown', {
      key: ',',
      ctrlKey: true,
      bubbles: true,
      cancelable: true,
    });
    Object.defineProperty(composing, 'isComposing', { value: true });
    window.dispatchEvent(composing);
    expect(useLayoutStore.getState().isSettingsOpen).toBe(false);
  });

  it('focuses [data-search-input] on / only when idle, non-editable, non-composing, and no overlay is open', () => {
    const { getByTestId } = render(<Harness />);
    const searchInput = document.querySelector<HTMLInputElement>('[data-search-input]')!;
    const otherInput = getByTestId('other-input');

    // Works on idle canvas
    fireEvent.keyDown(window, { key: '/' });
    expect(document.activeElement).toBe(searchInput);

    // Does not steal focus from another input
    otherInput.focus();
    fireEvent.keyDown(otherInput, { key: '/' });
    expect(document.activeElement).toBe(otherInput);
    otherInput.blur();

    // Blocked when any overlay is open (SettingsPanel, ShortcutFolderPanel, AddShortcutModal, DeletePageDialog)
    const overlayStates: Array<Partial<ReturnType<typeof useLayoutStore.getState>>> = [
      { isSettingsOpen: true },
      { openFolderId: 'folder-1' },
      { isAddShortcutOpen: true },
      { isDeletePageDialogOpen: true },
    ];
    for (const patch of overlayStates) {
      resetStore(patch);
      const focusSpy = vi.spyOn(searchInput, 'focus');
      fireEvent.keyDown(window, { key: '/' });
      expect(focusSpy).not.toHaveBeenCalled();
      expect(document.activeElement).not.toBe(searchInput);
      focusSpy.mockRestore();
    }

    // Blocked when a DOM [data-overlay-surface] is present
    resetStore();
    const surface = document.createElement('div');
    surface.setAttribute('data-overlay-surface', '');
    document.body.appendChild(surface);
    fireEvent.keyDown(window, { key: '/' });
    expect(document.activeElement).not.toBe(searchInput);
    surface.remove();

    // Blocked when event.defaultPrevented is already true
    const preventedSlash = new KeyboardEvent('keydown', {
      key: '/',
      bubbles: true,
      cancelable: true,
    });
    preventedSlash.preventDefault();
    window.dispatchEvent(preventedSlash);
    expect(document.activeElement).not.toBe(searchInput);

    // Blocked in edit mode
    useLayoutStore.setState({ isSettingsOpen: false, isEditMode: true });
    fireEvent.keyDown(window, { key: '/' });
    expect(document.activeElement).not.toBe(searchInput);

    // Blocked during IME composition
    useLayoutStore.setState({ isEditMode: false });
    const composingSlash = new KeyboardEvent('keydown', {
      key: '/',
      bubbles: true,
      cancelable: true,
    });
    Object.defineProperty(composingSlash, 'isComposing', { value: true });
    window.dispatchEvent(composingSlash);
    expect(document.activeElement).not.toBe(searchInput);
  });

  it('dismisses top-most overlay before exiting edit mode on Escape', () => {
    useLayoutStore.setState({ isEditMode: true });
    render(<Harness />);

    const dismissed = vi.fn();
    let unregister: () => void = () => {};
    unregister = registerOverlay('add-widget-menu', () => {
      dismissed();
      unregister();
    });

    // First Escape closes overlay, keeping edit mode active
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(dismissed).toHaveBeenCalledTimes(1);
    expect(useLayoutStore.getState().isEditMode).toBe(true);

    // Second Escape exits edit mode
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(useLayoutStore.getState().isEditMode).toBe(false);
  });

  it('toggles Zen mode on Alt+Z (key or KeyZ code) outside editable elements and overlays', () => {
    const { getByTestId } = render(<Harness />);
    const otherInput = getByTestId('other-input');

    fireEvent.keyDown(window, { key: 'z', altKey: true });
    expect(useLayoutStore.getState().isZenMode).toBe(true);

    // macOS Option+Z emits 'Ω' with code 'KeyZ'
    fireEvent.keyDown(window, { key: 'Ω', code: 'KeyZ', altKey: true });
    expect(useLayoutStore.getState().isZenMode).toBe(false);

    // Ignored when input is focused
    fireEvent.keyDown(otherInput, { key: 'z', altKey: true });
    expect(useLayoutStore.getState().isZenMode).toBe(false);

    // Ignored when blocking overlay is open
    useLayoutStore.setState({ isSettingsOpen: true });
    fireEvent.keyDown(window, { key: 'z', altKey: true });
    expect(useLayoutStore.getState().isZenMode).toBe(false);
  });

  it('exits Zen mode on Escape after overlays, blocks page-stepping and /, and keeps Cmd/Ctrl+K and Cmd/Ctrl+, working', () => {
    render(<Harness />);
    const searchInput = document.querySelector<HTMLInputElement>('[data-search-input]')!;
    useLayoutStore.setState({ isZenMode: true, currentPage: 1 });

    // Page-stepping and / are disabled while in Zen mode
    fireEvent.keyDown(window, { key: 'ArrowRight' });
    fireEvent.keyDown(window, { key: 'ArrowLeft' });
    fireEvent.keyDown(window, { key: '1', altKey: true });
    expect(useLayoutStore.getState().currentPage).toBe(1);

    fireEvent.keyDown(window, { key: '/' });
    expect(document.activeElement).not.toBe(searchInput);

    // Cmd/Ctrl+K and Cmd/Ctrl+, still work in Zen mode
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    expect(useLayoutStore.getState().isCommandPaletteOpen).toBe(true);
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    expect(useLayoutStore.getState().isCommandPaletteOpen).toBe(false);

    fireEvent.keyDown(window, { key: ',', ctrlKey: true });
    expect(useLayoutStore.getState().isSettingsOpen).toBe(true);
    fireEvent.keyDown(window, { key: ',', ctrlKey: true });
    expect(useLayoutStore.getState().isSettingsOpen).toBe(false);

    // Overlay Escape is dismissed before exiting Zen mode
    const dismissed = vi.fn();
    let unregister: () => void = () => {};
    unregister = registerOverlay('command-palette', () => {
      dismissed();
      unregister();
    });
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(dismissed).toHaveBeenCalledTimes(1);
    expect(useLayoutStore.getState().isZenMode).toBe(true);

    // Next Escape exits Zen mode
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(useLayoutStore.getState().isZenMode).toBe(false);
  });

  it('toggles ShortcutHelpModal on ? while ignoring editable targets, IME, and other blocking overlays', () => {
    const { getByTestId } = render(<Harness />);
    const otherInput = getByTestId('other-input');

    // Opens on idle canvas
    fireEvent.keyDown(window, { key: '?', shiftKey: true });
    expect(useLayoutStore.getState().isShortcutHelpOpen).toBe(true);

    // Blocks Cmd/Ctrl+, while ShortcutHelpModal is open
    fireEvent.keyDown(window, { key: ',', ctrlKey: true });
    expect(useLayoutStore.getState().isSettingsOpen).toBe(false);

    // Pressing ? again toggles it closed when it is the active overlay
    fireEvent.keyDown(window, { key: '?', shiftKey: true });
    expect(useLayoutStore.getState().isShortcutHelpOpen).toBe(false);

    // Ignored when input is focused
    fireEvent.keyDown(otherInput, { key: '?', shiftKey: true });
    expect(useLayoutStore.getState().isShortcutHelpOpen).toBe(false);

    // Ignored in contenteditable element
    const editableDiv = document.createElement('div');
    editableDiv.setAttribute('contenteditable', 'true');
    document.body.appendChild(editableDiv);
    fireEvent.keyDown(editableDiv, { key: '?', shiftKey: true });
    expect(useLayoutStore.getState().isShortcutHelpOpen).toBe(false);
    editableDiv.remove();

    // Ignored during IME composition
    const composingQuestion = new KeyboardEvent('keydown', {
      key: '?',
      shiftKey: true,
      bubbles: true,
      cancelable: true,
    });
    Object.defineProperty(composingQuestion, 'isComposing', { value: true });
    window.dispatchEvent(composingQuestion);
    expect(useLayoutStore.getState().isShortcutHelpOpen).toBe(false);

    // Ignored when another blocking overlay is open
    useLayoutStore.setState({ isSettingsOpen: true });
    fireEvent.keyDown(window, { key: '?', shiftKey: true });
    expect(useLayoutStore.getState().isShortcutHelpOpen).toBe(false);
  });
});
