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
  const getFaviconUrl = (siteUrl: string) => {
    if (!siteUrl) return null;
    try {
      return `https://t2.gstatic.com/faviconV2?client=SOCIAL&type=FAVICON&fallback_opts=TYPE,SIZE,URL&url=${encodeURIComponent(siteUrl)}&size=128`;
    } catch (e) {
      return null;
    }
  };

  const favicon = (data as any).base64Icon || iconUrl || getFaviconUrl(url);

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
      <div className="relative mb-2 transition-transform duration-300 group-hover:scale-105">
        {/* Icon Container */}
        {favicon ? (
          <img 
            src={favicon} 
            alt={title} 
            loading="lazy"
            className="w-12 h-12 object-contain drop-shadow-md"
            onError={(e) => {
              (e.target as HTMLImageElement).style.display = 'none';
              (e.target as HTMLImageElement).nextElementSibling?.classList.remove('hidden');
            }} 
          />
        ) : null}
        <Globe 
          className={`w-10 h-10 text-zinc-600 dark:text-zinc-300 opacity-80 ${favicon ? 'hidden' : ''}`} 
        />
      </div>
      
      {/* Title Container with Auto-Glass Effect */}
      {/* Always visible semi-transparent background for better legibility, enhances on hover */}
      <div className="px-3 py-1 rounded-full bg-white/40 dark:bg-black/30 backdrop-blur-md border border-white/20 shadow-sm group-hover:bg-white/60 dark:group-hover:bg-black/50 group-hover:scale-105 widget-transition-all">
        <span 
          className="text-[11px] font-medium truncate max-w-[80px] text-center text-zinc-800 dark:text-white block leading-tight"
        >
          {title}
        </span>
      </div>
    </a>
  );
}
