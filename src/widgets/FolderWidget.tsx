import { memo } from 'react'
import clsx from 'clsx'
import { useLayoutStore, type FolderShortcutItem } from '../store/layoutStore'
import { FolderPreviewGrid } from '../components/FolderPreviewGrid'

interface FolderWidgetProps {
  id: string
  data?: {
    title?: string
    items?: FolderShortcutItem[]
  }
}

export const FolderWidget = memo(function FolderWidget({ id, data }: FolderWidgetProps) {
  const isEditMode = useLayoutStore((state) => state.isEditMode)
  const isOpen = useLayoutStore((state) => state.openFolderId === id)
  const setOpenFolderId = useLayoutStore((state) => state.setOpenFolderId)
  const showLabels = useLayoutStore((state) => state.appearance.showLabels)
  const items = Array.isArray(data?.items) ? data.items : []
  const title = data?.title?.trim() || '文件夹'

  const handleOpen = (event: React.MouseEvent<HTMLButtonElement>) => {
    event.preventDefault()
    event.stopPropagation()
    setOpenFolderId(isOpen ? null : id)
  }

  return (
    <button
      type="button"
      data-folder-origin-id={id}
      onClick={handleOpen}
      className={clsx(
        'group relative flex h-full w-full cursor-pointer flex-col items-center justify-center transition-all',
        isEditMode ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer',
      )}
      draggable={false}
    >
      <div className="flex flex-col items-center">
        <FolderPreviewGrid
          items={items}
          count={items.length}
          editMode={isEditMode}
          highlighted={isOpen}
          showCountBadge={items.length > 4}
          mergeAnchor
          className={clsx('mb-1.5 h-[var(--icon-size)] w-[var(--icon-size)] transition-all duration-300', isOpen && 'scale-[1.04]')}
          shellClassName={clsx(
            'h-full w-full rounded-[var(--icon-radius)]',
            isOpen &&
              'shadow-[0_22px_46px_rgba(99,102,241,0.28),inset_0_1px_0_rgba(255,255,255,0.32)]',
          )}
          gridClassName="gap-[0.24rem] p-[0.32rem]"
          slotClassName="rounded-[0.45rem] p-[0.12rem]"
          iconClassName="rounded-[0.35rem]"
        />

        {showLabels && (
          <span data-shortcut-label className="shining-label text-center" title={title}>
            {title}
          </span>
        )}
      </div>
    </button>
  )
})
