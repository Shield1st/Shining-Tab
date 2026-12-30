import clsx from 'clsx'
import { twMerge } from 'tailwind-merge'
import { ShortcutIcon } from './ShortcutIcon'
import { useLayoutStore, type ShortcutIconMode } from '../store/layoutStore'

interface ShortcutGlyphProps {
  title?: string
  url?: string
  iconUrl?: string
  base64Icon?: string
  iconMode?: ShortcutIconMode
  iconText?: string
  iconBgColor?: string
  iconEmoji?: string
  className?: string
  iconWrapperClassName?: string
  iconClassName?: string
  iconLetterClassName?: string
  labelContainerClassName?: string
  labelClassName?: string
  labelMaxWidthClassName?: string
  interactive?: boolean
  active?: boolean
  labelVariant?: 'wallpaper' | 'surface'
}

export function ShortcutGlyph({
  title,
  url,
  iconUrl,
  base64Icon,
  iconMode,
  iconText,
  iconBgColor,
  iconEmoji,
  className,
  iconWrapperClassName,
  iconClassName,
  iconLetterClassName,
  labelContainerClassName,
  labelClassName,
  labelMaxWidthClassName,
  interactive = true,
  active = false,
  labelVariant = 'surface',
}: ShortcutGlyphProps) {
  const showLabels = useLayoutStore((state) => state.appearance.showLabels)
  const displayTitle = title?.trim() || url?.trim() || '网站'

  return (
    <div
      className={twMerge(clsx('flex w-full flex-col items-center justify-center', className))}
    >
      <div
        data-shortcut-merge-anchor
        className={twMerge(
          clsx(
            'relative mb-1.5 transition-transform duration-300',
            interactive && 'group-hover:scale-105',
            active && 'scale-[1.03]',
            iconWrapperClassName,
          ),
        )}
      >
        <ShortcutIcon
          title={title}
          url={url}
          iconUrl={iconUrl}
          base64Icon={base64Icon}
          iconMode={iconMode}
          iconText={iconText}
          iconBgColor={iconBgColor}
          iconEmoji={iconEmoji}
          alt={displayTitle}
          className={twMerge(
            clsx(
              'h-[var(--icon-size)] w-[var(--icon-size)] rounded-[var(--icon-radius)] drop-shadow-md',
              iconClassName,
            ),
          )}
          letterClassName={twMerge(
            clsx(
              'rounded-[var(--icon-radius)] text-2xl font-bold shadow-md',
              iconLetterClassName,
            ),
          )}
        />
      </div>

      {(showLabels || labelVariant === 'surface') &&
        (labelVariant === 'wallpaper' ? (
          <span
            data-shortcut-label
            className={twMerge(clsx('shining-label shrink-0 text-center', labelMaxWidthClassName, labelClassName))}
            title={displayTitle}
          >
            {displayTitle}
          </span>
        ) : (
          <div
            className={twMerge(
              clsx(
                'rounded-full border border-white/20 bg-white/40 px-3 py-1 shadow-sm backdrop-blur-md transition-all dark:bg-black/30',
                interactive && 'group-hover:scale-105 group-hover:bg-white/60 dark:group-hover:bg-black/50',
                active && 'bg-white/70 dark:bg-black/45',
                labelContainerClassName,
              ),
            )}
          >
            <span
              className={twMerge(
                clsx(
                  'block max-w-[80px] truncate text-center text-[11px] font-medium leading-tight text-zinc-800 dark:text-white',
                  labelMaxWidthClassName,
                  labelClassName,
                ),
              )}
              title={displayTitle}
            >
              {displayTitle}
            </span>
          </div>
        ))}
    </div>
  )
}
