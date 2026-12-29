import { useEffect, useRef } from 'react';
import { useShallow } from 'zustand/react/shallow';
import {
  Globe,
  Clock,
  Search,
  Cloud,
  Plus,
  Settings,
  ChevronRight,
  ChevronLeft,
  ExternalLink,
  Edit2,
  Trash2,
  LayoutTemplate,
  FolderOpen,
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
import { useGridMetrics } from '../layout/gridMetrics';
import { WIDGET_VARIANTS } from './widgetVariants';


export interface ContextMenuProps {
  position: { x: number; y: number };
  onClose: () => void;
}

export function ContextMenu({ position, onClose }: ContextMenuProps) {
  const {
    addItem,
    removeItem,
    removeShortcutFromFolder,
    toggleAddShortcut,
    contextMenuTarget,
    setContextMenuTarget,
    setEditingWidgetId,
    setEditingFolderShortcut,
    openInNewTab,
    setPendingAddPosition,
    changeVariant,
    setOpenFolderId,
  } = useLayoutStore(
    useShallow((state) => ({
      addItem: state.addItem,
      removeItem: state.removeItem,
      removeShortcutFromFolder: state.removeShortcutFromFolder,
      toggleAddShortcut: state.toggleAddShortcut,
      contextMenuTarget: state.contextMenuTarget,
      setContextMenuTarget: state.setContextMenuTarget,
      setEditingWidgetId: state.setEditingWidgetId,
      setEditingFolderShortcut: state.setEditingFolderShortcut,
      openInNewTab: state.general.openInNewTab,
      setPendingAddPosition: state.setPendingAddPosition,
      changeVariant: state.changeVariant,
      setOpenFolderId: state.setOpenFolderId,
    })),
  );

  const wallpaperSource = useLayoutStore((state) => state.wallpaper.source);
  const wallpaperPaused = useLayoutStore((state) => state.wallpaper.paused);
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

  useEffect(() => {
    const handleClick = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        onClose();
        setContextMenuTarget(null);
        setPendingAddPosition(null);
      }
    };

    document.addEventListener('click', handleClick);

    return () => {
      document.removeEventListener('click', handleClick);
    };
  }, [onClose, setContextMenuTarget, setPendingAddPosition]);

  const handleAddWidget = (type: string) => {
    const size = DEFAULT_ITEM_SIZES[type] ?? { w: 2, h: 2 };
    const id = `${type}-${Date.now()}`;
    const { x, y } = getGridPositionFromClientPoint(position.x, position.y, gridMetrics);
    addItem({ i: id, x, y, w: size.w, h: size.h, type });
    onClose();
  };

  const handleAddShortcutMenuItem = () => {
    const { x, y } = getGridPositionFromClientPoint(position.x, position.y, gridMetrics);
    setPendingAddPosition({ x, y });
    toggleAddShortcut();
    onClose();
  };

  const handleOpen = () => {
    if (folderShortcutTarget?.url) {
      window.open(folderShortcutTarget.url, openInNewTab ? '_blank' : '_self');
    }

    if (targetItem?.type === 'shortcut' && targetItem.data?.url) {
      window.open(targetItem.data.url, openInNewTab ? '_blank' : '_self');
    }

    if (targetItem?.type === 'folder') {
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
    }
    setContextMenuTarget(null);
    onClose();
  };

  const handleChangeVariant = (variantId: string, w: number, h: number) => {
    if (targetItem) {
      changeVariant(targetItem.i, variantId, w, h);
    }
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

  if (contextMenuTarget && !targetItem && !folderShortcutTarget) return null;

  const itemClass =
    'mx-1 w-[calc(100%-8px)] rounded-md px-3 py-2 text-left flex items-center gap-3 text-sm text-zinc-700 transition-all hover:bg-indigo-500 hover:text-white dark:text-zinc-200';
  const deleteItemClass =
    'mx-1 w-[calc(100%-8px)] rounded-md px-3 py-2 text-left flex items-center gap-3 text-sm text-red-500 transition-all hover:bg-red-500 hover:text-white';

  if (targetItem || folderShortcutTarget) {
    const variants = targetItem
      ? WIDGET_VARIANTS[targetItem.type as keyof typeof WIDGET_VARIANTS]
      : undefined;

    return (
      <div
        ref={menuRef}
        className="fixed z-[9999] w-48 rounded-xl border border-black/5 bg-white/90 py-1.5 shadow-2xl backdrop-blur-xl animate-in fade-in zoom-in-95 duration-100 origin-top-left dark:border-white/10 dark:bg-zinc-900/90"
        style={{ top: position.y, left: position.x }}
      >
        {(folderShortcutTarget || targetItem?.type === 'shortcut' || targetItem?.type === 'folder') && (
          <>
            <button onClick={handleOpen} className={`${itemClass} group`}>
              {targetItem?.type === 'folder' ? (
                <FolderOpen
                  size={16}
                  className="text-zinc-400 group-hover:text-white/80 dark:text-zinc-500"
                />
              ) : (
                <ExternalLink
                  size={16}
                  className="text-zinc-400 group-hover:text-white/80 dark:text-zinc-500"
                />
              )}
              <span>{targetItem?.type === 'folder' ? '打开文件夹' : '打开'}</span>
            </button>
            {(folderShortcutTarget || targetItem?.type === 'shortcut') && (
              <button onClick={handleEdit} className={`${itemClass} group`}>
                <Edit2
                  size={16}
                  className="text-zinc-400 group-hover:text-white/80 dark:text-zinc-500"
                />
                <span>编辑</span>
              </button>
            )}
            <div className="mx-2 my-1.5 h-px bg-zinc-200 dark:bg-white/10" />
          </>
        )}

        {targetItem && variants && (
          <>
            <div className="group/submenu relative w-full">
              <button className={`${itemClass} group justify-between`}>
                <div className="flex items-center gap-3">
                  <LayoutTemplate
                    size={16}
                    className="text-zinc-400 group-hover:text-white/80 dark:text-zinc-500"
                  />
                  <span>更改外观</span>
                </div>
                <ChevronRight size={14} className="opacity-50" />
              </button>

              <div className="absolute left-full top-[-6px] hidden w-52 animate-in fade-in slide-in-from-left-2 pl-2 duration-100 group-hover/submenu:block">
                <div className="rounded-xl border border-black/5 bg-white/90 py-1.5 shadow-xl backdrop-blur-xl dark:border-white/10 dark:bg-zinc-900/90">
                  {variants.map((variant) => (
                    <button
                      key={variant.id}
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
              </div>
            </div>
            <div className="mx-2 my-1.5 h-px bg-zinc-200 dark:bg-white/10" />
          </>
        )}

        <button onClick={handleDelete} className={`${deleteItemClass} group`}>
          <Trash2 size={16} className="group-hover:text-white/80" />
          <span>删除</span>
        </button>
      </div>
    );
  }

  return (
    <div
      ref={menuRef}
      data-testid="context-menu"
      className="fixed z-[9999] w-56 rounded-xl border border-black/5 bg-white/90 py-1.5 shadow-2xl backdrop-blur-xl animate-in fade-in zoom-in-95 duration-100 origin-top-left dark:border-white/10 dark:bg-zinc-900/90"
      style={{ top: position.y, left: position.x }}
    >
      <button onClick={handleAddShortcutMenuItem} className={`${itemClass} group`}>
        <Globe size={16} className="text-zinc-400 group-hover:text-white/80 dark:text-zinc-500" />
        <span>添加网页快捷方式</span>
      </button>

      <div className="group/submenu relative w-full">
        <button className={`${itemClass} group justify-between`}>
          <div className="flex items-center gap-3">
            <Plus size={16} className="text-zinc-400 group-hover:text-white/80 dark:text-zinc-500" />
            <span>添加组件</span>
          </div>
          <ChevronRight size={14} className="opacity-50" />
        </button>

        <div className="absolute left-full top-[-6px] hidden w-48 animate-in fade-in slide-in-from-left-2 pl-2 duration-100 group-hover/submenu:block">
          <div className="rounded-xl border border-black/5 bg-white/90 py-1.5 shadow-xl backdrop-blur-xl dark:border-white/10 dark:bg-zinc-900/90">
            <button
              onClick={() => handleAddWidget('clock')}
              className={`${itemClass} group`}
            >
              <Clock size={16} className="text-zinc-400 group-hover:text-white/80 dark:text-zinc-500" />
              <span>时钟</span>
            </button>
            <button
              onClick={() => handleAddWidget('search')}
              className={`${itemClass} group`}
            >
              <Search size={16} className="text-zinc-400 group-hover:text-white/80 dark:text-zinc-500" />
              <span>搜索栏</span>
            </button>
            <button
              onClick={() => handleAddWidget('weather')}
              className={`${itemClass} group`}
            >
              <Cloud size={16} className="text-zinc-400 group-hover:text-white/80 dark:text-zinc-500" />
              <span>天气</span>
            </button>
          </div>
        </div>
      </div>

      <div className="mx-2 my-1.5 h-px bg-zinc-200 dark:bg-white/10" />

      {wallpaperSource !== 'color' && (
        <>
          <button
            onClick={() => {
              onClose();
              void previousWallpaper();
            }}
            disabled={!canGoBack}
            className={`${itemClass} group disabled:cursor-default disabled:opacity-40`}
          >
            <ChevronLeft size={16} className="text-zinc-400 group-hover:text-white/80 dark:text-zinc-500" />
            <span>上一张壁纸</span>
          </button>
          <button
            onClick={() => {
              onClose();
              void nextWallpaper();
            }}
            className={`${itemClass} group`}
          >
            <ChevronRight size={16} className="text-zinc-400 group-hover:text-white/80 dark:text-zinc-500" />
            <span>下一张壁纸</span>
          </button>
          <button
            onClick={() => {
              onClose();
              void toggleWallpaperPaused();
            }}
            disabled={!currentWallpaper}
            className={`${itemClass} group disabled:cursor-default disabled:opacity-40`}
          >
            {wallpaperPaused ? (
              <Lock size={16} className="text-zinc-400 group-hover:text-white/80 dark:text-zinc-500" />
            ) : (
              <LockOpen size={16} className="text-zinc-400 group-hover:text-white/80 dark:text-zinc-500" />
            )}
            <span>{wallpaperPaused ? '取消固定' : '固定当前壁纸'}</span>
          </button>
          <button
            onClick={() => {
              onClose();
              if (currentWallpaper) {
                void toggleWallpaperFavorite(currentWallpaper.id, !currentWallpaper.favorite);
              }
            }}
            disabled={!currentWallpaper}
            className={`${itemClass} group disabled:cursor-default disabled:opacity-40`}
          >
            <Heart size={16} className="text-zinc-400 group-hover:text-white/80 dark:text-zinc-500" />
            <span>{currentWallpaper?.favorite ? '取消收藏' : '收藏壁纸'}</span>
          </button>
          <button
            onClick={() => {
              onClose();
              void downloadWallpaperOriginal();
            }}
            disabled={!currentWallpaper}
            className={`${itemClass} group disabled:cursor-default disabled:opacity-40`}
          >
            <Download size={16} className="text-zinc-400 group-hover:text-white/80 dark:text-zinc-500" />
            <span>下载壁纸原图</span>
          </button>
          <div className="mx-2 my-1.5 h-px bg-zinc-200 dark:bg-white/10" />
        </>
      )}

      <button
        onClick={() => {
          onClose();
          openSettingsTab('wallpaper');
        }}
        className={`${itemClass} group`}
      >
        <Settings size={16} className="text-zinc-400 group-hover:text-white/80 dark:text-zinc-500" />
        <span>壁纸设置…</span>
      </button>
    </div>
  );
}

