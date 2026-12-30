import { useEffect, useRef } from 'react';
import { useLayoutStore } from '../store/layoutStore';

export type OverlayLayer =
  | 'folder-drag'
  | 'command-palette'
  | 'context-menu'
  | 'add-widget-menu'
  | 'workspace-meta-popover'
  | 'workspace-template-popover'
  | 'widget-appearance-popover'
  | 'search-engine-menu'
  | 'search-suggestions'
  | 'wallpaper-controls-menu'
  | 'current-wallpaper-menu'
  | 'shortcut-help-modal'
  | 'delete-page-dialog'
  | 'add-shortcut-modal'
  | 'countdown-editor-modal'
  | 'settings-panel'
  | 'productivity-drawer'
  | 'shortcut-folder-panel';

export const OVERLAY_PRIORITY: Record<OverlayLayer, number> = {
  'folder-drag': 100,
  'command-palette': 90,
  'context-menu': 80,
  'add-widget-menu': 70,
  'workspace-meta-popover': 65,
  'workspace-template-popover': 65,
  'widget-appearance-popover': 60,
  'search-engine-menu': 60,
  'search-suggestions': 60,
  'wallpaper-controls-menu': 60,
  'current-wallpaper-menu': 60,
  'shortcut-help-modal': 55,
  'delete-page-dialog': 50,
  'add-shortcut-modal': 40,
  'countdown-editor-modal': 40,
  'settings-panel': 30,
  'productivity-drawer': 30,
  'shortcut-folder-panel': 20,
};

/**
 * Centralized z-index token scale monotonically aligned with OVERLAY_PRIORITY.
 * Keeps grid items, fixed chrome, drawers, dialogs, anchored popovers, context menus,
 * drag previews, and toasts in one predictable stacking order.
 */
export const Z_INDEX = {
  wallpaper: -10,
  gridItem: 10,
  gridItemEdit: 20,
  fixedChrome: 40,
  folderPanel: 100,
  drawer: 200,
  modal: 300,
  dialog: 350,
  shortcutHelpModal: 375,
  popover: 400,
  workspaceMetaPopover: 420,
  addWidgetMenu: 450,
  contextMenu: 500,
  contextSubmenu: 510,
  commandPalette: 600,
  dragOverlay: 700,
  toast: 800,
} as const;

export const OVERLAY_Z_INDEX: Record<OverlayLayer, number> = {
  'shortcut-folder-panel': Z_INDEX.folderPanel,
  'settings-panel': Z_INDEX.drawer,
  'productivity-drawer': Z_INDEX.drawer,
  'add-shortcut-modal': Z_INDEX.modal,
  'countdown-editor-modal': Z_INDEX.modal,
  'delete-page-dialog': Z_INDEX.dialog,
  'shortcut-help-modal': Z_INDEX.shortcutHelpModal,
  'widget-appearance-popover': Z_INDEX.popover,
  'search-engine-menu': Z_INDEX.popover,
  'search-suggestions': Z_INDEX.popover,
  'wallpaper-controls-menu': Z_INDEX.popover,
  'current-wallpaper-menu': Z_INDEX.popover,
  'workspace-meta-popover': Z_INDEX.workspaceMetaPopover,
  'workspace-template-popover': Z_INDEX.workspaceMetaPopover,
  'add-widget-menu': Z_INDEX.addWidgetMenu,
  'context-menu': Z_INDEX.contextMenu,
  'command-palette': Z_INDEX.commandPalette,
  'folder-drag': Z_INDEX.dragOverlay,
};

interface OverlayEntry {
  id: number;
  layer: OverlayLayer;
  priority: number;
  onEscape: () => boolean | void;
}

const DOM_OVERLAY_SELECTOR = [
  '[role="dialog"][aria-modal="true"]',
  '[role="menu"]',
  '[data-testid="workspace-meta-popover"]',
  '[data-testid="workspace-template-popover"]',
  '[data-testid="widget-appearance-menu"]',
  '[data-testid="add-widget-menu"]',
  '[data-testid="settings-drawer"]',
  '[data-testid="productivity-drawer"]',
  '[data-testid="shortcut-help-modal"]',
  '[data-folder-panel]',
  '[data-overlay-layer]',
  '[data-overlay-surface]',
].join(', ');

let nextOverlayId = 1;
const overlayStack: OverlayEntry[] = [];
const handledEscapeEvents = new WeakSet<Event>();
let isFallbackListenerAttached = false;

export function isImeComposingEvent(
  event: Pick<KeyboardEvent, 'isComposing' | 'keyCode'>,
): boolean {
  return Boolean(event.isComposing || event.keyCode === 229);
}

export function isEditableTarget(target: EventTarget | null): boolean {
  if (typeof HTMLElement === 'undefined' || !(target instanceof HTMLElement)) {
    return false;
  }

  if (
    target.tagName === 'INPUT' ||
    target.tagName === 'TEXTAREA' ||
    target.tagName === 'SELECT' ||
    target.isContentEditable
  ) {
    return true;
  }

  return Boolean(target.closest('[contenteditable="true"]'));
}

export function markEscapeEventHandled(event?: Event | null): void {
  if (event) {
    handledEscapeEvents.add(event);
  }
}

export function isEscapeEventHandled(event?: Event | null): boolean {
  return Boolean(event && handledEscapeEvents.has(event));
}

function getTopOverlay(): OverlayEntry | null {
  if (overlayStack.length === 0) return null;

  let top = overlayStack[0];
  for (let i = 1; i < overlayStack.length; i += 1) {
    const candidate = overlayStack[i];
    if (
      candidate.priority > top.priority ||
      (candidate.priority === top.priority && candidate.id > top.id)
    ) {
      top = candidate;
    }
  }
  return top;
}

export function dismissTopOverlay(event?: KeyboardEvent): boolean {
  if (event) {
    if (isImeComposingEvent(event)) return false;
    if (isEscapeEventHandled(event)) return true;
  }

  const top = getTopOverlay();
  if (!top) return false;

  const result = top.onEscape();
  if (result === false) {
    return false;
  }

  if (event) {
    event.preventDefault();
    markEscapeEventHandled(event);
  }
  return true;
}

function handleFallbackEscapeKeyDown(event: KeyboardEvent): void {
  if (event.key !== 'Escape') return;
  if (event.metaKey || event.ctrlKey || event.altKey) return;
  if (isImeComposingEvent(event)) return;
  if (event.defaultPrevented || isEscapeEventHandled(event)) return;

  dismissTopOverlay(event);
}

function syncFallbackListener(): void {
  if (typeof window === 'undefined') return;

  if (overlayStack.length > 0 && !isFallbackListenerAttached) {
    window.addEventListener('keydown', handleFallbackEscapeKeyDown);
    isFallbackListenerAttached = true;
  } else if (overlayStack.length === 0 && isFallbackListenerAttached) {
    window.removeEventListener('keydown', handleFallbackEscapeKeyDown);
    isFallbackListenerAttached = false;
  }
}

export function registerOverlay(
  layer: OverlayLayer,
  onEscape: () => boolean | void,
): () => void {
  const entry: OverlayEntry = {
    id: nextOverlayId++,
    layer,
    priority: OVERLAY_PRIORITY[layer],
    onEscape,
  };
  overlayStack.push(entry);
  syncFallbackListener();

  return () => {
    const index = overlayStack.indexOf(entry);
    if (index !== -1) {
      overlayStack.splice(index, 1);
    }
    syncFallbackListener();
  };
}

export function useOverlayEscape(
  layer: OverlayLayer,
  active: boolean,
  onEscape: () => boolean | void,
): void {
  const onEscapeRef = useRef(onEscape);
  useEffect(() => {
    onEscapeRef.current = onEscape;
  });

  useEffect(() => {
    if (!active) return;
    return registerOverlay(layer, () => onEscapeRef.current());
  }, [layer, active]);
}

export function hasBlockingOverlay(): boolean {
  if (overlayStack.length > 0) {
    return true;
  }

  const state = useLayoutStore.getState();
  if (
    state.isSettingsOpen ||
    state.isProductivityOpen ||
    state.isAddShortcutOpen ||
    state.isDeletePageDialogOpen ||
    state.isCommandPaletteOpen ||
    Boolean(state.editingCountdownTarget) ||
    state.isShortcutHelpOpen ||
    Boolean(state.openFolderId) ||
    Boolean(state.contextMenuTarget) ||
    Boolean(state.draggingFolderShortcut)
  ) {
    return true;
  }

  if (typeof document !== 'undefined') {
    if (document.querySelector(DOM_OVERLAY_SELECTOR)) {
      return true;
    }
  }

  return false;
}

function isOverflowScrollable(overflowValue: string): boolean {
  return (
    overflowValue === 'auto' ||
    overflowValue === 'scroll' ||
    overflowValue === 'overlay'
  );
}

export function isEventInsideScrollableAncestor(target: EventTarget | null): boolean {
  if (!target || typeof window === 'undefined' || typeof Element === 'undefined') {
    return false;
  }

  let current: Element | null = null;
  if (target instanceof Element) {
    current = target;
  } else if (typeof Node !== 'undefined' && target instanceof Node) {
    current = target.parentElement;
  }

  while (current && current !== document.body && current !== document.documentElement) {
    const style = window.getComputedStyle(current);
    const canScrollY =
      isOverflowScrollable(style.overflowY) && current.scrollHeight > current.clientHeight;
    const canScrollX =
      isOverflowScrollable(style.overflowX) && current.scrollWidth > current.clientWidth;

    if (canScrollY || canScrollX) {
      return true;
    }

    current = current.parentElement;
  }

  return false;
}

export function isEventInsideOverlaySurface(target: EventTarget | null): boolean {
  if (!target || typeof Element === 'undefined') {
    return false;
  }

  let element: Element | null = null;
  if (target instanceof Element) {
    element = target;
  } else if (typeof Node !== 'undefined' && target instanceof Node) {
    element = target.parentElement;
  }

  return Boolean(element?.closest(DOM_OVERLAY_SELECTOR));
}

export function shouldBlockDesktopWheel(target: EventTarget | null): boolean {
  return (
    hasBlockingOverlay() ||
    isEventInsideOverlaySurface(target) ||
    isEventInsideScrollableAncestor(target)
  );
}

export function getActiveOverlayLayers(): OverlayLayer[] {
  return [...overlayStack]
    .sort((a, b) => b.priority - a.priority || b.id - a.id)
    .map((entry) => entry.layer);
}

export function resetOverlayStackForTests(): void {
  overlayStack.length = 0;
  syncFallbackListener();
}
