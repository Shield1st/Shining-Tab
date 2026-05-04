import clsx from 'clsx';
import { useLayoutStore, type FolderShortcutItem } from '../store/layoutStore';
import { getGradientFromTitle, getShortcutLetter } from '../utils/shortcutHelpers';

interface FolderWidgetProps {
  id: string;
  data?: {
    title?: string;
    items?: FolderShortcutItem[];
  };
}

function FolderPreviewCell({ item }: { item?: FolderShortcutItem }) {
  if (!item) {
    return <div className="rounded-lg bg-white/35 dark:bg-black/20" />;
  }

  if (item.base64Icon) {
    return (
      <div className="rounded-lg bg-white/55 dark:bg-black/30 p-1 shadow-sm">
        <img
          src={item.base64Icon}
          alt={item.title ?? '网站图标'}
          className="h-full w-full rounded-md object-contain"
          loading="lazy"
        />
      </div>
    );
  }

  const previewTitle = item.title?.trim() || item.url?.trim() || '?';

  return (
    <div
      className={clsx(
        'flex items-center justify-center rounded-lg bg-gradient-to-br text-sm font-semibold text-white shadow-sm',
        getGradientFromTitle(previewTitle),
      )}
    >
      {getShortcutLetter(previewTitle)}
    </div>
  );
}

export function FolderWidget({ id, data }: FolderWidgetProps) {
  const { isEditMode, openFolderId, setOpenFolderId } = useLayoutStore();
  const items = Array.isArray(data?.items) ? data.items : [];
  const title = data?.title?.trim() || '文件夹';
  const isOpen = openFolderId === id;

  const handleOpen = (event: React.MouseEvent<HTMLButtonElement>) => {
    event.preventDefault();
    event.stopPropagation();
    setOpenFolderId(isOpen ? null : id);
  };

  return (
    <button
      type="button"
      onClick={handleOpen}
      className={clsx(
        'group flex h-full w-full cursor-pointer flex-col items-center justify-center transition-all',
        isEditMode ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer',
      )}
      draggable={false}
    >
      <div
        className={clsx(
          'relative mb-2 grid h-14 w-14 grid-cols-2 gap-1 rounded-[1.35rem] border border-white/35 bg-white/45 p-2 shadow-lg backdrop-blur-xl transition-all duration-300 dark:border-white/10 dark:bg-black/25',
          'group-hover:scale-[1.03] group-hover:bg-white/60 dark:group-hover:bg-black/35',
          isOpen && 'ring-2 ring-indigo-500/60 ring-offset-2 ring-offset-transparent',
        )}
      >
        {items.slice(0, 4).map((item) => (
          <FolderPreviewCell key={item.id} item={item} />
        ))}
        {Array.from({ length: Math.max(0, 4 - items.length) }).map((_, index) => (
          <FolderPreviewCell key={`empty-${index}`} />
        ))}

        <div className="absolute -right-1 -top-1 flex min-h-5 min-w-5 items-center justify-center rounded-full bg-indigo-500 px-1.5 text-[10px] font-semibold text-white shadow-md">
          {items.length}
        </div>
      </div>

      <div className="rounded-full border border-white/20 bg-white/40 px-3 py-1 shadow-sm backdrop-blur-md transition-all group-hover:bg-white/60 dark:border-white/10 dark:bg-black/30 dark:group-hover:bg-black/45">
        <span
          className="block max-w-[88px] truncate text-center text-[11px] font-medium leading-tight text-zinc-800 dark:text-white"
          title={title}
        >
          {title}
        </span>
      </div>
    </button>
  );
}
