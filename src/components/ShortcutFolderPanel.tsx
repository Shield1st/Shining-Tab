import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type DragEvent,
  type KeyboardEvent,
  type MouseEvent,
} from 'react'
import { Edit2, ExternalLink, Plus, X } from 'lucide-react'
import clsx from 'clsx'
import { useShallow } from 'zustand/react/shallow'
import { useLayoutStore, type FolderShortcutItem } from '../store/layoutStore'
import { ShortcutGlyph } from './ShortcutGlyph'
import { getGradientFromTitle, getShortcutLetter } from '../utils/shortcutHelpers'
import { Z_INDEX, markEscapeEventHandled } from '../utils/overlayGuard'
import { openExternalUrl, sanitizeRasterIconDataUrl } from '../utils/safeUrl'
import { openFolderShortcuts } from '../utils/folderBatchOpen'
import { useDismissibleLayer } from '../hooks/useDismissibleLayer'
import { useDialogFocusTrap } from '../hooks/useDialogFocusTrap'
import { useAnimatedPresence } from '../hooks/useAnimatedPresence'

function getOriginMotion(originElement: HTMLElement | null) {
  if (!originElement || typeof window === 'undefined') {
    return { x: 0, y: 36, scale: 0.76 }
  }

  const rect = originElement.getBoundingClientRect()
  const originCenterX = rect.left + rect.width / 2
  const originCenterY = rect.top + rect.height / 2

  return {
    x: (originCenterX - window.innerWidth / 2) * 0.58,
    y: (originCenterY - window.innerHeight / 2) * 0.38,
    scale: 0.34,
  }
}

function haveSameFolderItemOrder(
  previousItems: FolderShortcutItem[],
  nextItems: FolderShortcutItem[],
): boolean {
  if (previousItems.length !== nextItems.length) {
    return false
  }

  return previousItems.every((item, index) => item.id === nextItems[index]?.id)
}

interface FolderReorderTarget {
  targetId: string
  insertAfter: boolean
}

function reorderFolderItems(
  items: FolderShortcutItem[],
  draggedId: string,
  targetIndex: number,
): FolderShortcutItem[] {
  const sourceIndex = items.findIndex((item) => item.id === draggedId)

  if (sourceIndex === -1) {
    return items
  }

  const nextItems = [...items]
  const [draggedItem] = nextItems.splice(sourceIndex, 1)

  if (!draggedItem) {
    return items
  }

  const clampedTargetIndex = Math.max(0, Math.min(targetIndex, nextItems.length))
  nextItems.splice(clampedTargetIndex, 0, draggedItem)
  return nextItems
}

function getFolderDropIndex(
  items: FolderShortcutItem[],
  draggedId: string,
  targetId: string,
  insertAfter: boolean,
): number | null {
  const remainingItems = items.filter((item) => item.id !== draggedId)
  const targetIndex = remainingItems.findIndex((item) => item.id === targetId)

  if (targetIndex === -1) {
    return null
  }

  return targetIndex + (insertAfter ? 1 : 0)
}

function shouldInsertAfterTarget(
  targetRect: DOMRect,
  clientX: number,
  clientY: number,
): boolean {
  const centerX = targetRect.left + targetRect.width / 2
  const centerY = targetRect.top + targetRect.height / 2
  const horizontalDelta = clientX - centerX
  const verticalDelta = clientY - centerY

  if (Math.abs(verticalDelta) > Math.abs(horizontalDelta)) {
    return verticalDelta > 0
  }

  return horizontalDelta > 0
}

function FolderShortcutButton({
  folderId,
  item,
  isEditMode,
  isDragging,
  openInNewTab,
  onDragStart,
  onDragEnd,
  onDragOver,
  onDrop,
  dropIndicator,
}: {
  folderId: string
  item: FolderShortcutItem
  isEditMode: boolean
  isDragging: boolean
  openInNewTab: boolean
  onDragStart: (event: DragEvent<HTMLButtonElement>, item: FolderShortcutItem) => void
  onDragEnd: () => void
  onDragOver: (event: DragEvent<HTMLElement>, item: FolderShortcutItem) => void
  onDrop: (event: DragEvent<HTMLElement>, item: FolderShortcutItem) => void
  dropIndicator: 'before' | 'after' | null
}) {
  const setEditMode = useLayoutStore((state) => state.setEditMode)
  const removeShortcutFromFolder = useLayoutStore((state) => state.removeShortcutFromFolder)
  const setEditingWidgetId = useLayoutStore((state) => state.setEditingWidgetId)
  const setEditingFolderShortcut = useLayoutStore((state) => state.setEditingFolderShortcut)
  const toggleAddShortcut = useLayoutStore((state) => state.toggleAddShortcut)
  const recordShortcutLaunch = useLayoutStore((state) => state.recordShortcutLaunch)
  const longPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const didTriggerLongPressRef = useRef(false)
  const { shouldRender: showBadges, isVisible: badgesVisible } = useAnimatedPresence(
    isEditMode && !isDragging,
    160,
  )

  useEffect(
    () => () => {
      if (longPressTimerRef.current) {
        clearTimeout(longPressTimerRef.current)
        longPressTimerRef.current = null
      }
      didTriggerLongPressRef.current = false
    },
    [],
  )

  const clearLongPressTimer = () => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current)
      longPressTimerRef.current = null
    }
  }

  const handlePointerDown = (
    event: MouseEvent<HTMLButtonElement> | React.TouchEvent<HTMLButtonElement>,
  ) => {
    if (isEditMode) {
      return
    }

    if ('button' in event && event.button !== 0) {
      return
    }

    clearLongPressTimer()
    didTriggerLongPressRef.current = false
    longPressTimerRef.current = setTimeout(() => {
      didTriggerLongPressRef.current = true
      setEditMode(true)
      longPressTimerRef.current = null
    }, 800)
  }

  const handleOpen = (event: MouseEvent<HTMLButtonElement>) => {
    if (didTriggerLongPressRef.current) {
      didTriggerLongPressRef.current = false
      event.preventDefault()
      event.stopPropagation()
      return
    }

    if (isEditMode) {
      event.preventDefault()
      return
    }

    if (!openExternalUrl(item.url, openInNewTab)) {
      event.preventDefault()
      return
    }
    recordShortcutLaunch(item.id)
  }

  const handleDelete = (event: MouseEvent<HTMLButtonElement>) => {
    event.preventDefault()
    event.stopPropagation()
    clearLongPressTimer()
    removeShortcutFromFolder(folderId, item.id)
  }

  const handleEdit = (event: MouseEvent<HTMLButtonElement>) => {
    event.preventDefault()
    event.stopPropagation()
    clearLongPressTimer()
    setEditingWidgetId(null)
    setEditingFolderShortcut({ folderId, shortcutId: item.id })
    if (!useLayoutStore.getState().isAddShortcutOpen) {
      toggleAddShortcut()
    }
  }

  return (
    <div
      data-folder-id={folderId}
      data-folder-shortcut-id={item.id}
      className="group/shortcut relative"
    >
      <button
        type="button"
        draggable={isEditMode}
        onDragStart={(event) => onDragStart(event, item)}
        onDragEnd={onDragEnd}
        onDragOver={(event) => onDragOver(event, item)}
        onDrop={(event) => onDrop(event, item)}
        onMouseDown={handlePointerDown}
        onMouseUp={clearLongPressTimer}
        onMouseLeave={clearLongPressTimer}
        onTouchStart={handlePointerDown}
        onTouchEnd={clearLongPressTimer}
        onTouchCancel={clearLongPressTimer}
        onClick={handleOpen}
        className={clsx(
          'group relative flex min-h-[6.2rem] w-full items-start justify-center px-1 py-1 transition-transform duration-200',
          isDragging && 'cursor-grabbing',
          isEditMode
            ? 'cursor-grab active:cursor-grabbing'
            : 'hover:-translate-y-1',
        )}
      >
        {dropIndicator && (
          <div
            className={clsx(
              'pointer-events-none absolute inset-y-2 z-10 w-1 rounded-full bg-[var(--accent)] shadow-[0_0_0_3px_var(--accent-soft)]',
              dropIndicator === 'before' ? 'left-0.5' : 'right-0.5',
            )}
          />
        )}

        <div className={clsx('transition-opacity duration-150', isDragging && 'opacity-0')}>
          <ShortcutGlyph
            title={item.title}
            url={item.url}
            iconUrl={item.iconUrl}
            base64Icon={item.base64Icon}
            iconMode={item.iconMode}
            iconText={item.iconText}
            iconBgColor={item.iconBgColor}
            iconEmoji={item.iconEmoji}
            className="pt-1.5"
            iconWrapperClassName={clsx(
              'rounded-[1rem]',
              !isEditMode && 'group-hover/shortcut:bg-white/[0.06] group-hover/shortcut:shadow-[0_10px_24px_rgba(255,255,255,0.06)]',
            )}
            iconClassName="h-12 w-12"
            iconLetterClassName="text-[1.45rem] font-bold"
            labelContainerClassName="bg-white/55 dark:bg-black/28"
            labelMaxWidthClassName="max-w-[80px]"
          />
        </div>

        {isDragging && (
          <div className="pointer-events-none absolute inset-1 flex items-center justify-center rounded-[1.45rem] border border-dashed border-[var(--accent)] bg-white/12 px-2 py-2.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.18)] backdrop-blur-md dark:bg-white/[0.03]">
            <ShortcutGlyph
              title={item.title}
              url={item.url}
              iconUrl={item.iconUrl}
              base64Icon={item.base64Icon}
              iconMode={item.iconMode}
              iconText={item.iconText}
              iconBgColor={item.iconBgColor}
              iconEmoji={item.iconEmoji}
              className="scale-[0.88] opacity-45"
              iconClassName="h-11 w-11"
              iconLetterClassName="text-[1.35rem] font-bold"
              labelContainerClassName="bg-white/55 dark:bg-black/28"
              labelMaxWidthClassName="max-w-[72px]"
              interactive={false}
            />
          </div>
        )}
      </button>

      {showBadges && (
        <>
          <button
            type="button"
            onClick={handleEdit}
            onMouseDown={(event) => {
              event.preventDefault()
              event.stopPropagation()
            }}
            className={clsx(
              'absolute left-1/2 top-0 z-20 flex h-6 w-6 -translate-x-9 items-center justify-center rounded-full border-2 border-white bg-zinc-100 text-zinc-600 shadow-lg transition-[transform,opacity,background-color,color] duration-150 ease-out hover:scale-[1.08] hover:bg-[var(--accent)] hover:text-white active:scale-[0.92] motion-reduce:transition-none motion-reduce:hover:scale-100 motion-reduce:active:scale-100 dark:border-zinc-900 dark:bg-zinc-700 dark:text-zinc-200 dark:hover:bg-[var(--accent)] dark:hover:text-white',
              badgesVisible ? 'scale-100 opacity-100' : 'pointer-events-none scale-0 opacity-0',
            )}
            title="编辑快捷方式"
            aria-label="编辑快捷方式"
            data-testid="folder-shortcut-edit"
          >
            <Edit2 size={10} strokeWidth={2.5} />
          </button>
          <button
            type="button"
            onClick={handleDelete}
            onMouseDown={(event) => {
              event.preventDefault()
              event.stopPropagation()
            }}
            className={clsx(
              'absolute left-1/2 top-0 z-20 flex h-6 w-6 translate-x-3 items-center justify-center rounded-full border-2 border-white bg-red-500 text-white shadow-lg transition-[transform,opacity,background-color] duration-150 ease-out hover:scale-[1.08] hover:bg-red-600 active:scale-[0.92] motion-reduce:transition-none motion-reduce:hover:scale-100 motion-reduce:active:scale-100 dark:border-zinc-900',
              badgesVisible ? 'scale-100 opacity-100' : 'pointer-events-none scale-0 opacity-0',
            )}
            title="删除快捷方式"
          >
            <X size={11} strokeWidth={3} />
          </button>
        </>
      )}
    </div>
  )
}

export function ShortcutFolderPanel() {
  const {
    openFolderId,
    folderItem,
    setOpenFolderId,
    pendingFolderRenameId,
    setPendingFolderRenameId,
    setPendingShortcutFolderId,
    setPendingAddPosition,
    setPendingShortcutData,
    setEditingWidgetId,
    setEditingFolderShortcut,
    toggleAddShortcut,
    editItem,
    isEditMode,
    isAddShortcutOpen,
    isCommandPaletteOpen,
    isDeletePageDialogOpen,
    isShortcutHelpOpen,
    openInNewTab,
    draggingFolderShortcut,
    setDraggingFolderShortcut,
  } = useLayoutStore(
    useShallow((state) => {
      const currentOpenFolderId = state.openFolderId
      return {
        openFolderId: currentOpenFolderId,
        folderItem: currentOpenFolderId
          ? state
              .getVisibleLayout()
              .find((item) => item.i === currentOpenFolderId && item.type === 'folder') ?? null
          : null,
        setOpenFolderId: state.setOpenFolderId,
        pendingFolderRenameId: state.pendingFolderRenameId,
        setPendingFolderRenameId: state.setPendingFolderRenameId,
        setPendingShortcutFolderId: state.setPendingShortcutFolderId,
        setPendingAddPosition: state.setPendingAddPosition,
        setPendingShortcutData: state.setPendingShortcutData,
        setEditingWidgetId: state.setEditingWidgetId,
        setEditingFolderShortcut: state.setEditingFolderShortcut,
        toggleAddShortcut: state.toggleAddShortcut,
        editItem: state.editItem,
        isEditMode: state.isEditMode,
        isAddShortcutOpen: state.isAddShortcutOpen,
        isCommandPaletteOpen: state.isCommandPaletteOpen,
        isDeletePageDialogOpen: state.isDeletePageDialogOpen,
        isShortcutHelpOpen: state.isShortcutHelpOpen,
        openInNewTab: state.general.openInNewTab,
        draggingFolderShortcut: state.draggingFolderShortcut,
        setDraggingFolderShortcut: state.setDraggingFolderShortcut,
      }
    }),
  )
  const panelRef = useRef<HTMLDivElement>(null)
  const titleInputRef = useRef<HTMLInputElement>(null)
  const skipNextTitleCommitRef = useRef(false)
  const dragPreviewRef = useRef<HTMLDivElement | null>(null)
  const [reorderTarget, setReorderTarget] = useState<FolderReorderTarget | null>(null)
  const [renamingFolderId, setRenamingFolderId] = useState<string | null>(null)
  const isFolderOpen = Boolean(folderItem)
  const { shouldRender, isVisible, reducedMotion } = useAnimatedPresence(isFolderOpen, 240)
  const [renderedFolderItem, setRenderedFolderItem] = useState(folderItem)
  const [prevOpenFolderId, setPrevOpenFolderId] = useState<string | null>(null)
  const [renderedOriginMotion, setRenderedOriginMotion] = useState(() => getOriginMotion(null))

  if (folderItem && folderItem !== renderedFolderItem) {
    setRenderedFolderItem(folderItem)
  }

  if (folderItem && folderItem.i !== prevOpenFolderId) {
    setPrevOpenFolderId(folderItem.i)
    const originElement =
      typeof document !== 'undefined'
        ? document.querySelector<HTMLElement>(`[data-folder-origin-id="${folderItem.i}"]`)
        : null
    setRenderedOriginMotion(getOriginMotion(originElement))
  } else if (!folderItem && prevOpenFolderId !== null) {
    setPrevOpenFolderId(null)
  }

  const displayFolderItem = folderItem ?? (shouldRender ? renderedFolderItem : null)
  const folderItems =
    displayFolderItem && Array.isArray(displayFolderItem.data?.items)
      ? displayFolderItem.data.items
      : []
  const activeFolderDrag =
    folderItem && draggingFolderShortcut?.folderId === folderItem.i ? draggingFolderShortcut : null
  const draggedShortcutId = activeFolderDrag?.shortcutId ?? null
  const activeReorderTarget = activeFolderDrag ? reorderTarget : null
  const folderTitle = displayFolderItem?.data?.title?.trim() || '文件夹'
  const isRenamingTitle = Boolean(
    folderItem && (renamingFolderId === folderItem.i || pendingFolderRenameId === folderItem.i),
  )
  const showTitleInput = Boolean(folderItem && (isEditMode || isRenamingTitle))

  useEffect(() => {
    if (!openFolderId) return
    if (!folderItem) {
      setOpenFolderId(null)
    }
  }, [folderItem, openFolderId, setOpenFolderId])

  useDismissibleLayer({
    open: Boolean(openFolderId),
    layer: 'shortcut-folder-panel',
    onDismiss: () => {
      setOpenFolderId(null)
    },
    dismissOnOutsideClick: false,
  })

  useDialogFocusTrap(panelRef, Boolean(folderItem), {
    paused:
      isAddShortcutOpen || isCommandPaletteOpen || isDeletePageDialogOpen || isShortcutHelpOpen,
  })

  useEffect(
    () => () => {
      dragPreviewRef.current?.remove()
      dragPreviewRef.current = null
    },
    [],
  )

  useEffect(() => {
    if (!draggingFolderShortcut) {
      dragPreviewRef.current?.remove()
      dragPreviewRef.current = null
    }
  }, [draggingFolderShortcut])

  useEffect(() => {
    if (!isRenamingTitle) return
    const input = titleInputRef.current
    if (!input) return
    input.focus()
    input.select()
  }, [isRenamingTitle, folderItem?.i])

  const finishRenaming = () => {
    setRenamingFolderId(null)
    if (pendingFolderRenameId) {
      setPendingFolderRenameId(null)
    }
  }

  const commitTitle = (nextTitle: string) => {
    if (!folderItem) return
    const normalizedTitle = nextTitle.trim() || '文件夹'
    editItem(folderItem.i, { title: normalizedTitle })
  }

  const handleTitleBlur = (event: React.FocusEvent<HTMLInputElement>) => {
    if (skipNextTitleCommitRef.current) {
      skipNextTitleCommitRef.current = false
      finishRenaming()
      return
    }

    commitTitle(event.currentTarget.value)
    finishRenaming()
  }

  const handleTitleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (
      event.nativeEvent.isComposing ||
      event.keyCode === 229 ||
      event.nativeEvent.keyCode === 229
    ) {
      return
    }

    if (event.key === 'Enter') {
      event.preventDefault()
      commitTitle(event.currentTarget.value)
      finishRenaming()
      event.currentTarget.blur()
    }

    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      markEscapeEventHandled(event.nativeEvent)
      skipNextTitleCommitRef.current = true
      event.currentTarget.value = folderItem?.data?.title ?? ''
      finishRenaming()
      event.currentTarget.blur()
    }
  }

  const handleAddShortcutToFolder = () => {
    if (!folderItem) return
    setEditingWidgetId(null)
    setEditingFolderShortcut(null)
    setPendingAddPosition(null)
    setPendingShortcutData(null)
    setPendingShortcutFolderId(folderItem.i)
    if (!useLayoutStore.getState().isAddShortcutOpen) {
      toggleAddShortcut()
    }
  }

  const handleDragStart = (event: DragEvent<HTMLButtonElement>, item: FolderShortcutItem) => {
    if (!isEditMode || !folderItem) return

    const sourceIndex = folderItems.findIndex((folderShortcut) => folderShortcut.id === item.id)

    if (sourceIndex === -1) {
      return
    }

    setReorderTarget(null)
    event.dataTransfer.effectAllowed = 'move'
    event.dataTransfer.setData('text/plain', item.id)
    dragPreviewRef.current?.remove()

    const title = item.title?.trim() || item.url?.trim() || '网站'
    const dragPreview = document.createElement('div')
    const isDarkTheme = Boolean(document.querySelector('.dark'))
    dragPreview.className = `${isDarkTheme ? 'dark ' : ''}pointer-events-none fixed left-[-9999px] top-[-9999px] z-[9999]`

    const content = document.createElement('div')
    content.className = 'flex flex-col items-center gap-2'
    const renderedIcon = event.currentTarget.querySelector<HTMLElement>('[data-shortcut-icon-root]')

    const safeBase64Icon = sanitizeRasterIconDataUrl(item.base64Icon)

    if (renderedIcon) {
      const clonedIcon = renderedIcon.cloneNode(true) as HTMLElement
      clonedIcon.classList.remove('h-full', 'w-full')
      clonedIcon.classList.add('h-12', 'w-12', 'drop-shadow-md')

      if (clonedIcon instanceof HTMLImageElement) {
        clonedIcon.loading = 'eager'
      }

      content.appendChild(clonedIcon)
    } else if (item.iconMode !== 'letter' && safeBase64Icon) {
      const image = document.createElement('img')
      image.src = safeBase64Icon
      image.alt = title
      image.className = 'h-12 w-12 rounded-[0.9rem] object-contain drop-shadow-md'
      content.appendChild(image)
    } else {
      const letterIcon = document.createElement('div')
      letterIcon.className = `flex h-12 w-12 items-center justify-center rounded-[0.9rem] bg-gradient-to-br ${getGradientFromTitle(title)} text-[1.45rem] font-bold text-white shadow-md`
      letterIcon.textContent = getShortcutLetter(title)
      content.appendChild(letterIcon)
    }

    const label = document.createElement('div')
    label.className =
      'max-w-[100px] rounded-full border border-white/25 bg-white/78 px-3 py-1 text-center text-[11px] font-medium leading-tight text-zinc-800 shadow-sm backdrop-blur-md dark:border-white/10 dark:bg-black/45 dark:text-white'
    label.textContent = title
    content.appendChild(label)

    dragPreview.appendChild(content)

    document.body.appendChild(dragPreview)
    dragPreviewRef.current = dragPreview
    event.dataTransfer.setDragImage(dragPreview, 24, 24)
    setDraggingFolderShortcut({ folderId: folderItem.i, shortcutId: item.id })
  }

  const handleDragEnd = () => {
    setReorderTarget(null)
    dragPreviewRef.current?.remove()
    dragPreviewRef.current = null
    setDraggingFolderShortcut(null)
  }

  const handleFolderShortcutDragOver = (event: DragEvent<HTMLElement>, targetItem: FolderShortcutItem) => {
    if (!isEditMode || !folderItem || draggingFolderShortcut?.folderId !== folderItem.i) {
      return
    }

    event.preventDefault()
    event.stopPropagation()
    event.dataTransfer.dropEffect = 'move'

    const targetRect = event.currentTarget.getBoundingClientRect()
    const nextDropIndex = getFolderDropIndex(
      folderItems,
      draggingFolderShortcut.shortcutId,
      targetItem.id,
      shouldInsertAfterTarget(targetRect, event.clientX, event.clientY),
    )

    if (nextDropIndex === null) {
      return
    }

    const nextTarget: FolderReorderTarget = {
      targetId: targetItem.id,
      insertAfter: shouldInsertAfterTarget(targetRect, event.clientX, event.clientY),
    }

    if (
      activeReorderTarget?.targetId === nextTarget.targetId &&
      activeReorderTarget.insertAfter === nextTarget.insertAfter
    ) {
      return
    }

    setReorderTarget(nextTarget)
  }

  const commitReorderPreview = (target: FolderReorderTarget | null = activeReorderTarget) => {
    if (!folderItem || !draggingFolderShortcut || !target) {
      return
    }

    const nextDropIndex = getFolderDropIndex(
      folderItems,
      draggingFolderShortcut.shortcutId,
      target.targetId,
      target.insertAfter,
    )

    if (nextDropIndex === null) {
      return
    }

    const nextItems = reorderFolderItems(
      folderItems,
      draggingFolderShortcut.shortcutId,
      nextDropIndex,
    )

    if (haveSameFolderItemOrder(folderItems, nextItems)) {
      return
    }

    editItem(folderItem.i, { items: nextItems })
  }

  const handleFolderShortcutPanelDragOver = (event: DragEvent<HTMLElement>) => {
    if (!isEditMode || !folderItem || draggingFolderShortcut?.folderId !== folderItem.i) {
      return
    }

    event.preventDefault()
    event.stopPropagation()
    event.dataTransfer.dropEffect = 'move'
  }

  const handleFolderShortcutDrop = (
    event: DragEvent<HTMLElement>,
    targetItem: FolderShortcutItem,
  ) => {
    if (!folderItem || draggingFolderShortcut?.folderId !== folderItem.i) {
      return
    }

    event.preventDefault()
    event.stopPropagation()
    const targetRect = event.currentTarget.getBoundingClientRect()
    commitReorderPreview({
      targetId: targetItem.id,
      insertAfter: shouldInsertAfterTarget(targetRect, event.clientX, event.clientY),
    })
    handleDragEnd()
  }

  const handleFolderShortcutPanelDrop = (event: DragEvent<HTMLElement>) => {
    if (!folderItem || draggingFolderShortcut?.folderId !== folderItem.i) {
      return
    }

    event.preventDefault()
    event.stopPropagation()
    handleDragEnd()
  }

  if (!shouldRender || !displayFolderItem) {
    return null
  }

  const isExiting = !isFolderOpen && shouldRender
  const panelStyle = {
    '--folder-origin-x': `${renderedOriginMotion.x}px`,
    '--folder-origin-y': `${renderedOriginMotion.y}px`,
    '--folder-origin-scale': String(renderedOriginMotion.scale),
    '--folder-exit-x': `${renderedOriginMotion.x * 0.55}px`,
    '--folder-exit-y': `${renderedOriginMotion.y * 0.55}px`,
    '--folder-exit-scale': String(Math.max(renderedOriginMotion.scale, 0.42)),
  } as CSSProperties

  return (
    <div
      style={{ zIndex: Z_INDEX.folderPanel }}
      className="pointer-events-none fixed inset-0"
    >
      <div
        style={{
          opacity: isVisible ? (draggingFolderShortcut ? 0.72 : 1) : 0,
        }}
        className={clsx(
          'absolute inset-0 bg-black/22 backdrop-blur-[18px] transition-opacity duration-[220ms] ease-out motion-reduce:transition-none',
          draggingFolderShortcut || !isFolderOpen ? 'pointer-events-none' : 'pointer-events-auto',
        )}
        onMouseDown={() => setOpenFolderId(null)}
      />

      <div className="pointer-events-none absolute inset-0 flex items-center justify-center px-6 py-14 sm:px-10">
        <div
          ref={panelRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby="shortcut-folder-panel-title"
          tabIndex={-1}
          data-folder-panel
          data-overlay-surface
          style={panelStyle}
          className={clsx(
            'relative w-full max-w-[46rem] focus:outline-none',
            !reducedMotion && (isExiting ? 'folder-panel-exit' : 'folder-panel-enter'),
            isFolderOpen ? 'pointer-events-auto' : 'pointer-events-none',
          )}
        >
              <div className="absolute inset-x-14 -top-10 h-16 rounded-full bg-white/24 blur-3xl dark:bg-white/8" />

              <div className="relative overflow-hidden rounded-[2.75rem] border border-white/28 bg-[linear-gradient(180deg,rgba(255,255,255,0.26),rgba(255,255,255,0.1))] shadow-[0_34px_80px_rgba(15,23,42,0.24),inset_0_1px_0_rgba(255,255,255,0.2)] backdrop-blur-[32px] dark:border-white/10 dark:bg-[linear-gradient(180deg,rgba(255,255,255,0.1),rgba(0,0,0,0.2))]">
                <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,rgba(255,255,255,0.22),transparent_40%)]" />
                <div className="absolute inset-x-10 top-0 h-24 rounded-full bg-white/16 blur-3xl dark:bg-white/[0.05]" />

                <div className="relative px-6 pb-7 pt-6 sm:px-8">
                  <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3">
                    <div className="order-3 flex items-center justify-end">
                      <button
                        type="button"
                        onClick={() => setOpenFolderId(null)}
                        className="rounded-full border border-white/20 bg-white/38 p-2 text-zinc-500 shadow-sm backdrop-blur-md transition-colors hover:bg-white/65 hover:text-zinc-700 dark:border-white/10 dark:bg-black/30 dark:text-zinc-300 dark:hover:bg-white/10 dark:hover:text-zinc-200"
                        title="关闭文件夹"
                        aria-label="关闭文件夹"
                      >
                        <X size={18} />
                      </button>
                    </div>

                    <div className="order-1 flex items-center justify-start">
                      {folderItems.length > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            openFolderShortcuts(folderItems, {
                              onLaunch: (shortcutId) =>
                                useLayoutStore.getState().recordShortcutLaunch(shortcutId),
                            })
                          }
                          data-testid="folder-open-all"
                          title="在新标签页打开全部链接"
                          className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/38 px-3 py-1.5 text-xs font-medium text-zinc-700 shadow-sm backdrop-blur-md transition-colors hover:bg-white/65 hover:text-zinc-900 dark:border-white/10 dark:bg-black/30 dark:text-zinc-200 dark:hover:bg-white/12 dark:hover:text-white"
                        >
                          <ExternalLink size={13} aria-hidden="true" />
                          <span>全部打开</span>
                        </button>
                      )}
                    </div>

                    <div className="order-2 flex min-w-0 justify-center text-center">
                      {showTitleInput ? (
                        <>
                          <span id="shortcut-folder-panel-title" className="sr-only">
                            {folderTitle}
                          </span>
                          <input
                            ref={titleInputRef}
                            key={`${displayFolderItem.i}-${displayFolderItem.data?.title ?? ''}`}
                            defaultValue={displayFolderItem.data?.title ?? ''}
                            onBlur={handleTitleBlur}
                            onKeyDown={handleTitleKeyDown}
                            className="w-full max-w-[18rem] rounded-full border border-white/20 bg-white/56 px-5 py-2 text-center text-xl font-semibold text-zinc-800 outline-none transition-all focus:border-[var(--accent)] focus:bg-white/80 dark:bg-zinc-900/55 dark:text-white dark:focus:bg-zinc-900"
                            placeholder="文件夹"
                            aria-label="文件夹名称"
                            data-testid="folder-title-input"
                          />
                        </>
                      ) : (
                        <h3 className="max-w-[20rem] truncate text-xl font-semibold tracking-tight text-zinc-800 dark:text-white">
                          <button
                            type="button"
                            onClick={() => setRenamingFolderId(displayFolderItem.i)}
                            title="点击重命名"
                            data-testid="folder-title-button"
                            className="group/title inline-flex max-w-full cursor-pointer items-center gap-1.5 rounded-full px-3 py-1 transition-colors hover:bg-white/35 focus:bg-white/45 focus:outline-none dark:hover:bg-white/10 dark:focus:bg-white/15"
                          >
                            <span id="shortcut-folder-panel-title" className="truncate">
                              {folderTitle}
                            </span>
                            <Edit2
                              size={14}
                              className="shrink-0 opacity-0 transition-opacity group-hover/title:opacity-65 group-focus/title:opacity-65"
                            />
                          </button>
                        </h3>
                      )}
                    </div>
                  </div>

                  <div className="mt-6 h-px bg-white/12 dark:bg-white/8" />

                  <div className="relative mt-5">
                    <div className="max-h-[min(60vh,28rem)] overflow-y-auto px-1 pb-1 pr-2">
                      <div
                        className="grid grid-cols-2 gap-x-2 gap-y-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5"
                        onDragOver={handleFolderShortcutPanelDragOver}
                        onDrop={handleFolderShortcutPanelDrop}
                      >
                        {folderItems.map((item) => {
                          const dropIndicator =
                            activeReorderTarget?.targetId === item.id
                              ? activeReorderTarget.insertAfter
                                ? 'after'
                                : 'before'
                              : null

                          return (
                            <FolderShortcutButton
                              key={item.id}
                              folderId={displayFolderItem.i}
                              item={item}
                              isEditMode={isEditMode}
                              isDragging={draggedShortcutId === item.id}
                              openInNewTab={openInNewTab}
                              onDragStart={handleDragStart}
                              onDragEnd={handleDragEnd}
                              onDragOver={handleFolderShortcutDragOver}
                              onDrop={handleFolderShortcutDrop}
                              dropIndicator={dropIndicator}
                            />
                          )
                        })}

                        <button
                          type="button"
                          onClick={handleAddShortcutToFolder}
                          data-testid="folder-add-shortcut"
                          className={clsx(
                            'group flex min-h-[6.2rem] w-full flex-col items-center justify-start gap-2 px-1 py-1 pt-2.5 transition-transform duration-200 hover:-translate-y-1',
                            draggingFolderShortcut && 'opacity-40',
                          )}
                        >
                          <div className="flex h-12 w-12 items-center justify-center rounded-[1rem] border border-dashed border-zinc-400/60 bg-white/35 text-zinc-600 shadow-sm backdrop-blur-md transition-colors group-hover:border-[var(--accent)] group-hover:bg-white/60 group-hover:text-[var(--accent)] dark:border-white/25 dark:bg-white/[0.06] dark:text-zinc-300 dark:group-hover:border-[var(--accent)] dark:group-hover:bg-white/12 dark:group-hover:text-[var(--accent)]">
                            <Plus size={20} strokeWidth={2.2} />
                          </div>
                          <span className="max-w-[84px] truncate rounded-full bg-white/55 px-2 py-0.5 text-[11px] font-medium text-zinc-700 shadow-sm backdrop-blur-md dark:bg-black/28 dark:text-zinc-200">
                            添加快捷方式
                          </span>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
  )
}
