import { useEffect, useRef } from 'react';
import { useLayoutStore } from '../store/layoutStore';
import {
  dismissTopOverlay,
  hasBlockingOverlay,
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

      // 1. Escape: dismiss top-most overlay, or exit edit mode if no overlay is open.
      if (event.key === 'Escape' && !event.metaKey && !event.ctrlKey && !event.altKey) {
        if (event.defaultPrevented || isEscapeEventHandled(event)) return;

        if (dismissTopOverlay(event)) {
          return;
        }

        if (state.isEditMode) {
          event.preventDefault();
          markEscapeEventHandled(event);
          state.setEditMode(false);
        }
        return;
      }

      // 2. Cmd/Ctrl+K or Ctrl+Space: toggle CommandPalette.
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
        event.preventDefault();
        onCloseAddMenuRef.current?.();
        state.toggleCommandPalette();
        return;
      }

      // 3. Cmd+, or Ctrl+,: toggle SettingsPanel unless a blocking modal is open.
      const isSettingsShortcut =
        (event.metaKey || event.ctrlKey) &&
        !event.altKey &&
        !event.shiftKey &&
        (event.key === ',' || event.code === 'Comma');

      if (isSettingsShortcut) {
        if (
          state.isAddShortcutOpen ||
          state.isDeletePageDialogOpen ||
          state.isCommandPaletteOpen
        ) {
          return;
        }
        event.preventDefault();
        state.toggleSettings();
        return;
      }

      // 4. Alt+P: toggle ProductivityDrawer when focus is outside editable elements.
      const isAltP =
        event.altKey &&
        !event.metaKey &&
        !event.ctrlKey &&
        !event.shiftKey &&
        (event.key.toLowerCase() === 'p' || event.code === 'KeyP');

      if (isAltP) {
        if (!isEditableTarget(event.target)) {
          event.preventDefault();
          state.toggleProductivity();
        }
        return;
      }

      // 5. Alt+1..5: jump directly to page 0..4 when edit mode is off and no overlay is open.
      if (event.altKey && !event.metaKey && !event.ctrlKey && !event.shiftKey) {
        const digit = getAltPageDigit(event);
        if (digit !== null) {
          if (state.isEditMode || hasBlockingOverlay() || isEditableTarget(event.target)) {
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

      // 6. ArrowLeft / ArrowRight: step pages when multi-page, edit mode off, no overlay, non-editable.
      if (
        (event.key === 'ArrowLeft' || event.key === 'ArrowRight') &&
        !event.metaKey &&
        !event.ctrlKey &&
        !event.altKey &&
        !event.shiftKey
      ) {
        if (
          state.pages.length <= 1 ||
          state.isEditMode ||
          hasBlockingOverlay() ||
          isEditableTarget(event.target)
        ) {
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

      // 7. `/`: focus search input when edit mode is off, no overlay is open, non-editable.
      if (event.key === '/' && !event.metaKey && !event.ctrlKey && !event.altKey) {
        if (state.isEditMode || hasBlockingOverlay() || isEditableTarget(event.target)) {
          return;
        }

        const input = document.querySelector<HTMLInputElement>('[data-search-input]');
        if (!input) return;
        event.preventDefault();
        input.focus();
      }
    };

    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, []);
}
