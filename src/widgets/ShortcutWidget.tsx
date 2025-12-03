import { Globe } from 'lucide-react';
import { useLayoutStore } from '../store/layoutStore';

interface ShortcutWidgetProps {
  data?: {
    title?: string;
    url?: string;
    iconUrl?: string;
  };
}

export function ShortcutWidget({ data }: ShortcutWidgetProps) {
  const { title = 'New Site', url = '', iconUrl } = data || {};
  const { isEditMode, general } = useLayoutStore();

  // Helper to get favicon
  const getFavicon = (siteUrl: string) => {
    if (!siteUrl) return null;
    try {
      const domain = new URL(siteUrl).hostname;
      return `https://www.google.com/s2/favicons?domain=${domain}&sz=128`;
    } catch (e) {
      return null;
    }
  };

  const favicon = iconUrl || getFavicon(url);

  const handleClick = (e: React.MouseEvent) => {
    if (isEditMode) {
      e.preventDefault();
      e.stopPropagation();
    }
  };

  return (
    <a
      href={url}
      target={general.openInNewTab ? "_blank" : "_self"}
      onClick={handleClick}
      className={`flex flex-col items-center justify-center h-full w-full group transition-all ${isEditMode ? 'cursor-grab' : 'cursor-pointer'}`}
      draggable={false}
    >
      <div className="relative mb-2 transition-transform duration-300 group-hover:scale-110 group-hover:-translate-y-1">
        {/* Icon Container - No background box, just the icon floating */}
        {favicon ? (
          <img 
            src={favicon} 
            alt={title} 
            className="w-12 h-12 object-contain drop-shadow-lg filter"
            onError={(e) => {
              (e.target as HTMLImageElement).style.display = 'none';
              (e.target as HTMLImageElement).nextElementSibling?.classList.remove('hidden');
            }} 
          />
        ) : null}
        <Globe 
          className={`w-10 h-10 text-white/80 drop-shadow-lg ${favicon ? 'hidden' : ''}`} 
        />
      </div>
      
      {/* Title with pill background for perfect legibility on any wallpaper */}
      <div className="px-2 py-0.5 rounded-full bg-white/40 dark:bg-black/30 backdrop-blur-sm shadow-sm mt-1 transition-colors group-hover:bg-white/60 dark:group-hover:bg-black/50">
        <span 
          className="text-[10px] font-semibold truncate max-w-[100%] text-center text-zinc-800 dark:text-white block leading-tight"
        >
          {title}
        </span>
      </div>
    </a>
  );
}
