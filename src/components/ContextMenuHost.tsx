import { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import { useLayoutStore } from '../store/layoutStore';

const ContextMenu = lazy(() =>
  import('./ContextMenu').then((module) => ({ default: module.ContextMenu })),
);

export function ContextMenuHost() {
  const setContextMenuTarget = useLayoutStore((state) => state.setContextMenuTarget);
  const setPendingAddPosition = useLayoutStore((state) => state.setPendingAddPosition);
  const [visible, setVisible] = useState(false);
  const [position, setPosition] = useState({ x: 0, y: 0 });

  const handleClose = useCallback(() => {
    setVisible(false);
  }, []);

  useEffect(() => {
    return useLayoutStore.subscribe((state, previous) => {
      if (
        (state.isCommandPaletteOpen && !previous.isCommandPaletteOpen) ||
        (state.isZenMode && !previous.isZenMode)
      ) {
        setVisible(false);
      }
    });
  }, []);

  useEffect(() => {
    const handleContextMenu = (event: MouseEvent) => {
      if (useLayoutStore.getState().isZenMode) {
        setVisible(false);
        return;
      }

      const target = event.target as HTMLElement | null;
      if (!target) return;

      const isInput =
        target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable;
      const folderShortcutElement = target.closest<HTMLElement>('[data-folder-shortcut-id]');
      const isInDialog =
        !folderShortcutElement &&
        (target.closest('[role="dialog"]') ||
          target.closest('.fixed.inset-0') ||
          target.closest('[data-no-context-menu]'));

      if (isInput || isInDialog) {
        setVisible(false);
        setContextMenuTarget(null);
        setPendingAddPosition(null);
        return;
      }

      event.preventDefault();
      setVisible(true);
      setPosition({ x: event.clientX, y: event.clientY });

      if (folderShortcutElement) {
        const folderId = folderShortcutElement.dataset.folderId;
        const shortcutId = folderShortcutElement.dataset.folderShortcutId;

        if (folderId && shortcutId) {
          setContextMenuTarget({ type: 'folder-shortcut', folderId, shortcutId });
        } else {
          setContextMenuTarget(null);
        }

        return;
      }

      const widgetElement = target.closest('.react-grid-item');
      if (!widgetElement) {
        setContextMenuTarget(null);
      }
    };

    const handleScroll = () => setVisible(false);

    document.addEventListener('contextmenu', handleContextMenu);
    document.addEventListener('scroll', handleScroll);

    return () => {
      document.removeEventListener('contextmenu', handleContextMenu);
      document.removeEventListener('scroll', handleScroll);
    };
  }, [setContextMenuTarget, setPendingAddPosition]);

  if (!visible) return null;

  return (
    <Suspense fallback={null}>
      <ContextMenu position={position} onClose={handleClose} />
    </Suspense>
  );
}
