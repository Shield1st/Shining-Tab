import { useEffect, useRef } from 'react';
import { useLayoutStore } from '../store/layoutStore';
import {
  canTriggerGlobalShortcut,
  dismissTopOverlay,
  isEditableTarget,
  isEscapeEventHandled,
  isImeComposingEvent,
  markEscapeEventHandled,
} from '../utils/overlayGuard';

export interface UseGlobalShortcutsOptions {
  onCloseAddMenu?: () => void;
}

function getAltPageDigit(event: KeyboardEvent): number | null {
  if (event.key >= '1' && event.key <= '5') {
    return Number(event.key);
  }
  if (/^Digit[1-5]$/.test(event.code)) {
    return Number(event.code.slice('Digit'.length));
  }
  return null;
}

export function useGlobalShortcuts(options: UseGlobalShortcutsOptions = {}): void {
  const onCloseAddMenuRef = useRef(options.onCloseAddMenu);
  useEffect(() => {
    onCloseAddMenuRef.current = options.onCloseAddMenu;
  });

  useEffect(() => {
    const handleGlobalKeyDown = (event: KeyboardEvent) => {
      if (isImeComposingEvent(event)) return;

      const state = useLayoutStore.getState();

      // 1. Escape: dismiss top-most overlay, exit edit mode, or exit Zen mode.
      if (event.key === 'Escape' && !event.metaKey && !event.ctrlKey && !event.altKey) {
        if (event.defaultPrevented || isEscapeEventHandled(event)) return;

        if (dismissTopOverlay(event)) {
          return;
        }

        if (state.isEditMode) {
          event.preventDefault();
          markEscapeEventHandled(event);
          state.setEditMode(false);
        } else if (state.isZenMode) {
          event.preventDefault();
          markEscapeEventHandled(event);
          state.setZenMode(false);
        }
        return;
      }

      // 2. Cmd/Ctrl+K or Ctrl+Space: toggle CommandPalette unless Zen mode or another blocking overlay is active.
      const isCommandK =
        (event.metaKey || event.ctrlKey) &&
        !event.altKey &&
        !event.shiftKey &&
        event.key.toLowerCase() === 'k';
      const isCtrlSpace =
        event.ctrlKey &&
        !event.metaKey &&
        !event.altKey &&
        !event.shiftKey &&
        (event.code === 'Space' || event.key === ' ');

      if (isCommandK || isCtrlSpace) {
        if (
          !canTriggerGlobalShortcut(event, {
            allowLayers: ['command-palette', 'settings-panel', 'productivity-drawer'],
            allowEditableTarget: true,
            allowEditMode: true,
          })
        ) {
          if (isCtrlSpace && !isEditableTarget(event.target)) {
            event.preventDefault();
          }
          return;
        }
        event.preventDefault();
        onCloseAddMenuRef.current?.();
        state.toggleCommandPalette();
        return;
      }

      // 3. Cmd+, or Ctrl+,: toggle SettingsPanel (or switch from ProductivityDrawer) unless Zen mode or another overlay is active.
      const isSettingsShortcut =
        (event.metaKey || event.ctrlKey) &&
        !event.altKey &&
        !event.shiftKey &&
        (event.key === ',' || event.code === 'Comma');

      if (isSettingsShortcut) {
        if (
          !canTriggerGlobalShortcut(event, {
            allowLayers: ['settings-panel', 'productivity-drawer'],
            allowEditableTarget: true,
            allowEditMode: true,
          })
        ) {
          return;
        }
        event.preventDefault();
        state.toggleSettings();
        return;
      }

      // 4. Alt+P: toggle ProductivityDrawer (or switch from SettingsPanel) outside editable targets, Zen mode, and other overlays.
      const isAltP =
        event.altKey &&
        !event.metaKey &&
        !event.ctrlKey &&
        !event.shiftKey &&
        (event.key.toLowerCase() === 'p' || event.code === 'KeyP');

      if (isAltP) {
        if (
          !canTriggerGlobalShortcut(event, {
            allowLayers: ['productivity-drawer', 'settings-panel'],
            allowEditMode: true,
          })
        ) {
          return;
        }
        event.preventDefault();
        state.toggleProductivity();
        return;
      }

      // 4b. Alt+Z: toggle Zen focus mode when focus is outside editable elements and no overlay is active.
      const isAltZ =
        event.altKey &&
        !event.metaKey &&
        !event.ctrlKey &&
        !event.shiftKey &&
        (event.key.toLowerCase() === 'z' || event.code === 'KeyZ');

      if (isAltZ) {
        if (
          !canTriggerGlobalShortcut(event, {
            allowZenMode: true,
            allowEditMode: true,
          })
        ) {
          return;
        }
        event.preventDefault();
        onCloseAddMenuRef.current?.();
        state.toggleZenMode();
        return;
      }

      // 5. Alt+1..5: jump directly to page 0..4 when edit/Zen mode is off and no overlay is open.
      if (event.altKey && !event.metaKey && !event.ctrlKey && !event.shiftKey) {
        const digit = getAltPageDigit(event);
        if (digit !== null) {
          if (!canTriggerGlobalShortcut(event)) {
            return;
          }
          const targetPage = digit - 1;
          if (targetPage >= 0 && targetPage < state.pages.length) {
            event.preventDefault();
            state.setCurrentPage(targetPage);
          }
          return;
        }
      }

      // 6. ArrowLeft / ArrowRight: step pages when multi-page, edit/Zen mode off, no overlay, non-editable.
      if (
        (event.key === 'ArrowLeft' || event.key === 'ArrowRight') &&
        !event.metaKey &&
        !event.ctrlKey &&
        !event.altKey &&
        !event.shiftKey
      ) {
        if (state.pages.length <= 1 || !canTriggerGlobalShortcut(event)) {
          return;
        }

        if (event.key === 'ArrowLeft' && state.currentPage > 0) {
          event.preventDefault();
          state.setCurrentPage(state.currentPage - 1);
        } else if (event.key === 'ArrowRight' && state.currentPage < state.pages.length - 1) {
          event.preventDefault();
          state.setCurrentPage(state.currentPage + 1);
        }
        return;
      }

      // 7. `/`: focus search input when edit/Zen mode is off, no overlay is open, non-editable.
      if (event.key === '/' && !event.metaKey && !event.ctrlKey && !event.altKey) {
        if (!canTriggerGlobalShortcut(event, { respectDefaultPrevented: true })) {
          return;
        }

        const input = document.querySelector<HTMLInputElement>('[data-search-input]');
        if (!input) return;
        event.preventDefault();
        input.focus();
        return;
      }

      // 8. `?`: toggle ShortcutHelpModal outside editable targets, Zen mode, and other blocking overlays.
      if (event.key === '?' && !event.metaKey && !event.ctrlKey && !event.altKey) {
        if (
          !canTriggerGlobalShortcut(event, {
            allowLayers: state.isShortcutHelpOpen ? ['shortcut-help-modal'] : undefined,
            allowEditMode: true,
          })
        ) {
          return;
        }

        event.preventDefault();
        if (state.isShortcutHelpOpen) {
          state.setShortcutHelpOpen(false);
        } else {
          onCloseAddMenuRef.current?.();
          state.setShortcutHelpOpen(true);
        }
      }
    };

    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, []);
}
