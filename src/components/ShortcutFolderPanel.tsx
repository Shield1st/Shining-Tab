import { useEffect, useRef, type DragEvent, type KeyboardEvent, type MouseEvent } from 'react';
import { ExternalLink, GripHorizontal, X } from 'lucide-react';
import clsx from 'clsx';
import { useLayoutStore, type FolderShortcutItem } from '../store/layoutStore';
import { getGradientFromTitle, getShortcutLetter } from '../utils/shortcutHelpers';

function FolderShortcutCard({
  item,
  isEditMode,
  openInNewTab,
  onDragStart,
  onDragEnd,
}: {
  item: FolderShortcutItem;
  isEditMode: boolean;
  openInNewTab: boolean;
  onDragStart: (event: DragEvent<HTMLButtonElement>, item: FolderShortcutItem) => void;
  onDragEnd: () => void;
}) {
  const title = item.title?.trim() || item.url?.trim() || '网站';

  const handleOpen = (event: MouseEvent<HTMLButtonElement>) => {
    if (isEditMode || !item.url) {
      event.preventDefault();
      return;
    }

    window.open(item.url, openInNewTab ? '_blank' : '_self');
  };

  return (
    <button
      type="button"
      draggable={isEditMode}
      onDragStart={(event) => onDragStart(event, item)}
      onDragEnd={onDragEnd}
      onClick={handleOpen}
      className={clsx(
        'group flex min-h-28 flex-col items-center justify-center rounded-2xl border border-white/35 bg-white/55 p-3 text-center shadow-md transition-all dark:border-white/10 dark:bg-zinc-900/70',
        isEditMode
          ? 'cursor-grab hover:border-indigo-400/60 hover:shadow-lg active:cursor-grabbing'
          : 'hover:-translate-y-0.5 hover:bg-white/70 dark:hover:bg-zinc-900/85',
      )}
    >
      <div className="mb-3 flex h-12 w-12 items-center justify-center">
        {item.base64Icon ? (
          <img
            src={item.base64Icon}
            alt={title}
            className="h-12 w-12 rounded-xl object-contain shadow-sm"
            loading="lazy"
          />
        ) : (
          <div
            className={clsx(
              'flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br text-xl font-bold text-white shadow-sm',
              getGradientFromTitle(title),
            )}
          >
            {getShortcutLetter(title)}
          </div>
        )}
      </div>

      <span className="line-clamp-2 text-xs font-medium leading-5 text-zinc-700 dark:text-zinc-100">
        {title}
      </span>

      {isEditMode ? (
        <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-indigo-500/10 px-2 py-1 text-[10px] font-medium text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-300">
          <GripHorizontal size={12} />
          拖到页面空白处移出
        </span>
      ) : (
        <span className="mt-2 inline-flex items-center gap-1 text-[10px] text-zinc-400 transition-colors group-hover:text-zinc-500 dark:text-zinc-500 dark:group-hover:text-zinc-300">
          <ExternalLink size={12} />
          打开网站
        </span>
      )}
    </button>
  );
}

export function ShortcutFolderPanel() {
  const {
    openFolderId,
    setOpenFolderId,
    getVisibleLayout,
    editItem,
    isEditMode,
    general,
    setDraggingFolderShortcut,
  } = useLayoutStore();
  const panelRef = useRef<HTMLDivElement>(null);
  const skipNextTitleCommitRef = useRef(false);
  const visibleLayout = getVisibleLayout();
  const folderItem = openFolderId
    ? visibleLayout.find((item) => item.i === openFolderId && item.type === 'folder')
    : null;
  const folderItems = folderItem && Array.isArray(folderItem.data?.items) ? folderItem.data.items : [];
  const folderTitle = folderItem?.data?.title?.trim() || '文件夹';

  useEffect(() => {
    if (!openFolderId) return;
    if (!folderItem) {
      setOpenFolderId(null);
    }
  }, [folderItem, openFolderId, setOpenFolderId]);

  useEffect(() => {
    if (!openFolderId) return;

    const handleMouseDown = (event: globalThis.MouseEvent) => {
      const target = event.target as HTMLElement;
      if (
        panelRef.current &&
        !panelRef.current.contains(target) &&
        !target.closest(`[data-shortcut-drop-target="${openFolderId}"]`)
      ) {
        setOpenFolderId(null);
      }
    };

    const handleEscape = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpenFolderId(null);
      }
    };

    document.addEventListener('mousedown', handleMouseDown);
    document.addEventListener('keydown', handleEscape);

    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [openFolderId, setOpenFolderId]);

  if (!folderItem) return null;

  const commitTitle = (nextTitle: string) => {
    const normalizedTitle = nextTitle.trim() || '文件夹';
    editItem(folderItem.i, { title: normalizedTitle });
  };

  const handleTitleBlur = (event: React.FocusEvent<HTMLInputElement>) => {
    if (skipNextTitleCommitRef.current) {
      skipNextTitleCommitRef.current = false;
      return;
    }

    commitTitle(event.currentTarget.value);
  };

  const handleTitleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      commitTitle(event.currentTarget.value);
      event.currentTarget.blur();
    }

    if (event.key === 'Escape') {
      event.preventDefault();
      skipNextTitleCommitRef.current = true;
      event.currentTarget.value = folderItem.data?.title ?? '';
      event.currentTarget.blur();
    }
  };

  const handleDragStart = (event: DragEvent<HTMLButtonElement>, item: FolderShortcutItem) => {
    if (!isEditMode) return;

    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', item.id);
    setDraggingFolderShortcut({ folderId: folderItem.i, shortcutId: item.id });
  };

  const handleDragEnd = () => {
    setDraggingFolderShortcut(null);
  };

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-8 z-[120] flex justify-center px-6">
      <div
        ref={panelRef}
        data-folder-panel
        data-no-context-menu
        className="pointer-events-auto w-full max-w-3xl rounded-[2rem] border border-white/30 bg-white/70 p-5 shadow-2xl backdrop-blur-2xl dark:border-white/10 dark:bg-zinc-950/80"
      >
        <div className="mb-4 flex items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            {isEditMode ? (
              <input
                key={`${folderItem.i}-${folderItem.data?.title ?? ''}`}
                defaultValue={folderItem.data?.title ?? ''}
                onBlur={handleTitleBlur}
                onKeyDown={handleTitleKeyDown}
                className="w-full rounded-2xl border border-transparent bg-white/60 px-4 py-2 text-lg font-semibold text-zinc-800 outline-none ring-0 transition-all focus:border-indigo-500 focus:bg-white dark:bg-zinc-900/80 dark:text-white dark:focus:bg-zinc-900"
                placeholder="文件夹"
              />
            ) : (
              <h3 className="truncate text-lg font-semibold text-zinc-800 dark:text-white">
                {folderTitle}
              </h3>
            )}
            <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
              {folderItems.length} 个网站
              {isEditMode ? ' · 拖动卡片到页面空白处可移出文件夹' : ''}
            </p>
          </div>

          <button
            type="button"
            onClick={() => setOpenFolderId(null)}
            className="rounded-full p-2 text-zinc-500 transition-colors hover:bg-black/5 hover:text-zinc-700 dark:hover:bg-white/10 dark:hover:text-zinc-200"
            title="关闭文件夹"
          >
            <X size={18} />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
          {folderItems.map((item) => (
            <FolderShortcutCard
              key={item.id}
              item={item}
              isEditMode={isEditMode}
              openInNewTab={general.openInNewTab}
              onDragStart={handleDragStart}
              onDragEnd={handleDragEnd}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
