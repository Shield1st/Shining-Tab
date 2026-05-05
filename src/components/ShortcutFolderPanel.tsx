import { useEffect, useRef, type DragEvent, type KeyboardEvent, type MouseEvent } from 'react';
import { ExternalLink, GripHorizontal, X } from 'lucide-react';
import clsx from 'clsx';
import { useLayoutStore, type FolderShortcutItem } from '../store/layoutStore';
import { ShortcutIcon } from './ShortcutIcon';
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
        <ShortcutIcon
          title={item.title}
          url={item.url}
          iconUrl={item.iconUrl}
          base64Icon={item.base64Icon}
          iconMode={item.iconMode}
          alt={title}
          className="h-12 w-12 shadow-sm"
          letterClassName={clsx('text-xl font-bold', getGradientFromTitle(title))}
        />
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
    draggingFolderShortcut,
    setDraggingFolderShortcut,
  } = useLayoutStore();
  const panelRef = useRef<HTMLDivElement>(null);
  const skipNextTitleCommitRef = useRef(false);
  const dragPreviewRef = useRef<HTMLDivElement | null>(null);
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
    const handleEscape = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpenFolderId(null);
      }
    };

    document.addEventListener('keydown', handleEscape);

    return () => {
      document.removeEventListener('keydown', handleEscape);
    };
  }, [openFolderId, setOpenFolderId]);

  useEffect(
    () => () => {
      dragPreviewRef.current?.remove();
      dragPreviewRef.current = null;
    },
    [],
  );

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
    dragPreviewRef.current?.remove();

    const title = item.title?.trim() || item.url?.trim() || '网站';
    const dragPreview = document.createElement('div');
    const isDarkTheme = Boolean(document.querySelector('.dark'));
    dragPreview.className = `${isDarkTheme ? 'dark ' : ''}pointer-events-none fixed left-[-9999px] top-[-9999px] z-[9999]`;

    const content = document.createElement('div');
    content.className = 'flex flex-col items-center gap-2';
    const renderedIcon = event.currentTarget.querySelector<HTMLElement>('[data-shortcut-icon-root]');

    if (renderedIcon) {
      const clonedIcon = renderedIcon.cloneNode(true) as HTMLElement;
      clonedIcon.classList.remove('h-full', 'w-full');
      clonedIcon.classList.add('h-12', 'w-12', 'drop-shadow-md');

      if (clonedIcon instanceof HTMLImageElement) {
        clonedIcon.loading = 'eager';
      }

      content.appendChild(clonedIcon);
    } else if (item.iconMode !== 'letter' && item.base64Icon) {
      const image = document.createElement('img');
      image.src = item.base64Icon;
      image.alt = title;
      image.className = 'h-12 w-12 rounded-xl object-contain drop-shadow-md';
      content.appendChild(image);
    } else {
      const letterIcon = document.createElement('div');
      letterIcon.className = `flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br ${getGradientFromTitle(title)} text-2xl font-bold text-white shadow-md`;
      letterIcon.textContent = getShortcutLetter(title);
      content.appendChild(letterIcon);
    }

    const label = document.createElement('div');
    label.className =
      'max-w-[96px] rounded-full border border-white/25 bg-white/75 px-3 py-1 text-center text-[11px] font-medium leading-tight text-zinc-800 shadow-sm backdrop-blur-md dark:border-white/10 dark:bg-black/45 dark:text-white';
    label.textContent = title;
    content.appendChild(label);

    dragPreview.appendChild(content);

    document.body.appendChild(dragPreview);
    dragPreviewRef.current = dragPreview;
    event.dataTransfer.setDragImage(dragPreview, 24, 24);
    setDraggingFolderShortcut({ folderId: folderItem.i, shortcutId: item.id });
  };

  const handleDragEnd = () => {
    dragPreviewRef.current?.remove();
    dragPreviewRef.current = null;
    setDraggingFolderShortcut(null);
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-[120]">
      <div
        className={clsx(
          'absolute inset-0 bg-black/25 backdrop-blur-md transition-opacity duration-200',
          draggingFolderShortcut ? 'pointer-events-none opacity-0' : 'pointer-events-auto opacity-100',
        )}
        onMouseDown={() => setOpenFolderId(null)}
      />

      <div className="pointer-events-none absolute inset-0 flex items-center justify-center px-6 py-12">
        <div
          ref={panelRef}
          data-folder-panel
          data-no-context-menu
          className="pointer-events-auto w-full max-w-4xl overflow-hidden rounded-[2.75rem] border border-white/30 bg-white/75 shadow-[0_30px_90px_rgba(15,23,42,0.28)] backdrop-blur-3xl dark:border-white/10 dark:bg-zinc-950/82"
        >
          <div className="border-b border-white/30 bg-white/35 px-6 py-5 dark:border-white/10 dark:bg-white/[0.03]">
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0 flex-1">
                {isEditMode ? (
                  <input
                    key={`${folderItem.i}-${folderItem.data?.title ?? ''}`}
                    defaultValue={folderItem.data?.title ?? ''}
                    onBlur={handleTitleBlur}
                    onKeyDown={handleTitleKeyDown}
                    className="w-full rounded-2xl border border-transparent bg-white/70 px-4 py-2 text-xl font-semibold text-zinc-800 outline-none ring-0 transition-all focus:border-indigo-500 focus:bg-white dark:bg-zinc-900/80 dark:text-white dark:focus:bg-zinc-900"
                    placeholder="文件夹"
                  />
                ) : (
                  <h3 className="truncate text-xl font-semibold text-zinc-800 dark:text-white">
                    {folderTitle}
                  </h3>
                )}
                <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
                  {folderItems.length} 个网站
                  {isEditMode ? ' · 拖动图标到页面空白处可移出文件夹' : ''}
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
          </div>

          <div className="max-h-[min(68vh,36rem)] overflow-y-auto px-6 py-6">
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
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
      </div>
    </div>
  );
}
