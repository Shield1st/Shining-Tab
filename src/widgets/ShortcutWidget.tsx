import { useLayoutStore, type ShortcutIconMode } from '../store/layoutStore';
import { ShortcutIcon } from '../components/ShortcutIcon';

interface ShortcutWidgetProps {
  data?: {
    title?: string;
    url?: string;
    iconUrl?: string;
    base64Icon?: string;
    iconMode?: ShortcutIconMode;
  };
}

export function ShortcutWidget({ data }: ShortcutWidgetProps) {
  const { title = 'New Site', url = '', iconUrl, base64Icon, iconMode } = data || {};
  const { isEditMode, general } = useLayoutStore();

  const handleClick = (event: React.MouseEvent) => {
    if (isEditMode) {
      event.preventDefault();
      event.stopPropagation();
    }
  };

  return (
    <a
      href={url}
      target={general.openInNewTab ? '_blank' : '_self'}
      onClick={handleClick}
      className={`flex h-full w-full flex-col items-center justify-center group transition-all ${isEditMode ? 'cursor-grab' : 'cursor-pointer'}`}
      draggable={false}
    >
      <div className="relative mb-2 transition-transform duration-300 group-hover:scale-105">
        <ShortcutIcon
          title={title}
          url={url}
          iconUrl={iconUrl}
          base64Icon={base64Icon}
          iconMode={iconMode}
          alt={title}
          className="h-12 w-12 drop-shadow-md"
          letterClassName="text-2xl font-bold shadow-md"
        />
      </div>

      <div className="rounded-full border border-white/20 bg-white/40 px-3 py-1 shadow-sm backdrop-blur-md transition-all group-hover:scale-105 group-hover:bg-white/60 dark:bg-black/30 dark:group-hover:bg-black/50">
        <span
          className="block max-w-[80px] truncate text-center text-[11px] font-medium leading-tight text-zinc-800 dark:text-white"
          title={title}
        >
          {title}
        </span>
      </div>
    </a>
  );
}
