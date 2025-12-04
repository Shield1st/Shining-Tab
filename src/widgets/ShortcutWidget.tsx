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
      // Use t2.gstatic.com for better high-res icons
      return `https://t2.gstatic.com/faviconV2?client=SOCIAL&type=FAVICON&fallback_opts=TYPE,SIZE,URL&url=${encodeURIComponent(siteUrl)}&size=128`;
    } catch (e) {
      return null;
    }
  };

  // Priority: 1. Base64/Stored Icon 2. Custom URL 3. Google API
  // We assume data.icon might store the base64 string in the future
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
          className={`w-10 h-10 text-zinc-400 dark:text-zinc-500 ${favicon ? 'hidden' : ''}`} 
        />
      </div>
      
      {/* Title */}
      <div className="px-2 py-1 rounded-md transition-colors group-hover:bg-white/20 dark:group-hover:bg-black/20">
        <span 
          className="text-xs font-medium truncate max-w-[100%] text-center text-zinc-700 dark:text-zinc-200 block leading-tight shadow-black/5 drop-shadow-sm"
        >
          {title}
        </span>
      </div>
    </a>
  );
}
