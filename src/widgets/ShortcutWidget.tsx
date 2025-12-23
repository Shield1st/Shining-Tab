import { useState } from 'react';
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
  const [iconFailed, setIconFailed] = useState(false);
  const [fallbackFailed, setFallbackFailed] = useState(false);

  // Get Google favicon service URL
  const getGoogleFaviconUrl = (siteUrl: string) => {
    if (!siteUrl) return null;
    try {
      return `https://t2.gstatic.com/faviconV2?client=SOCIAL&type=FAVICON&fallback_opts=TYPE,SIZE,URL&url=${encodeURIComponent(siteUrl)}&size=128`;
    } catch (e) {
      return null;
    }
  };

  // Get direct favicon URL from the website
  const getDirectFaviconUrl = (siteUrl: string) => {
    if (!siteUrl) return null;
    try {
      const urlObj = new URL(siteUrl);
      return `${urlObj.origin}/favicon.ico`;
    } catch (e) {
      return null;
    }
  };

  // Priority: base64Icon > iconUrl > Google service > direct /favicon.ico > Globe
  const base64Icon = (data as any)?.base64Icon;
  const googleFavicon = getGoogleFaviconUrl(url);
  const directFavicon = getDirectFaviconUrl(url);

  // Determine which icon source to use
  let currentFavicon: string | null = null;
  if (base64Icon) {
    currentFavicon = base64Icon;
  } else if (iconUrl) {
    currentFavicon = iconUrl;
  } else if (!iconFailed && googleFavicon) {
    currentFavicon = googleFavicon;
  } else if (!fallbackFailed && directFavicon) {
    currentFavicon = directFavicon;
  }

  const handleIconError = () => {
    if (!iconFailed) {
      // First failure: Google service failed, try direct favicon
      setIconFailed(true);
    } else if (!fallbackFailed) {
      // Second failure: direct favicon also failed, show Globe
      setFallbackFailed(true);
    }
  };

  const handleClick = (e: React.MouseEvent) => {
    if (isEditMode) {
      e.preventDefault();
      e.stopPropagation();
    }
  };

  const getGradientFromTitle = (title: string) => {
    const gradients = [
      'from-blue-400 to-indigo-500',
      'from-emerald-400 to-teal-500',
      'from-orange-400 to-pink-500',
      'from-purple-400 to-indigo-500',
      'from-cyan-400 to-blue-500',
      'from-rose-400 to-red-500',
      'from-amber-400 to-orange-500',
      'from-lime-400 to-green-500',
    ];
    let hash = 0;
    for (let i = 0; i < title.length; i++) {
      hash = title.charCodeAt(i) + ((hash << 5) - hash);
    }
    return gradients[Math.abs(hash) % gradients.length];
  };

  const showGlobe = !currentFavicon || (iconFailed && fallbackFailed);
  const firstLetter = title ? title.charAt(0).toUpperCase() : '?';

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
        {currentFavicon && !showGlobe ? (
          <img
            src={currentFavicon}
            alt={title}
            loading="lazy"
            className="w-12 h-12 object-contain drop-shadow-md rounded-xl"
            onError={handleIconError}
          />
        ) : (
          <div className={`w-12 h-12 rounded-xl flex items-center justify-center bg-gradient-to-br ${getGradientFromTitle(title)} shadow-md text-white font-bold text-2xl select-none`}>
            {firstLetter}
          </div>
        )}
      </div>

      {/* Title Container with Glass Effect */}
      <div className="px-3 py-1 rounded-full bg-white/40 dark:bg-black/30 backdrop-blur-md border border-white/20 shadow-sm group-hover:bg-white/60 dark:group-hover:bg-black/50 group-hover:scale-105 transition-all">
        <span
          className="text-[11px] font-medium truncate max-w-[80px] text-center text-zinc-800 dark:text-white block leading-tight"
          title={title}
        >
          {title}
        </span>
      </div>
    </a>
  );
}
