import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import {
  Globe,
  Globe2,
  Clock,
  Search,
  Cloud,
  Calendar,
  CalendarClock,
  Hourglass,
  ListTodo,
  StickyNote,
  Timer,
  CalendarCheck2,
  Plus,
  Settings,
  ChevronRight,
  ChevronLeft,
  ExternalLink,
  Edit2,
  Trash2,
  LayoutTemplate,
  FolderOpen,
  FolderInput,
  Folder,
  Layers,
  Heart,
  Lock,
  LockOpen,
  Download,
} from 'lucide-react';
import { useLayoutStore } from '../store/layoutStore';
import { DEFAULT_ITEM_SIZES } from '../store/migrations';
import { useWallpaperRuntime } from '../wallpaper/runtime';
import { openSettingsTab } from './settings/navigation';
import { getGridPositionFromClientPoint } from '../utils/gridPosition';
import {
  clampMenuPosition,
  computeSubmenuPosition,
  type SubmenuPlacement,
} from '../utils/contextMenuPosition';
import { useGridMetrics } from '../layout/gridMetrics';
import { WIDGET_VARIANTS } from './widgetVariants';
import { Z_INDEX, useOverlayEscape } from '../utils/overlayGuard';
import { openExternalUrl } from '../utils/safeUrl';
import { openFolderShortcuts } from '../utils/folderBatchOpen';
import { getPageDisplayName } from '../utils/workspacePages';

type SubmenuId = 'appearance' | 'add-widget' | 'move';

const SUBMENU_CLOSE_DELAY_MS = 150;

function measureElementSize(element: HTMLElement): { width: number; height: number } {
  if (element.offsetWidth > 0 || element.offsetHeight > 0) {
    return { width: element.offsetWidth, height: element.offsetHeight };
  }
  const rect = element.getBoundingClientRect();
  return { width: rect.width, height: rect.height };
}

function getEnabledMenuItems(container: HTMLElement | null): HTMLButtonElement[] {
  if (!container) return [];
  return Array.from(container.querySelectorAll<HTMLButtonElement>('button[role="menuitem"]')).filter(
    (button) => !button.disabled && button.closest('[role="menu"]') === container,
  );
}

export interface ContextMenuProps {
  position: { x: number; y: number };
  onClose: () => void;
}

export function ContextMenu({ position, onClose }: ContextMenuProps) {
  const {
    pages,
    pageMeta,
    currentPage,
    addItem,
    createNote,
    removeItem,
    removeShortcutFromFolder,
    moveShortcutToPage,
    moveShortcutToFolder,
    toggleAddShortcut,
    contextMenuTarget,
    setContextMenuTarget,
    setEditingWidgetId,
    setEditingFolderShortcut,
    setEditingCountdownTarget,
    openInNewTab,
    setPendingAddPosition,
    changeVariant,
    setOpenFolderId,
    setPendingFolderRenameId,
    wallpaperSource,
    wallpaperPaused,
  } = useLayoutStore(
    useShallow((state) => ({
      pages: state.pages,
      pageMeta: state.pageMeta,
      currentPage: state.currentPage,
      addItem: state.addItem,
      createNote: state.createNote,
      removeItem: state.removeItem,
      removeShortcutFromFolder: state.removeShortcutFromFolder,
      moveShortcutToPage: state.moveShortcutToPage,
      moveShortcutToFolder: state.moveShortcutToFolder,
      toggleAddShortcut: state.toggleAddShortcut,
      contextMenuTarget: state.contextMenuTarget,
      setContextMenuTarget: state.setContextMenuTarget,
      setEditingWidgetId: state.setEditingWidgetId,
      setEditingFolderShortcut: state.setEditingFolderShortcut,
      setEditingCountdownTarget: state.setEditingCountdownTarget,
      openInNewTab: state.general.openInNewTab,
      setPendingAddPosition: state.setPendingAddPosition,
      changeVariant: state.changeVariant,
      setOpenFolderId: state.setOpenFolderId,
      setPendingFolderRenameId: state.setPendingFolderRenameId,
      wallpaperSource: state.wallpaper.source,
      wallpaperPaused: state.wallpaper.paused,
    })),
  );

  const targetItem = useLayoutStore((state) => {
    const target = state.contextMenuTarget;
    if (target?.type !== 'layout-item') return null;
    return state.getVisibleLayout().find((item) => item.i === target.itemId) ?? null;
  });
  const folderShortcutTarget = useLayoutStore((state) => {
    if (state.contextMenuTarget?.type !== 'folder-shortcut') return null;
    const { folderId, shortcutId } = state.contextMenuTarget;
    const folderItem = state
      .getVisibleLayout()
      .find((item) => item.i === folderId && item.type === 'folder');
    return folderItem?.data?.items?.find((item) => item.id === shortcutId) ?? null;
  });
  const currentWallpaper = useWallpaperRuntime((state) => state.current);
  const canGoBack = useWallpaperRuntime((state) => state.canGoBack);
  const nextWallpaper = useWallpaperRuntime((state) => state.next);
  const previousWallpaper = useWallpaperRuntime((state) => state.previous);
  const toggleWallpaperPaused = useWallpaperRuntime((state) => state.togglePaused);
  const toggleWallpaperFavorite = useWallpaperRuntime((state) => state.toggleFavorite);
  const downloadWallpaperOriginal = useWallpaperRuntime((state) => state.downloadOriginal);
  const gridMetrics = useGridMetrics();

  const menuRef = useRef<HTMLDivElement>(null);
  const submenuRef = useRef<HTMLDivElement>(null);
  const appearanceRowRef = useRef<HTMLDivElement>(null);
  const addWidgetRowRef = useRef<HTMLDivElement>(null);
  const moveRowRef = useRef<HTMLDivElement>(null);
  const appearanceTriggerRef = useRef<HTMLButtonElement>(null);
  const addWidgetTriggerRef = useRef<HTMLButtonElement>(null);
  const moveTriggerRef = useRef<HTMLButtonElement>(null);
  const closeTimerRef = useRef<number | null>(null);
  const pendingSubmenuFocusRef = useRef(false);

  const getSubmenuTrigger = useCallback((id: SubmenuId) => {
    if (id === 'appearance') return appearanceTriggerRef.current;
    if (id === 'add-widget') return addWidgetTriggerRef.current;
    return moveTriggerRef.current;
  }, []);

  const getSubmenuRow = useCallback((id: SubmenuId) => {
    if (id === 'appearance') return appearanceRowRef.current;
    if (id === 'add-widget') return addWidgetRowRef.current;
    return moveRowRef.current;
  }, []);

  const menuKey = `${position.x}:${position.y}:${contextMenuTarget?.type ?? 'desktop'}:${targetItem?.i ?? ''}:${folderShortcutTarget?.id ?? ''}`;
  const [viewportTick, setViewportTick] = useState(0);
  const rootMeasureKey = `${menuKey}:${wallpaperSource}:${viewportTick}`;
  const [measuredMenu, setMeasuredMenu] = useState<{ key: string; x: number; y: number } | null>(
    null,
  );
  const [openSubmenuState, setOpenSubmenuState] = useState<{ key: string; id: SubmenuId } | null>(
    null,
  );
  const [measuredSubmenu, setMeasuredSubmenu] = useState<{
    key: string;
    placement: SubmenuPlacement;
  } | null>(null);

  const openSubmenu = openSubmenuState?.key === menuKey ? openSubmenuState.id : null;
  const menuPosition =
    measuredMenu?.key === rootMeasureKey ? { x: measuredMenu.x, y: measuredMenu.y } : position;
  const submenuMeasureKey = openSubmenu
    ? `${rootMeasureKey}:${openSubmenu}:${menuPosition.x}:${menuPosition.y}`
    : null;
  const submenuPlacement =
    submenuMeasureKey && measuredSubmenu?.key === submenuMeasureKey
      ? measuredSubmenu.placement
      : null;

  const clearCloseTimer = useCallback(() => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  const setActiveSubmenu = useCallback(
    (id: SubmenuId | null) => {
      clearCloseTimer();
      setOpenSubmenuState(id ? { key: menuKey, id } : null);
    },
    [clearCloseTimer, menuKey],
  );

  const openSubmenuWithFocus = useCallback(
    (id: SubmenuId) => {
      pendingSubmenuFocusRef.current = true;
      setActiveSubmenu(id);
    },
    [setActiveSubmenu],
  );

  const scheduleCloseSubmenu = useCallback(() => {
    clearCloseTimer();
    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null;
      setOpenSubmenuState(null);
    }, SUBMENU_CLOSE_DELAY_MS);
  }, [clearCloseTimer]);

  useEffect(() => clearCloseTimer, [clearCloseTimer]);

  const dismissMenu = useCallback(() => {
    clearCloseTimer();
    setOpenSubmenuState(null);
    setContextMenuTarget(null);
    setPendingAddPosition(null);
    onClose();
  }, [clearCloseTimer, onClose, setContextMenuTarget, setPendingAddPosition]);

  useOverlayEscape('context-menu', true, () => {
    if (openSubmenu) {
      const trigger = getSubmenuTrigger(openSubmenu);
      setActiveSubmenu(null);
      trigger?.focus();
      return true;
    }
    dismissMenu();
    return true;
  });

  useLayoutEffect(() => {
    const menuEl = menuRef.current;
    if (!menuEl) return;

    const menuSize = measureElementSize(menuEl);
    const clamped = clampMenuPosition({
      anchor: position,
      menuSize,
      viewport: { width: window.innerWidth, height: window.innerHeight },
    });

    setMeasuredMenu((prev) =>
      prev?.key === rootMeasureKey && prev.x === clamped.x && prev.y === clamped.y
        ? prev
        : { key: rootMeasureKey, x: clamped.x, y: clamped.y },
    );
  }, [position, rootMeasureKey]);

  useLayoutEffect(() => {
    if (!openSubmenu || !submenuMeasureKey) return;
    const menuEl = menuRef.current;
    const submenuEl = submenuRef.current;
    const rowEl = getSubmenuRow(openSubmenu);
    if (!menuEl || !submenuEl || !rowEl) return;

    const hasLayoutMetrics = menuEl.offsetWidth > 0 || menuEl.offsetHeight > 0;
    const parentMenuSize = measureElementSize(menuEl);
    const parentMenuRect = hasLayoutMetrics
      ? {
          left: menuPosition.x,
          top: menuPosition.y,
          right: menuPosition.x + parentMenuSize.width,
          bottom: menuPosition.y + parentMenuSize.height,
          width: parentMenuSize.width,
          height: parentMenuSize.height,
        }
      : menuEl.getBoundingClientRect();

    const triggerSize = measureElementSize(rowEl);
    const triggerRect =
      hasLayoutMetrics && rowEl.offsetParent === menuEl
        ? {
            left: menuPosition.x + menuEl.clientLeft + rowEl.offsetLeft,
            top: menuPosition.y + menuEl.clientTop + rowEl.offsetTop,
            right: menuPosition.x + menuEl.clientLeft + rowEl.offsetLeft + triggerSize.width,
            bottom: menuPosition.y + menuEl.clientTop + rowEl.offsetTop + triggerSize.height,
            width: triggerSize.width,
            height: triggerSize.height,
          }
        : rowEl.getBoundingClientRect();

    const submenuSize = measureElementSize(submenuEl);

    const next = computeSubmenuPosition({
      parentMenuRect,
      triggerRect,
      submenuSize,
      viewport: { width: window.innerWidth, height: window.innerHeight },
    });

    setMeasuredSubmenu((prev) =>
      prev?.key === submenuMeasureKey &&
      prev.placement.side === next.side &&
      prev.placement.offsetLeft === next.offsetLeft &&
      prev.placement.offsetTop === next.offsetTop &&
      prev.placement.left === next.left &&
      prev.placement.top === next.top
        ? prev
        : { key: submenuMeasureKey, placement: next },
    );
  }, [getSubmenuRow, openSubmenu, submenuMeasureKey, menuPosition.x, menuPosition.y]);

  useEffect(() => {
    if (!openSubmenu || !submenuPlacement || !pendingSubmenuFocusRef.current) return;
    pendingSubmenuFocusRef.current = false;
    const firstItem = getEnabledMenuItems(submenuRef.current)[0];
    firstItem?.focus();
  }, [openSubmenu, submenuPlacement]);

  useLayoutEffect(() => {
    const handleClick = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        dismissMenu();
      }
    };

    const handleResize = () => {
      setViewportTick((tick) => tick + 1);
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        const activeElement = document.activeElement as HTMLElement | null;
        const inSubmenu = Boolean(openSubmenu && submenuRef.current?.contains(activeElement));
        const container = inSubmenu ? submenuRef.current : menuRef.current;
        const items = getEnabledMenuItems(container);
        if (items.length === 0) return;

        const currentIndex = items.indexOf(activeElement as HTMLButtonElement);
        const delta = event.key === 'ArrowDown' ? 1 : -1;
        const nextIndex =
          currentIndex === -1
            ? event.key === 'ArrowDown'
              ? 0
              : items.length - 1
            : (currentIndex + delta + items.length) % items.length;

        if (!inSubmenu && openSubmenu) {
          setActiveSubmenu(null);
        }
        items[nextIndex]?.focus();
        return;
      }

      if (event.key === 'ArrowRight') {
        const activeElement = document.activeElement;
        if (activeElement === appearanceTriggerRef.current) {
          event.preventDefault();
          openSubmenuWithFocus('appearance');
        } else if (activeElement === addWidgetTriggerRef.current) {
          event.preventDefault();
          openSubmenuWithFocus('add-widget');
        } else if (activeElement === moveTriggerRef.current) {
          event.preventDefault();
          openSubmenuWithFocus('move');
        }
        return;
      }

      if (event.key === 'ArrowLeft') {
        if (openSubmenu) {
          event.preventDefault();
          const trigger = getSubmenuTrigger(openSubmenu);
          setActiveSubmenu(null);
          trigger?.focus();
        }
        return;
      }

      if (event.key === 'Enter' || event.key === ' ') {
        const activeElement = document.activeElement;
        if (activeElement === appearanceTriggerRef.current) {
          event.preventDefault();
          openSubmenuWithFocus('appearance');
          return;
        }
        if (activeElement === addWidgetTriggerRef.current) {
          event.preventDefault();
          openSubmenuWithFocus('add-widget');
          return;
        }
        if (activeElement === moveTriggerRef.current) {
          event.preventDefault();
          openSubmenuWithFocus('move');
          return;
        }
        if (
          activeElement instanceof HTMLButtonElement &&
          menuRef.current?.contains(activeElement) &&
          activeElement.getAttribute('role') === 'menuitem' &&
          !activeElement.disabled
        ) {
          event.preventDefault();
          activeElement.click();
        }
      }
    };

    document.addEventListener('click', handleClick);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleResize);

    return () => {
      document.removeEventListener('click', handleClick);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleResize);
    };
  }, [dismissMenu, getSubmenuTrigger, openSubmenu, openSubmenuWithFocus, setActiveSubmenu]);

  const handleAddWidget = (type: string) => {
    const size = DEFAULT_ITEM_SIZES[type] ?? { w: 2, h: 2 };
    const id = `${type}-${Date.now()}`;
    const { x, y } = getGridPositionFromClientPoint(position.x, position.y, gridMetrics);
    const data = type === 'note' ? { noteId: createNote() } : undefined;
    addItem({ i: id, x, y, w: size.w, h: size.h, type, ...(data ? { data } : {}) });
    onClose();
  };

  const handleAddShortcutMenuItem = () => {
    const { x, y } = getGridPositionFromClientPoint(position.x, position.y, gridMetrics);
    setPendingAddPosition({ x, y });
    toggleAddShortcut();
    onClose();
  };

  const handleOpen = () => {
    if (folderShortcutTarget?.url && openExternalUrl(folderShortcutTarget.url, openInNewTab)) {
      useLayoutStore.getState().recordShortcutLaunch(folderShortcutTarget.id);
    }

    if (
      targetItem?.type === 'shortcut' &&
      targetItem.data?.url &&
      openExternalUrl(targetItem.data.url, openInNewTab)
    ) {
      useLayoutStore.getState().recordShortcutLaunch(targetItem.i);
    }

    if (targetItem?.type === 'folder') {
      setOpenFolderId(targetItem.i);
    }

    setContextMenuTarget(null);
    onClose();
  };

  const handleOpenAllFolderLinks = () => {
    if (targetItem?.type === 'folder') {
      openFolderShortcuts(targetItem.data?.items, {
        onLaunch: (shortcutId) => useLayoutStore.getState().recordShortcutLaunch(shortcutId),
      });
    }
    setContextMenuTarget(null);
    onClose();
  };

  const handleRenameFolder = () => {
    if (targetItem?.type === 'folder') {
      setPendingFolderRenameId(targetItem.i);
      setOpenFolderId(targetItem.i);
    }
    setContextMenuTarget(null);
    onClose();
  };

  const handleEdit = () => {
    if (contextMenuTarget?.type === 'folder-shortcut') {
      setEditingFolderShortcut({
        folderId: contextMenuTarget.folderId,
        shortcutId: contextMenuTarget.shortcutId,
      });
      toggleAddShortcut();
    } else if (targetItem?.type === 'shortcut') {
      setEditingWidgetId(targetItem.i);
      toggleAddShortcut();
    } else if (targetItem?.type === 'countdown') {
      setEditingCountdownTarget({ widgetId: targetItem.i });
    }
    setContextMenuTarget(null);
    onClose();
  };

  const handleChangeVariant = (variantId: string, w: number, h: number) => {
    if (targetItem) {
      changeVariant(targetItem.i, variantId, w, h);
    }
    setContextMenuTarget(null);
    onClose();
  };

  const handleDelete = () => {
    if (contextMenuTarget?.type === 'folder-shortcut') {
      removeShortcutFromFolder(contextMenuTarget.folderId, contextMenuTarget.shortcutId);
    } else if (targetItem) {
      removeItem(targetItem.i);
    }
    setContextMenuTarget(null);
    onClose();
  };

  const handleMoveToPage = (targetPageIndex: number) => {
    if (!contextMenuTarget) return;
    moveShortcutToPage(contextMenuTarget, targetPageIndex);
    dismissMenu();
  };

  const handleMoveToFolder = (targetFolderId: string) => {
    if (!contextMenuTarget) return;
    moveShortcutToFolder(contextMenuTarget, targetFolderId);
    dismissMenu();
  };

  if (contextMenuTarget && !targetItem && !folderShortcutTarget) return null;

  const surfaceClass =
    'rounded-[min(var(--widget-radius),18px)] border border-[var(--glass-border)] bg-[var(--glass-bg-elevated)] py-1.5 shadow-[0_24px_64px_-16px_rgba(0,0,0,0.25)] backdrop-blur-[length:var(--glass-blur)]';
  const itemClass =
    'mx-1 w-[calc(100%-8px)] rounded-md px-3 py-2 text-left flex items-center gap-3 text-sm text-zinc-700 transition-all hover:bg-[var(--accent)] hover:text-white focus:bg-[var(--accent)] focus:text-white focus:outline-none dark:text-zinc-200';
  const deleteItemClass =
    'mx-1 w-[calc(100%-8px)] rounded-md px-3 py-2 text-left flex items-center gap-3 text-sm text-red-500 transition-all hover:bg-red-500 hover:text-white focus:bg-red-500 focus:text-white focus:outline-none';
  const iconClass =
    'text-zinc-400 group-hover:text-white/80 group-focus:text-white/80 dark:text-zinc-500';
  const submenuSide = submenuPlacement?.side ?? 'right';
  const submenuBridgeClass =
    submenuSide === 'left'
      ? 'absolute inset-y-0 -right-2 w-2'
      : 'absolute inset-y-0 -left-2 w-2';
  const rootMenuStyle = {
    top: menuPosition.y,
    left: menuPosition.x,
  };
  const submenuStyle = submenuPlacement
    ? {
        left: submenuPlacement.offsetLeft,
        top: submenuPlacement.offsetTop,
      }
    : {
        left: 0,
        top: -6,
        pointerEvents: 'none' as const,
      };

  if (targetItem || folderShortcutTarget) {
    const variants = targetItem
      ? WIDGET_VARIANTS[targetItem.type as keyof typeof WIDGET_VARIANTS]
      : undefined;
    const isMovableShortcut = Boolean(folderShortcutTarget || targetItem?.type === 'shortcut');
    const sourceFolderId =
      contextMenuTarget?.type === 'folder-shortcut' ? contextMenuTarget.folderId : null;
    const sourceLookupId = sourceFolderId ?? targetItem?.i ?? null;
    const foundSourcePage = sourceLookupId
      ? pages.findIndex((page) => page.some((item) => item.i === sourceLookupId))
      : -1;
    const sourcePageIndex = foundSourcePage !== -1 ? foundSourcePage : currentPage;
    const otherPageIndices = pages
      .map((_, index) => index)
      .filter((index) => index !== sourcePageIndex);
    const targetFolders: { id: string; title: string; pageIndex: number }[] = [];
    if (isMovableShortcut) {
      pages.forEach((page, pageIndex) => {
        page.forEach((item) => {
          if (item.type === 'folder' && item.i !== sourceFolderId) {
            targetFolders.push({
              id: item.i,
              title: item.data?.title?.trim() || '文件夹',
              pageIndex,
            });
          }
        });
      });
    }
    const hasMoveTargets =
      isMovableShortcut &&
      (Boolean(sourceFolderId) || otherPageIndices.length > 0 || targetFolders.length > 0);

    return (
      <div
        ref={menuRef}
        role="menu"
        aria-label="组件菜单"
        data-testid="context-menu"
        className={`fixed w-48 origin-top-left ${surfaceClass}`}
        style={{ zIndex: Z_INDEX.contextMenu, ...rootMenuStyle }}
      >
        {(folderShortcutTarget || targetItem?.type === 'shortcut' || targetItem?.type === 'folder') && (
          <>
            <button type="button" role="menuitem" onClick={handleOpen} className={`${itemClass} group`}>
              {targetItem?.type === 'folder' ? (
                <FolderOpen size={16} className={iconClass} />
              ) : (
                <ExternalLink size={16} className={iconClass} />
              )}
              <span>{targetItem?.type === 'folder' ? '打开文件夹' : '打开'}</span>
            </button>
            {targetItem?.type === 'folder' && (
              <>
                <button
                  type="button"
                  role="menuitem"
                  onClick={handleOpenAllFolderLinks}
                  className={`${itemClass} group`}
                >
                  <ExternalLink size={16} className={iconClass} />
                  <span>全部打开</span>
                </button>
                <button type="button" role="menuitem" onClick={handleRenameFolder} className={`${itemClass} group`}>
                  <Edit2 size={16} className={iconClass} />
                  <span>重命名</span>
                </button>
              </>
            )}
            {(folderShortcutTarget || targetItem?.type === 'shortcut') && (
              <button type="button" role="menuitem" onClick={handleEdit} className={`${itemClass} group`}>
                <Edit2 size={16} className={iconClass} />
                <span>编辑</span>
              </button>
            )}
            {hasMoveTargets && (
              <div
                ref={moveRowRef}
                className="relative w-full"
                onMouseEnter={() => setActiveSubmenu('move')}
                onMouseLeave={scheduleCloseSubmenu}
              >
                <button
                  ref={moveTriggerRef}
                  type="button"
                  role="menuitem"
                  aria-haspopup="menu"
                  aria-expanded={openSubmenu === 'move'}
                  onClick={() => setActiveSubmenu('move')}
                  className={`${itemClass} group justify-between`}
                >
                  <div className="flex items-center gap-3">
                    <FolderInput size={16} className={iconClass} />
                    <span>移动到…</span>
                  </div>
                  <ChevronRight size={14} className="opacity-50" />
                </button>

                {openSubmenu === 'move' && (
                  <div
                    ref={submenuRef}
                    role="menu"
                    aria-label="移动到"
                    data-testid="context-submenu-move"
                    data-submenu-side={submenuSide}
                    onMouseEnter={clearCloseTimer}
                    className={`absolute max-h-72 w-56 overflow-y-auto ${surfaceClass}`}
                    style={{ zIndex: Z_INDEX.contextSubmenu, ...submenuStyle }}
                  >
                    <div aria-hidden="true" className={submenuBridgeClass} />
                    {sourceFolderId && (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => handleMoveToPage(sourcePageIndex)}
                        className={`${itemClass} group`}
                      >
                        <Layers size={15} className={iconClass} />
                        <span>移出到桌面</span>
                      </button>
                    )}
                    {otherPageIndices.map((pageIndex) => {
                      const pageLabel = getPageDisplayName(pageIndex, pageMeta);
                      return (
                        <button
                          key={`move-page-${pageIndex}`}
                          type="button"
                          role="menuitem"
                          onClick={() => handleMoveToPage(pageIndex)}
                          className={`${itemClass} group`}
                        >
                          <Layers size={15} className={`shrink-0 ${iconClass}`} />
                          <span className="truncate">{pageLabel}</span>
                        </button>
                      );
                    })}
                    {(Boolean(sourceFolderId) || otherPageIndices.length > 0) &&
                      targetFolders.length > 0 && (
                        <div role="separator" className="mx-2 my-1.5 h-px bg-zinc-200 dark:bg-white/10" />
                      )}
                    {targetFolders.map((folder) => {
                      const pageLabel = getPageDisplayName(folder.pageIndex, pageMeta);
                      return (
                        <button
                          key={`move-folder-${folder.id}`}
                          type="button"
                          role="menuitem"
                          onClick={() => handleMoveToFolder(folder.id)}
                          className={`${itemClass} group justify-between gap-2`}
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <Folder size={15} className={`shrink-0 ${iconClass}`} />
                            <span className="truncate">{folder.title}</span>
                          </div>
                          <span
                            title={pageLabel}
                            className="max-w-[76px] shrink-0 truncate text-[11px] opacity-65"
                          >
                            {pageLabel}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
            <div role="separator" className="mx-2 my-1.5 h-px bg-zinc-200 dark:bg-white/10" />
          </>
        )}

        {targetItem?.type === 'countdown' && (
          <>
            <button type="button" role="menuitem" onClick={handleEdit} className={`${itemClass} group`}>
              <Edit2 size={16} className={iconClass} />
              <span>编辑日程</span>
            </button>
            <div role="separator" className="mx-2 my-1.5 h-px bg-zinc-200 dark:bg-white/10" />
          </>
        )}

        {targetItem && variants && (
          <>
            <div
              ref={appearanceRowRef}
              className="relative w-full"
              onMouseEnter={() => setActiveSubmenu('appearance')}
              onMouseLeave={scheduleCloseSubmenu}
            >
              <button
                ref={appearanceTriggerRef}
                type="button"
                role="menuitem"
                aria-haspopup="menu"
                aria-expanded={openSubmenu === 'appearance'}
                onClick={() => setActiveSubmenu('appearance')}
                className={`${itemClass} group justify-between`}
              >
                <div className="flex items-center gap-3">
                  <LayoutTemplate size={16} className={iconClass} />
                  <span>更改外观</span>
                </div>
                <ChevronRight size={14} className="opacity-50" />
              </button>

              {openSubmenu === 'appearance' && (
                <div
                  ref={submenuRef}
                  role="menu"
                  aria-label="更改外观"
                  data-testid="context-submenu-appearance"
                  data-submenu-side={submenuSide}
                  onMouseEnter={clearCloseTimer}
                  className={`absolute w-52 ${surfaceClass}`}
                  style={{ zIndex: Z_INDEX.contextSubmenu, ...submenuStyle }}
                >
                  <div aria-hidden="true" className={submenuBridgeClass} />
                  {variants.map((variant) => (
                    <button
                      key={variant.id}
                      type="button"
                      role="menuitem"
                      onClick={() => handleChangeVariant(variant.id, variant.w, variant.h)}
                      className={`${itemClass} gap-2`}
                    >
                      <span
                        className={
                          targetItem.data?.variant === variant.id ||
                          (!targetItem.data?.variant && variant.id === 'default')
                            ? 'opacity-100'
                            : 'opacity-0'
                        }
                      >
                        •
                      </span>
                      <span>{variant.name}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div role="separator" className="mx-2 my-1.5 h-px bg-zinc-200 dark:bg-white/10" />
          </>
        )}

        <button type="button" role="menuitem" onClick={handleDelete} className={`${deleteItemClass} group`}>
          <Trash2 size={16} className="group-hover:text-white/80 group-focus:text-white/80" />
          <span>删除</span>
        </button>
      </div>
    );
  }

  return (
    <div
      ref={menuRef}
      role="menu"
      aria-label="桌面菜单"
      data-testid="context-menu"
      className={`fixed w-56 origin-top-left ${surfaceClass}`}
      style={{ zIndex: Z_INDEX.contextMenu, ...rootMenuStyle }}
    >
      <button
        type="button"
        role="menuitem"
        onClick={handleAddShortcutMenuItem}
        className={`${itemClass} group`}
      >
        <Globe size={16} className={iconClass} />
        <span>添加网页快捷方式</span>
      </button>

      <div
        ref={addWidgetRowRef}
        className="relative w-full"
        onMouseEnter={() => setActiveSubmenu('add-widget')}
        onMouseLeave={scheduleCloseSubmenu}
      >
        <button
          ref={addWidgetTriggerRef}
          type="button"
          role="menuitem"
          aria-haspopup="menu"
          aria-expanded={openSubmenu === 'add-widget'}
          onClick={() => setActiveSubmenu('add-widget')}
          className={`${itemClass} group justify-between`}
        >
          <div className="flex items-center gap-3">
            <Plus size={16} className={iconClass} />
            <span>添加组件</span>
          </div>
          <ChevronRight size={14} className="opacity-50" />
        </button>

        {openSubmenu === 'add-widget' && (
          <div
            ref={submenuRef}
            role="menu"
            aria-label="添加组件"
            data-testid="context-submenu-add-widget"
            data-submenu-side={submenuSide}
            onMouseEnter={clearCloseTimer}
            className={`absolute w-48 ${surfaceClass}`}
            style={{ zIndex: Z_INDEX.contextSubmenu, ...submenuStyle }}
          >
            <div aria-hidden="true" className={submenuBridgeClass} />
            <button
              type="button"
              role="menuitem"
              onClick={() => handleAddWidget('clock')}
              className={`${itemClass} group`}
            >
              <Clock size={16} className={iconClass} />
              <span>时钟</span>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => handleAddWidget('world-clock')}
              className={`${itemClass} group`}
            >
              <Globe2 size={16} className={iconClass} />
              <span>世界时钟</span>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => handleAddWidget('search')}
              className={`${itemClass} group`}
            >
              <Search size={16} className={iconClass} />
              <span>搜索栏</span>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => handleAddWidget('weather')}
              className={`${itemClass} group`}
            >
              <Cloud size={16} className={iconClass} />
              <span>天气</span>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => handleAddWidget('calendar')}
              className={`${itemClass} group`}
            >
              <Calendar size={16} className={iconClass} />
              <span>日历</span>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => handleAddWidget('countdown')}
              className={`${itemClass} group`}
            >
              <CalendarClock size={16} className={iconClass} />
              <span>倒数日</span>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => handleAddWidget('time-progress')}
              className={`${itemClass} group`}
            >
              <Hourglass size={16} className={iconClass} />
              <span>时间进度</span>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => handleAddWidget('todo')}
              className={`${itemClass} group`}
            >
              <ListTodo size={16} className={iconClass} />
              <span>待办清单</span>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => handleAddWidget('note')}
              className={`${itemClass} group`}
            >
              <StickyNote size={16} className={iconClass} />
              <span>便签</span>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => handleAddWidget('pomodoro')}
              className={`${itemClass} group`}
            >
              <Timer size={16} className={iconClass} />
              <span>番茄钟</span>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => handleAddWidget('habit')}
              className={`${itemClass} group`}
            >
              <CalendarCheck2 size={16} className={iconClass} />
              <span>习惯打卡</span>
            </button>
          </div>
        )}
      </div>

      <div role="separator" className="mx-2 my-1.5 h-px bg-zinc-200 dark:bg-white/10" />

      {wallpaperSource !== 'color' && (
        <>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onClose();
              void previousWallpaper();
            }}
            disabled={!canGoBack}
            className={`${itemClass} group disabled:cursor-default disabled:opacity-40`}
          >
            <ChevronLeft size={16} className={iconClass} />
            <span>上一张壁纸</span>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onClose();
              void nextWallpaper();
            }}
            className={`${itemClass} group`}
          >
            <ChevronRight size={16} className={iconClass} />
            <span>下一张壁纸</span>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onClose();
              void toggleWallpaperPaused();
            }}
            disabled={!currentWallpaper}
            className={`${itemClass} group disabled:cursor-default disabled:opacity-40`}
          >
            {wallpaperPaused ? (
              <Lock size={16} className={iconClass} />
            ) : (
              <LockOpen size={16} className={iconClass} />
            )}
            <span>{wallpaperPaused ? '取消固定' : '固定当前壁纸'}</span>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onClose();
              if (currentWallpaper) {
                void toggleWallpaperFavorite(currentWallpaper.id, !currentWallpaper.favorite);
              }
            }}
            disabled={!currentWallpaper}
            className={`${itemClass} group disabled:cursor-default disabled:opacity-40`}
          >
            <Heart size={16} className={iconClass} />
            <span>{currentWallpaper?.favorite ? '取消收藏' : '收藏壁纸'}</span>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onClose();
              void downloadWallpaperOriginal();
            }}
            disabled={!currentWallpaper}
            className={`${itemClass} group disabled:cursor-default disabled:opacity-40`}
          >
            <Download size={16} className={iconClass} />
            <span>下载壁纸原图</span>
          </button>
          <div role="separator" className="mx-2 my-1.5 h-px bg-zinc-200 dark:bg-white/10" />
        </>
      )}

      <button
        type="button"
        role="menuitem"
        onClick={() => {
          onClose();
          openSettingsTab('wallpaper');
        }}
        className={`${itemClass} group`}
      >
        <Settings size={16} className={iconClass} />
        <span>壁纸设置…</span>
      </button>
    </div>
  );
}
