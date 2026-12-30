import { useEffect, useMemo, useState } from 'react';
import clsx from 'clsx';
import { twMerge } from 'tailwind-merge';
import type { ShortcutIconMode } from '../store/layoutStore';
import {
  clampShortcutEmoji,
  getGradientFromTitle,
  getShortcutBadgeText,
  getShortcutIconCandidates,
  getShortcutLetter,
  preloadFirstValidShortcutIcon,
  resolveShortcutBg,
  resolveShortcutDisplayTitle,
} from '../utils/shortcutHelpers';
import { sanitizeRasterIconDataUrl } from '../utils/safeUrl';

interface ShortcutIconProps {
  title?: string;
  url?: string;
  iconUrl?: string;
  base64Icon?: string;
  iconMode?: ShortcutIconMode;
  iconText?: string;
  iconBgColor?: string;
  iconEmoji?: string;
  alt?: string;
  className?: string;
  imageClassName?: string;
  letterClassName?: string;
  emptyClassName?: string;
  loading?: 'eager' | 'lazy';
  showEmptyPlaceholder?: boolean;
}

function getBadgeScaleClass(text: string): string {
  const length = Array.from(text).length;
  if (length <= 1) return 'text-[1em]';
  if (length === 2) return 'text-[0.82em]';
  if (length === 3) return 'text-[0.66em]';
  return 'text-[0.54em]';
}

export function ShortcutIcon({
  title,
  url,
  iconUrl,
  base64Icon,
  iconMode = 'auto',
  iconText,
  iconBgColor,
  iconEmoji,
  alt,
  className,
  imageClassName,
  letterClassName,
  emptyClassName,
  loading = 'lazy',
  showEmptyPlaceholder = false,
}: ShortcutIconProps) {
  const displayTitle = resolveShortcutDisplayTitle(title, url);
  const safeBase64Icon = useMemo(() => sanitizeRasterIconDataUrl(base64Icon), [base64Icon]);
  const lookupKey = `${iconMode}|${safeBase64Icon ?? ''}|${iconUrl ?? ''}|${url ?? ''}`;
  const [brokenStoredIconKey, setBrokenStoredIconKey] = useState<string | null>(null);
  const [resolvedRemoteIcon, setResolvedRemoteIcon] = useState<{ key: string; src: string | null }>({
    key: '',
    src: null,
  });
  const isStoredIconBroken = brokenStoredIconKey === lookupKey;

  const remoteCandidates = useMemo(() => {
    if (iconMode !== 'auto') {
      return [];
    }

    return getShortcutIconCandidates(url, iconUrl);
  }, [iconMode, iconUrl, url]);

  useEffect(() => {
    let cancelled = false;

    if (
      iconMode !== 'auto' ||
      !remoteCandidates.length ||
      (Boolean(safeBase64Icon) && !isStoredIconBroken)
    ) {
      return () => {
        cancelled = true;
      };
    }

    preloadFirstValidShortcutIcon(remoteCandidates).then((iconSource) => {
      if (!cancelled) {
        setResolvedRemoteIcon({ key: lookupKey, src: iconSource });
      }
    });

    return () => {
      cancelled = true;
    };
  }, [safeBase64Icon, iconMode, isStoredIconBroken, lookupKey, remoteCandidates]);

  if (iconMode === 'text') {
    const badgeText = getShortcutBadgeText(iconText, displayTitle || '?');
    const bg = resolveShortcutBg(iconBgColor, 'text', displayTitle || '?');

    return (
      <div
        data-shortcut-icon-root
        className={twMerge(
          clsx(
            'flex shrink-0 items-center justify-center overflow-hidden rounded-xl',
            className,
          ),
        )}
      >
        <div
          data-icon-mode="text"
          style={bg.style}
          className={twMerge(
            clsx(
              'flex h-full w-full items-center justify-center rounded-xl px-1 text-white shadow-sm select-none',
              letterClassName,
              bg.className,
            ),
          )}
        >
          <span className={clsx('leading-none tracking-tight whitespace-nowrap', getBadgeScaleClass(badgeText))}>
            {badgeText}
          </span>
        </div>
      </div>
    );
  }

  if (iconMode === 'emoji') {
    const emoji = clampShortcutEmoji(iconEmoji) || '✨';
    const bg = resolveShortcutBg(iconBgColor, 'emoji', displayTitle || '?');

    return (
      <div
        data-shortcut-icon-root
        className={twMerge(
          clsx(
            'flex shrink-0 items-center justify-center overflow-hidden rounded-xl',
            className,
          ),
        )}
      >
        <div
          data-icon-mode="emoji"
          style={bg.style}
          className={twMerge(
            clsx(
              'flex h-full w-full items-center justify-center rounded-xl shadow-sm select-none',
              letterClassName,
              bg.className,
            ),
          )}
        >
          <span className="leading-none text-[1.05em]" role="img" aria-label={alt ?? displayTitle ?? '图标'}>
            {emoji}
          </span>
        </div>
      </div>
    );
  }

  const shouldUseStoredIcon =
    (iconMode === 'auto' || iconMode === 'manual') && Boolean(safeBase64Icon) && !isStoredIconBroken;
  const remoteIcon =
    iconMode === 'auto' && resolvedRemoteIcon.key === lookupKey ? resolvedRemoteIcon.src : null;
  const resolvedIcon = shouldUseStoredIcon ? safeBase64Icon : remoteIcon;

  if (showEmptyPlaceholder && !resolvedIcon && !displayTitle) {
    return (
      <div
        className={twMerge(
          clsx(
          'flex items-center justify-center rounded-xl border border-dashed border-zinc-200 bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800',
          className,
          emptyClassName,
          ),
        )}
      >
        <div className="h-4 w-4 rounded-full bg-zinc-300 opacity-50 dark:bg-zinc-600" />
      </div>
    );
  }

  if (resolvedIcon) {
    return (
      <div
        data-shortcut-icon-root
        className={twMerge(
          clsx(
            'flex shrink-0 items-center justify-center overflow-hidden rounded-xl',
            className,
          ),
        )}
      >
        <img
          src={resolvedIcon}
          alt={alt ?? displayTitle ?? '网站图标'}
          loading={loading}
          className={twMerge(
            clsx(
              'h-full w-full rounded-xl object-contain',
              imageClassName,
            ),
          )}
          onError={() => {
            if (shouldUseStoredIcon) {
              setBrokenStoredIconKey(lookupKey);
              return;
            }

            setResolvedRemoteIcon({ key: lookupKey, src: null });
          }}
        />
      </div>
    );
  }

  return (
    <div
      data-shortcut-icon-root
      className={twMerge(
        clsx(
          'flex shrink-0 items-center justify-center overflow-hidden rounded-xl',
          className,
        ),
      )}
    >
      <div
        className={twMerge(
          clsx(
            'flex h-full w-full items-center justify-center rounded-xl bg-gradient-to-br text-white shadow-sm select-none',
            getGradientFromTitle(displayTitle || '?'),
            letterClassName,
          ),
        )}
      >
        {getShortcutLetter(displayTitle || '?')}
      </div>
    </div>
  );
}
