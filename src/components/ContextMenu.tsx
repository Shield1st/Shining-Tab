import { useEffect, useState, useRef } from 'react';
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
} from 'lucide-react';
import { useLayoutStore } from '../store/layoutStore';
import { getGridPositionFromClientPoint } from '../utils/gridPosition';

const WIDGET_VARIANTS = {
  clock: [
    { id: 'default', name: '极简数字 (2x2)', w: 2, h: 2 },
    { id: 'analog', name: '现代指针 (2x2)', w: 2, h: 2 },
    { id: 'wide', name: '霓虹数字 (4x2)', w: 4, h: 2 },
  ],
  weather: [
    { id: 'default', name: '默认视图 (2x2)', w: 2, h: 2 },
    { id: 'banner', name: '横幅视图 (2x1)', w: 2, h: 1 },
    { id: 'forecast', name: '详细预报 (3x2)', w: 3, h: 2 },
  ],
};

export function ContextMenu() {
  const {
    addItem,
    removeItem,
    removeShortcutFromFolder,
    toggleSettings,
    toggleAddShortcut,
    contextMenuTarget,
    setContextMenuTarget,
    setEditingWidgetId,
    setEditingFolderShortcut,
    getVisibleLayout,
    general,
    wallpaper,
    setPendingAddPosition,
    nextBingWallpaper,
    prevBingWallpaper,
    nextUnsplashWallpaper,
    prevUnsplashWallpaper,
    resizeItem,
    editItem,
    setOpenFolderId,
  } = useLayoutStore();

  const [visible, setVisible] = useState(false);
  const [position, setPosition] = useState({ x: 0, y: 0 });
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleContextMenu = (event: MouseEvent) => {
      const target = event.target as HTMLElement;
      const isInput = target.tagName === 'INPUT' || target.tagName === 'TEXTAREA';
      const folderShortcutElement = target.closest<HTMLElement>('[data-folder-shortcut-id]');
      const isInDialog =
        !folderShortcutElement &&
        (target.closest('[role="dialog"]') ||
          target.closest('.fixed.inset-0') ||
          target.closest('[data-no-context-menu]'));

      if (isInput || isInDialog) {
        return;
      }

      event.preventDefault();
      setVisible(true);
      const x = Math.min(event.clientX, window.innerWidth - 220);
      const y = Math.min(event.clientY, window.innerHeight - 200);
      setPosition({ x, y });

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

    const handleClick = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setVisible(false);
        setContextMenuTarget(null);
        setPendingAddPosition(null);
      }
    };

    const handleScroll = () => setVisible(false);

    document.addEventListener('contextmenu', handleContextMenu);
    document.addEventListener('click', handleClick);
    document.addEventListener('scroll', handleScroll);

    return () => {
      document.removeEventListener('contextmenu', handleContextMenu);
      document.removeEventListener('click', handleClick);
      document.removeEventListener('scroll', handleScroll);
    };
  }, [setContextMenuTarget, setPendingAddPosition]);

  const handleAddWidget = (type: string, w: number, h: number, minW: number, minH: number) => {
    const id = `${type}-${Date.now()}`;
    const { x, y } = getGridPositionFromClientPoint(position.x, position.y);
    addItem({ i: id, x, y, w, h, minW, minH, type });
    setVisible(false);
  };

  const handleAddShortcutMenuItem = () => {
    const { x, y } = getGridPositionFromClientPoint(position.x, position.y);
    setPendingAddPosition({ x, y });
    toggleAddShortcut();
    setVisible(false);
  };

  const targetItem =
    contextMenuTarget?.type === 'layout-item'
      ? getVisibleLayout().find((item) => item.i === contextMenuTarget.itemId) ?? null
      : null;
  const folderShortcutTarget =
    contextMenuTarget?.type === 'folder-shortcut'
      ? (() => {
          const folderItem = getVisibleLayout().find(
            (item) => item.i === contextMenuTarget.folderId && item.type === 'folder',
          );
          return (
            folderItem?.data?.items?.find((item) => item.id === contextMenuTarget.shortcutId) ??
            null
          );
        })()
      : null;

  const handleOpen = () => {
    if (folderShortcutTarget?.url) {
      window.open(folderShortcutTarget.url, general.openInNewTab ? '_blank' : '_self');
    }

    if (targetItem?.type === 'shortcut' && targetItem.data?.url) {
      window.open(targetItem.data.url, general.openInNewTab ? '_blank' : '_self');
    }

    if (targetItem?.type === 'folder') {
      setOpenFolderId(targetItem.i);
    }

    setContextMenuTarget(null);
    setVisible(false);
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
    setVisible(false);
  };

  const handleChangeVariant = (variantId: string, w: number, h: number) => {
    if (targetItem) {
      editItem(targetItem.i, { variant: variantId });
      resizeItem(targetItem.i, w, h);
    }
    setVisible(false);
  };

  const handleDelete = () => {
    if (contextMenuTarget?.type === 'folder-shortcut') {
      removeShortcutFromFolder(contextMenuTarget.folderId, contextMenuTarget.shortcutId);
    } else if (targetItem) {
      removeItem(targetItem.i);
    }
    setContextMenuTarget(null);
    setVisible(false);
  };

  if (!visible) return null;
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
              onClick={() => handleAddWidget('clock', 2, 2, 2, 2)}
              className={`${itemClass} group`}
            >
              <Clock size={16} className="text-zinc-400 group-hover:text-white/80 dark:text-zinc-500" />
              <span>时钟</span>
            </button>
            <button
              onClick={() => handleAddWidget('search', 6, 1, 4, 1)}
              className={`${itemClass} group`}
            >
              <Search size={16} className="text-zinc-400 group-hover:text-white/80 dark:text-zinc-500" />
              <span>搜索栏</span>
            </button>
            <button
              onClick={() => handleAddWidget('weather', 2, 2, 2, 1)}
              className={`${itemClass} group`}
            >
              <Cloud size={16} className="text-zinc-400 group-hover:text-white/80 dark:text-zinc-500" />
              <span>天气</span>
            </button>
          </div>
        </div>
      </div>

      <div className="mx-2 my-1.5 h-px bg-zinc-200 dark:bg-white/10" />

      {wallpaper.mode === 'bing' && (
        <>
          <button onClick={prevBingWallpaper} className={`${itemClass} group`}>
            <ChevronLeft size={16} className="text-zinc-400 group-hover:text-white/80 dark:text-zinc-500" />
            <span>上一张壁纸</span>
          </button>
          <button onClick={nextBingWallpaper} className={`${itemClass} group`}>
            <ChevronRight size={16} className="text-zinc-400 group-hover:text-white/80 dark:text-zinc-500" />
            <span>下一张壁纸</span>
          </button>
          <div className="mx-2 my-1.5 h-px bg-zinc-200 dark:bg-white/10" />
        </>
      )}

      {wallpaper.mode === 'unsplash' && (
        <>
          <button onClick={prevUnsplashWallpaper} className={`${itemClass} group`}>
            <ChevronLeft size={16} className="text-zinc-400 group-hover:text-white/80 dark:text-zinc-500" />
            <span>上一张壁纸</span>
          </button>
          <button onClick={nextUnsplashWallpaper} className={`${itemClass} group`}>
            <ChevronRight size={16} className="text-zinc-400 group-hover:text-white/80 dark:text-zinc-500" />
            <span>下一张壁纸</span>
          </button>
          <div className="mx-2 my-1.5 h-px bg-zinc-200 dark:bg-white/10" />
        </>
      )}

      <button onClick={toggleSettings} className={`${itemClass} group`}>
        <Settings size={16} className="text-zinc-400 group-hover:text-white/80 dark:text-zinc-500" />
        <span>设置</span>
      </button>
    </div>
  );
}
