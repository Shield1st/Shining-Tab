import { useEffect, useMemo, useState } from 'react';
import { useLayoutStore } from '../store/layoutStore';
import {
  getGradientFromTitle,
  getShortcutIconCandidates,
  getShortcutLetter,
  preloadFirstValidShortcutIcon,
} from '../utils/shortcutHelpers';

interface ShortcutWidgetProps {
  data?: {
    title?: string;
    url?: string;
    iconUrl?: string;
    base64Icon?: string;
  };
}

export function ShortcutWidget({ data }: ShortcutWidgetProps) {
  const { title = 'New Site', url = '', iconUrl, base64Icon } = data || {};
  const { isEditMode, general } = useLayoutStore();
  const lookupKey = `${base64Icon ?? ''}|${iconUrl ?? ''}|${url}`;
  const [resolvedIconState, setResolvedIconState] = useState<{ key: string; src: string | null }>({
    key: '',
    src: null,
  });

  const candidates = useMemo(() => getShortcutIconCandidates(url, iconUrl), [iconUrl, url]);

  useEffect(() => {
    let cancelled = false;

    if (base64Icon || candidates.length === 0) {
      return () => {
        cancelled = true;
      };
    }

    preloadFirstValidShortcutIcon(candidates).then((iconSource) => {
      if (!cancelled) {
        setResolvedIconState({ key: lookupKey, src: iconSource });
      }
    });

    return () => {
      cancelled = true;
    };
  }, [base64Icon, candidates, lookupKey]);

  const resolvedIcon = base64Icon ?? (resolvedIconState.key === lookupKey ? resolvedIconState.src : null);

  const handleClick = (event: React.MouseEvent) => {
    if (isEditMode) {
      event.preventDefault();
      event.stopPropagation();
    }
  };

  const firstLetter = getShortcutLetter(title);

  return (
    <a
      href={url}
      target={general.openInNewTab ? '_blank' : '_self'}
      onClick={handleClick}
      className={`flex h-full w-full flex-col items-center justify-center group transition-all ${isEditMode ? 'cursor-grab' : 'cursor-pointer'}`}
      draggable={false}
    >
      <div className="relative mb-2 transition-transform duration-300 group-hover:scale-105">
        {resolvedIcon ? (
          <img
            src={resolvedIcon}
            alt={title}
            loading="lazy"
            className="h-12 w-12 rounded-xl object-contain drop-shadow-md"
            onError={() => setResolvedIconState({ key: lookupKey, src: null })}
          />
        ) : (
          <div
            className={`flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br ${getGradientFromTitle(title)} text-2xl font-bold text-white shadow-md select-none`}
          >
            {firstLetter}
          </div>
        )}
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
