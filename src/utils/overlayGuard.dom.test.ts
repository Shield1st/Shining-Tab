// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useLayoutStore } from '../store/layoutStore';
import {
  canTriggerGlobalShortcut,
  dismissTopOverlay,
  getActiveOverlayLayers,
  hasBlockingOverlay,
  isEditableTarget,
  isEventInsideOverlaySurface,
  isEventInsideScrollableAncestor,
  isImeComposingEvent,
  registerOverlay,
  resetOverlayStackForTests,
  shouldBlockDesktopWheel,
} from './overlayGuard';

const initialLayoutState = useLayoutStore.getState();

function resetStore() {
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
      isShortcutHelpOpen: false,
      editingCountdownTarget: null,
      openFolderId: null,
      contextMenuTarget: null,
      draggingFolderShortcut: null,
    },
    true,
  );
}

describe('overlayGuard', () => {
  beforeEach(() => {
    resetOverlayStackForTests();
    resetStore();
    document.body.innerHTML = '';
  });

  afterEach(() => {
    resetOverlayStackForTests();
    document.body.innerHTML = '';
    vi.restoreAllMocks();
  });

  it('dismisses registered overlays strictly in top-most priority order, one layer per Escape', () => {
    const order: string[] = [];
    const unregisters: Array<() => void> = [];

    const addLayer = (layer: Parameters<typeof registerOverlay>[0]) => {
      let unreg: () => void = () => {};
      unreg = registerOverlay(layer, () => {
        order.push(layer);
        unreg();
      });
      unregisters.push(unreg);
    };

    // Register out of order to prove priority sorting (not just LIFO).
    addLayer('shortcut-folder-panel');
    addLayer('settings-panel');
    addLayer('add-shortcut-modal');
    addLayer('delete-page-dialog');
    addLayer('widget-appearance-popover');
    addLayer('add-widget-menu');
    addLayer('context-menu');
    addLayer('folder-drag');

    expect(getActiveOverlayLayers()).toEqual([
      'folder-drag',
      'context-menu',
      'add-widget-menu',
      'widget-appearance-popover',
      'delete-page-dialog',
      'add-shortcut-modal',
      'settings-panel',
      'shortcut-folder-panel',
    ]);

    for (let i = 0; i < 8; i += 1) {
      expect(dismissTopOverlay()).toBe(true);
    }

    expect(order).toEqual([
      'folder-drag',
      'context-menu',
      'add-widget-menu',
      'widget-appearance-popover',
      'delete-page-dialog',
      'add-shortcut-modal',
      'settings-panel',
      'shortcut-folder-panel',
    ]);
    expect(dismissTopOverlay()).toBe(false);
  });

  it('detects store-backed and DOM-backed overlays in hasBlockingOverlay()', () => {
    expect(hasBlockingOverlay()).toBe(false);

    // Store flags
    const storeCases: Array<Partial<ReturnType<typeof useLayoutStore.getState>>> = [
      { isSettingsOpen: true },
      { isProductivityOpen: true },
      { isAddShortcutOpen: true },
      { isDeletePageDialogOpen: true },
      { isCommandPaletteOpen: true },
      { openFolderId: 'folder-1' },
      { contextMenuTarget: { type: 'layout-item', itemId: 'clock' } },
      { draggingFolderShortcut: { folderId: 'folder-1', shortcutId: 'sc-1' } },
    ];

    for (const patch of storeCases) {
      resetStore();
      useLayoutStore.setState(patch);
      expect(hasBlockingOverlay()).toBe(true);
    }

    resetStore();
    expect(hasBlockingOverlay()).toBe(false);

    // Registered overlay
    const unregister = registerOverlay('add-widget-menu', () => {});
    expect(hasBlockingOverlay()).toBe(true);
    unregister();
    expect(hasBlockingOverlay()).toBe(false);

    // DOM overlays
    const dialog = document.createElement('div');
    dialog.setAttribute('role', 'dialog');
    dialog.setAttribute('aria-modal', 'true');
    document.body.appendChild(dialog);
    expect(hasBlockingOverlay()).toBe(true);
    dialog.remove();
    expect(hasBlockingOverlay()).toBe(false);

    const menu = document.createElement('div');
    menu.setAttribute('role', 'menu');
    document.body.appendChild(menu);
    expect(hasBlockingOverlay()).toBe(true);
    menu.remove();
    expect(hasBlockingOverlay()).toBe(false);

    const surface = document.createElement('div');
    surface.setAttribute('data-overlay-surface', '');
    document.body.appendChild(surface);
    expect(hasBlockingOverlay()).toBe(true);
    surface.remove();
    expect(hasBlockingOverlay()).toBe(false);
  });

  it('detects overlay surfaces and combines overlay/scroll guards in shouldBlockDesktopWheel()', () => {
    const surface = document.createElement('div');
    surface.setAttribute('data-overlay-surface', '');
    const inner = document.createElement('span');
    const text = document.createTextNode('label');
    inner.appendChild(text);
    surface.appendChild(inner);
    document.body.appendChild(surface);

    expect(isEventInsideOverlaySurface(surface)).toBe(true);
    expect(isEventInsideOverlaySurface(inner)).toBe(true);
    expect(isEventInsideOverlaySurface(text)).toBe(true);
    expect(shouldBlockDesktopWheel(inner)).toBe(true);

    surface.remove();
    expect(isEventInsideOverlaySurface(document.body)).toBe(false);
    expect(isEventInsideOverlaySurface(null)).toBe(false);
    expect(shouldBlockDesktopWheel(document.body)).toBe(false);

    // Blocks when a scrollable container is targeted even without overlays
    const scrollContainer = document.createElement('div');
    scrollContainer.style.overflowY = 'auto';
    Object.defineProperty(scrollContainer, 'scrollHeight', { configurable: true, value: 500 });
    Object.defineProperty(scrollContainer, 'clientHeight', { configurable: true, value: 200 });
    document.body.appendChild(scrollContainer);
    expect(shouldBlockDesktopWheel(scrollContainer)).toBe(true);
    scrollContainer.remove();
    expect(shouldBlockDesktopWheel(document.body)).toBe(false);
  });

  it('detects scrollable ancestors accurately in isEventInsideScrollableAncestor()', () => {
    const scrollContainer = document.createElement('div');
    scrollContainer.style.overflowY = 'auto';
    Object.defineProperty(scrollContainer, 'scrollHeight', { configurable: true, value: 600 });
    Object.defineProperty(scrollContainer, 'clientHeight', { configurable: true, value: 300 });

    const child = document.createElement('button');
    const textNode = document.createTextNode('item');
    child.appendChild(textNode);
    scrollContainer.appendChild(child);
    document.body.appendChild(scrollContainer);

    expect(isEventInsideScrollableAncestor(scrollContainer)).toBe(true);
    expect(isEventInsideScrollableAncestor(child)).toBe(true);
    expect(isEventInsideScrollableAncestor(textNode)).toBe(true);

    // Non-overflowing container with overflow-y: auto should return false
    const nonOverflowing = document.createElement('div');
    nonOverflowing.style.overflowY = 'auto';
    Object.defineProperty(nonOverflowing, 'scrollHeight', { configurable: true, value: 300 });
    Object.defineProperty(nonOverflowing, 'clientHeight', { configurable: true, value: 300 });
    document.body.appendChild(nonOverflowing);
    expect(isEventInsideScrollableAncestor(nonOverflowing)).toBe(false);

    // Hidden overflow should return false even if scrollHeight > clientHeight
    const hiddenContainer = document.createElement('div');
    hiddenContainer.style.overflowY = 'hidden';
    Object.defineProperty(hiddenContainer, 'scrollHeight', { configurable: true, value: 600 });
    Object.defineProperty(hiddenContainer, 'clientHeight', { configurable: true, value: 300 });
    document.body.appendChild(hiddenContainer);
    expect(isEventInsideScrollableAncestor(hiddenContainer)).toBe(false);

    expect(isEventInsideScrollableAncestor(document.body)).toBe(false);
    expect(isEventInsideScrollableAncestor(null)).toBe(false);
  });

  it('identifies editable targets and IME composition events', () => {
    const input = document.createElement('input');
    const textarea = document.createElement('textarea');
    const editableDiv = document.createElement('div');
    editableDiv.setAttribute('contenteditable', 'true');
    const editableChild = document.createElement('span');
    editableDiv.appendChild(editableChild);
    const button = document.createElement('button');

    expect(isEditableTarget(input)).toBe(true);
    expect(isEditableTarget(textarea)).toBe(true);
    expect(isEditableTarget(editableChild)).toBe(true);
    expect(isEditableTarget(button)).toBe(false);
    expect(isEditableTarget(null)).toBe(false);

    expect(isImeComposingEvent({ isComposing: true, keyCode: 65 })).toBe(true);
    expect(isImeComposingEvent({ isComposing: false, keyCode: 229 })).toBe(true);
    expect(isImeComposingEvent({ isComposing: false, keyCode: 27 })).toBe(false);
  });

  it('ignores allowed layers in hasBlockingOverlay() only when no non-allowed overlay is active', () => {
    // Store flag + registered stack + multi-selector DOM element for settings-panel
    useLayoutStore.setState({ isSettingsOpen: true });
    const unregSettings = registerOverlay('settings-panel', () => {});
    const settingsEl = document.createElement('div');
    settingsEl.setAttribute('role', 'dialog');
    settingsEl.setAttribute('aria-modal', 'true');
    settingsEl.setAttribute('data-testid', 'settings-drawer');
    settingsEl.setAttribute('data-overlay-surface', '');
    document.body.appendChild(settingsEl);

    expect(hasBlockingOverlay()).toBe(true);
    expect(hasBlockingOverlay({ allowLayers: ['settings-panel'] })).toBe(false);
    expect(hasBlockingOverlay({ allowLayers: ['productivity-drawer', 'settings-panel'] })).toBe(false);
    expect(hasBlockingOverlay({ allowLayers: ['command-palette'] })).toBe(true);

    // A nested non-allowed menu inside settings-panel must still block
    const nestedMenu = document.createElement('div');
    nestedMenu.setAttribute('role', 'menu');
    nestedMenu.setAttribute('data-overlay-layer', 'current-wallpaper-menu');
    settingsEl.appendChild(nestedMenu);
    expect(hasBlockingOverlay({ allowLayers: ['settings-panel', 'productivity-drawer'] })).toBe(true);
    nestedMenu.remove();
    expect(hasBlockingOverlay({ allowLayers: ['settings-panel', 'productivity-drawer'] })).toBe(false);

    // Adding a non-allowed store flag (e.g. openFolderId) blocks even when settings-panel is allowed
    useLayoutStore.setState({ openFolderId: 'folder-1' });
    expect(hasBlockingOverlay({ allowLayers: ['settings-panel', 'productivity-drawer'] })).toBe(true);
    useLayoutStore.setState({ openFolderId: null });

    // Unknown generic DOM overlay always blocks even when allowLayers is provided
    const unknownModal = document.createElement('div');
    unknownModal.setAttribute('role', 'dialog');
    unknownModal.setAttribute('aria-modal', 'true');
    document.body.appendChild(unknownModal);
    expect(hasBlockingOverlay({ allowLayers: ['settings-panel', 'command-palette'] })).toBe(true);
    unknownModal.remove();

    settingsEl.remove();
    unregSettings();
  });

  it('gates global shortcuts consistently in canTriggerGlobalShortcut()', () => {
    const button = document.createElement('button');
    const input = document.createElement('input');
    document.body.append(button, input);

    const makeEvent = (
      target: EventTarget | null,
      overrides: Partial<Pick<KeyboardEvent, 'defaultPrevented' | 'isComposing' | 'keyCode'>> = {},
    ) => ({
      target,
      defaultPrevented: false,
      isComposing: false,
      keyCode: 65,
      ...overrides,
    });

    // Idle canvas allows non-editable target
    expect(canTriggerGlobalShortcut(makeEvent(button))).toBe(true);

    // IME composition always blocks
    expect(
      canTriggerGlobalShortcut(makeEvent(button, { isComposing: true }), {
        allowEditableTarget: true,
        allowZenMode: true,
        allowEditMode: true,
      }),
    ).toBe(false);

    // defaultPrevented respected when configured
    expect(canTriggerGlobalShortcut(makeEvent(button, { defaultPrevented: true }))).toBe(true);
    expect(
      canTriggerGlobalShortcut(makeEvent(button, { defaultPrevented: true }), {
        respectDefaultPrevented: true,
      }),
    ).toBe(false);

    // Editable target blocked by default, allowed when allowEditableTarget is true
    expect(canTriggerGlobalShortcut(makeEvent(input))).toBe(false);
    expect(canTriggerGlobalShortcut(makeEvent(input), { allowEditableTarget: true })).toBe(true);

    // Zen mode blocked by default, allowed when allowZenMode is true
    useLayoutStore.setState({ isZenMode: true });
    expect(canTriggerGlobalShortcut(makeEvent(button))).toBe(false);
    expect(canTriggerGlobalShortcut(makeEvent(button), { allowZenMode: true })).toBe(true);
    useLayoutStore.setState({ isZenMode: false });

    // Edit mode blocked by default, allowed when allowEditMode is true
    useLayoutStore.setState({ isEditMode: true });
    expect(canTriggerGlobalShortcut(makeEvent(button))).toBe(false);
    expect(canTriggerGlobalShortcut(makeEvent(button), { allowEditMode: true })).toBe(true);
    useLayoutStore.setState({ isEditMode: false });

    // allowLayers permits matching overlay while blocking others
    useLayoutStore.setState({ isCommandPaletteOpen: true });
    expect(
      canTriggerGlobalShortcut(makeEvent(input), {
        allowLayers: ['command-palette'],
        allowEditableTarget: true,
      }),
    ).toBe(true);
    expect(
      canTriggerGlobalShortcut(makeEvent(button), {
        allowLayers: ['productivity-drawer', 'settings-panel'],
      }),
    ).toBe(false);
  });
});
