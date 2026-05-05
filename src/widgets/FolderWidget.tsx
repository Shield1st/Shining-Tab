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

export function FolderWidget({ id, data }: FolderWidgetProps) {
  const { isEditMode, openFolderId, setOpenFolderId } = useLayoutStore()
  const items = Array.isArray(data?.items) ? data.items : []
  const title = data?.title?.trim() || '文件夹'
  const isOpen = openFolderId === id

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
          className={clsx('mb-2 h-12 w-12 transition-all duration-300', isOpen && 'scale-[1.04]')}
          shellClassName={clsx(
            'h-full w-full',
            isOpen &&
              'shadow-[0_22px_46px_rgba(99,102,241,0.28),inset_0_1px_0_rgba(255,255,255,0.32)]',
          )}
          gridClassName="gap-[0.24rem] p-[0.32rem]"
          slotClassName="rounded-[0.45rem] p-[0.12rem]"
          iconClassName="rounded-[0.35rem]"
        />

        <div className="rounded-full border border-white/20 bg-white/40 px-3 py-1 shadow-sm backdrop-blur-md transition-all group-hover:bg-white/60 dark:border-white/10 dark:bg-black/30 dark:group-hover:bg-black/45">
          <span
            className="block max-w-[88px] truncate text-center text-[11px] font-medium leading-tight text-zinc-800 dark:text-white"
            title={title}
          >
            {title}
          </span>
        </div>
      </div>
    </button>
  )
}
