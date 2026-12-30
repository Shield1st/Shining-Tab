import clsx from 'clsx'
import { ShortcutIcon } from './ShortcutIcon'
import { useLayoutStore, type ShortcutIconMode } from '../store/layoutStore'
import {
  hasDarkBgClass,
  hasFontWeightClass,
  hasHeightClass,
  hasLightBgClass,
  hasMaxWidthClass,
  hasRoundedClass,
  hasShadowClass,
  hasTextSizeClass,
  hasWidthClass,
} from '../utils/classOverrides'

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

  const hasCustomLabelLightBg = hasLightBgClass(labelContainerClassName)
  const hasCustomLabelDarkBg = hasDarkBgClass(labelContainerClassName)
  const combinedLabelWidthOverrides = clsx(labelMaxWidthClassName, labelClassName)

  return (
    <div className={clsx('flex w-full flex-col items-center justify-center', className)}>
      <div
        data-shortcut-merge-anchor
        className={clsx(
          'relative mb-1.5 transition-transform duration-300',
          interactive && 'group-hover:scale-105',
          active && 'scale-[1.03]',
          iconWrapperClassName,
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
          className={clsx(
            !hasHeightClass(iconClassName) && 'h-[var(--icon-size)]',
            !hasWidthClass(iconClassName) && 'w-[var(--icon-size)]',
            !hasRoundedClass(iconClassName) && 'rounded-[var(--icon-radius)]',
            'drop-shadow-md',
            iconClassName,
          )}
          letterClassName={clsx(
            !hasRoundedClass(iconLetterClassName) && 'rounded-[var(--icon-radius)]',
            !hasTextSizeClass(iconLetterClassName) && 'text-2xl',
            !hasFontWeightClass(iconLetterClassName) && 'font-bold',
            !hasShadowClass(iconLetterClassName) && 'shadow-md',
            iconLetterClassName,
          )}
        />
      </div>

      {(showLabels || labelVariant === 'surface') &&
        (labelVariant === 'wallpaper' ? (
          <span
            data-shortcut-label
            className={clsx('shining-label shrink-0 text-center', labelMaxWidthClassName, labelClassName)}
            title={displayTitle}
          >
            {displayTitle}
          </span>
        ) : (
          <div
            className={clsx(
              'rounded-full border border-white/20 px-3 py-1 shadow-sm backdrop-blur-md transition-all',
              !hasCustomLabelLightBg && (active ? 'bg-white/70' : 'bg-white/40'),
              !hasCustomLabelDarkBg && (active ? 'dark:bg-black/45' : 'dark:bg-black/30'),
              interactive && 'group-hover:scale-105 group-hover:bg-white/60 dark:group-hover:bg-black/50',
              labelContainerClassName,
            )}
          >
            <span
              className={clsx(
                'block truncate text-center text-[11px] font-medium leading-tight text-zinc-800 dark:text-white',
                !hasMaxWidthClass(combinedLabelWidthOverrides) && 'max-w-[80px]',
                labelMaxWidthClassName,
                labelClassName,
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
