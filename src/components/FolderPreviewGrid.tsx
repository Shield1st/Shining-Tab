import clsx from 'clsx'
import { ShortcutIcon } from './ShortcutIcon'
import type { FolderShortcutItem } from '../store/layoutStore'
import {
  hasGapClass,
  hasPaddingClass,
  hasRoundedClass,
  hasShadowClass,
} from '../utils/classOverrides'

interface FolderPreviewGridProps {
  items?: FolderShortcutItem[]
  count?: number
  className?: string
  shellClassName?: string
  gridClassName?: string
  slotClassName?: string
  iconClassName?: string
  showCountBadge?: boolean
  highlighted?: boolean
  editMode?: boolean
  mergeAnchor?: boolean
}

function FolderPreviewCell({
  item,
  className,
  iconClassName,
}: {
  item?: FolderShortcutItem
  className?: string
  iconClassName?: string
}) {
  if (!item) {
    return (
      <div
        className={clsx(
          !hasRoundedClass(className) && 'rounded-[0.9rem]',
          'border border-white/15 bg-white/25 shadow-[inset_0_1px_0_rgba(255,255,255,0.18)] dark:border-white/10 dark:bg-black/10',
          className,
        )}
      />
    )
  }

  return (
    <div
      className={clsx(
        'aspect-square overflow-hidden border border-white/20 bg-white/65 shadow-[0_6px_14px_rgba(15,23,42,0.12)] dark:border-white/10 dark:bg-zinc-950/35',
        !hasRoundedClass(className) && 'rounded-[0.9rem]',
        !hasPaddingClass(className) && 'p-[0.22rem]',
        className,
      )}
    >
      <ShortcutIcon
        title={item.title}
        url={item.url}
        iconUrl={item.iconUrl}
        base64Icon={item.base64Icon}
        iconMode={item.iconMode}
        iconText={item.iconText}
        iconBgColor={item.iconBgColor}
        iconEmoji={item.iconEmoji}
        alt={item.title ?? '网站图标'}
        className={clsx('h-full w-full', !hasRoundedClass(iconClassName) && 'rounded-[0.75rem]', iconClassName)}
        imageClassName="rounded-[0.75rem]"
        letterClassName="rounded-[0.75rem] text-[11px] font-semibold"
      />
    </div>
  )
}

export function FolderPreviewGrid({
  items = [],
  count = items.length,
  className,
  shellClassName,
  gridClassName,
  slotClassName,
  iconClassName,
  showCountBadge = true,
  highlighted = false,
  editMode = false,
  mergeAnchor = false,
}: FolderPreviewGridProps) {
  const previewItems = items.slice(0, 4)
  const slots = Array.from({ length: 4 }, (_, index) => previewItems[index])

  return (
    <div
      data-shortcut-merge-anchor={mergeAnchor || undefined}
      className={clsx('relative', className)}
    >
      <div
        className={clsx(
          'relative overflow-hidden backdrop-blur-2xl',
          !hasRoundedClass(shellClassName) && 'rounded-[1.55rem]',
          highlighted
            ? clsx(
                'border border-[var(--accent)] bg-[var(--accent-soft)]',
                !hasShadowClass(shellClassName) &&
                  'shadow-[0_24px_48px_var(--accent-soft),inset_0_1px_0_rgba(255,255,255,0.3)]',
              )
            : clsx(
                'border border-white/35 bg-[linear-gradient(180deg,rgba(255,255,255,0.42),rgba(255,255,255,0.16))] dark:border-white/10 dark:bg-[linear-gradient(180deg,rgba(255,255,255,0.1),rgba(0,0,0,0.18))]',
                !hasShadowClass(shellClassName) &&
                  'shadow-[0_20px_32px_rgba(15,23,42,0.18),inset_0_1px_0_rgba(255,255,255,0.28)]',
              ),
          editMode && 'ring-1 ring-white/35 dark:ring-white/10',
          shellClassName,
        )}
      >
        <div className="absolute inset-x-[18%] top-2 h-4 rounded-full bg-white/35 blur-md dark:bg-white/10" />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,rgba(255,255,255,0.22),transparent_45%)]" />
        <div
          className={clsx(
            'relative grid h-full w-full grid-cols-2 overflow-hidden',
            !hasGapClass(gridClassName) && 'gap-1.5',
            !hasPaddingClass(gridClassName) && 'p-[0.5rem]',
            gridClassName,
          )}
        >
          {slots.map((slotItem, index) => (
            <FolderPreviewCell
              key={slotItem?.id ?? `empty-${index}`}
              item={slotItem}
              className={slotClassName}
              iconClassName={iconClassName}
            />
          ))}
        </div>
      </div>

      {showCountBadge && count > 0 && (
        <div className="absolute -right-1.5 -top-1.5 flex min-h-5 min-w-5 items-center justify-center rounded-full border border-white/35 bg-[var(--accent)] px-1.5 text-[10px] font-semibold text-white shadow-[0_10px_22px_var(--accent-soft)]">
          {count > 99 ? '99+' : count}
        </div>
      )}
    </div>
  )
}
