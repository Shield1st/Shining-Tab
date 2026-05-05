import { useMemo, useState, useEffect } from 'react'
import { createPortal } from 'react-dom'
import { Responsive, WidthProvider, type Layout } from 'react-grid-layout'
import 'react-grid-layout/css/styles.css'
import 'react-resizable/css/styles.css'
import clsx from 'clsx'
import {
  useLayoutStore,
  type FolderShortcutItem,
  type LayoutItem,
} from '../store/layoutStore'
import { WidgetContainer } from '../components/WidgetContainer'
import { SearchWidget } from '../widgets/SearchWidget'
import { ClockWidget } from '../widgets/ClockWidget'
import { ShortcutWidget } from '../widgets/ShortcutWidget'
import { FolderWidget } from '../widgets/FolderWidget'
import { WeatherWidget } from '../widgets/WeatherWidget'
import { FolderPreviewGrid } from '../components/FolderPreviewGrid'

const ResponsiveGridLayout = WidthProvider(Responsive)

const DEFAULT_SIZES: Record<string, { w: number; h: number }> = {
  clock: { w: 2, h: 2 },
  weather: { w: 2, h: 2 },
  search: { w: 6, h: 1 },
  shortcut: { w: 1, h: 1 },
  folder: { w: 1, h: 1 },
}

const MERGE_ZONE_PADDING = 18
const MERGE_ZONE_STICKY_PADDING = 30
const MERGE_ZONE_MAX_DISTANCE = 1.05

interface MergePreviewAnchorRect {
  left: number
  top: number
  width: number
  height: number
  centerX: number
  centerY: number
}

interface MergePreviewState {
  sourceId: string
  targetId: string | null
  targetRect: MergePreviewAnchorRect | null
}

function getMergeTargetScore(
  target: HTMLElement,
  clientX: number,
  clientY: number,
  padding: number,
): number | null {
  const rect = target.getBoundingClientRect()
  const centerX = rect.left + rect.width / 2
  const centerY = rect.top + rect.height / 2
  const radiusX = rect.width / 2 + padding
  const radiusY = rect.height / 2 + padding

  if (radiusX <= 0 || radiusY <= 0) {
    return null
  }

  const normalizedDistance = Math.hypot(
    (clientX - centerX) / radiusX,
    (clientY - centerY) / radiusY,
  )

  if (normalizedDistance > MERGE_ZONE_MAX_DISTANCE) {
    return null
  }

  return normalizedDistance
}

function findMergeTargetId(
  clientX: number,
  clientY: number,
  draggedId: string,
  currentTargetId?: string | null,
): string | null {
  const mergeTargets = Array.from(
    document.querySelectorAll<HTMLElement>('[data-shortcut-drop-target]'),
  )

  if (currentTargetId) {
    const currentTarget = mergeTargets.find(
      (target) => target.dataset.shortcutDropTarget === currentTargetId,
    )
    if (currentTarget) {
      const stickyScore = getMergeTargetScore(
        currentTarget,
        clientX,
        clientY,
        MERGE_ZONE_STICKY_PADDING,
      )
      if (stickyScore !== null) {
        return currentTargetId
      }
    }
  }

  let bestTargetId: string | null = null
  let bestScore = Number.POSITIVE_INFINITY

  for (const target of mergeTargets) {
    const targetId = target.dataset.shortcutDropTarget
    if (!targetId || targetId === draggedId) continue

    const score = getMergeTargetScore(target, clientX, clientY, MERGE_ZONE_PADDING)
    if (score !== null && score < bestScore) {
      bestScore = score
      bestTargetId = targetId
    }
  }

  return bestTargetId
}

function getMergeTargetOverlayRect(targetId: string): MergePreviewAnchorRect | null {
  const targetElement = document.querySelector<HTMLElement>(
    `[data-shortcut-drop-target="${targetId}"]`,
  )

  if (!targetElement) {
    return null
  }

  const anchorElement =
    targetElement.querySelector<HTMLElement>('[data-shortcut-merge-anchor]') ?? targetElement
  const rect = anchorElement.getBoundingClientRect()

  return {
    left: rect.left,
    top: rect.top,
    width: rect.width,
    height: rect.height,
    centerX: rect.left + rect.width / 2,
    centerY: rect.top + rect.height / 2,
  }
}

function areMergePreviewRectsEqual(
  previousRect: MergePreviewAnchorRect | null,
  nextRect: MergePreviewAnchorRect | null,
): boolean {
  if (!previousRect || !nextRect) {
    return previousRect === nextRect
  }

  return (
    previousRect.left === nextRect.left &&
    previousRect.top === nextRect.top &&
    previousRect.width === nextRect.width &&
    previousRect.height === nextRect.height
  )
}

function toFolderShortcutItem(item: LayoutItem): FolderShortcutItem | null {
  if (item.type !== 'shortcut') {
    return null
  }

  return {
    id: item.i,
    title: item.data?.title,
    url: item.data?.url,
    iconUrl: item.data?.iconUrl,
    base64Icon: item.data?.base64Icon,
    iconMode: item.data?.iconMode,
  }
}

function resolveMergePreviewTargetId(
  visibleLayout: LayoutItem[],
  draggedId: string,
  clientX: number,
  clientY: number,
  currentTargetId?: string | null,
): string | null {
  const draggedItem = visibleLayout.find((item) => item.i === draggedId)
  if (!draggedItem || draggedItem.type !== 'shortcut') {
    return null
  }

  const targetId = findMergeTargetId(clientX, clientY, draggedId, currentTargetId)
  if (!targetId) {
    return null
  }

  const targetItem = visibleLayout.find((item) => item.i === targetId)
  if (!targetItem || !['shortcut', 'folder'].includes(targetItem.type)) {
    return null
  }

  if (Boolean(draggedItem.pinned) !== Boolean(targetItem.pinned)) {
    return null
  }

  return targetId
}

function buildMergePreviewPayload(
  visibleLayout: LayoutItem[],
  sourceId: string,
  targetId: string,
): {
  items: FolderShortcutItem[]
  count: number
} | null {
  const sourceItem = visibleLayout.find((item) => item.i === sourceId)
  const targetItem = visibleLayout.find((item) => item.i === targetId)

  if (!sourceItem || !targetItem || sourceItem.type !== 'shortcut') {
    return null
  }

  const sourceShortcut = toFolderShortcutItem(sourceItem)
  if (!sourceShortcut) {
    return null
  }

  if (targetItem.type === 'shortcut') {
    const targetShortcut = toFolderShortcutItem(targetItem)
    if (!targetShortcut) {
      return null
    }

    return {
      items: [targetShortcut, sourceShortcut],
      count: 2,
    }
  }

  const targetFolderItems = Array.isArray(targetItem.data?.items) ? targetItem.data.items : []

  return {
    items: [sourceShortcut, ...targetFolderItems].slice(0, 4),
    count: targetFolderItems.length + 1,
  }
}

export function GridWrapper() {
  const { pages, currentPage, updateLayout, isEditMode, mergeItemsIntoFolder, getVisibleLayout } =
    useLayoutStore()
  const [visible, setVisible] = useState(false)
  const [animationsEnabled, setAnimationsEnabled] = useState(false)
  const [mergePreview, setMergePreview] = useState<MergePreviewState | null>(null)
  const pageChangeKey = currentPage

  useEffect(() => {
    const timer1 = setTimeout(() => setVisible(true), 70)
    const timer2 = setTimeout(() => setAnimationsEnabled(true), 300)
    return () => {
      clearTimeout(timer1)
      clearTimeout(timer2)
    }
  }, [])

  useEffect(() => {
    if (pages.length <= 1) return

    let scrollTimeout: ReturnType<typeof setTimeout> | null = null
    let isScrolling = false

    const handleWheel = (event: WheelEvent) => {
      if (isEditMode) return
      if (isScrolling) return

      const delta = event.deltaY
      const threshold = 50
      if (Math.abs(delta) < threshold) return

      isScrolling = true

      if (delta > 0 && currentPage < pages.length - 1) {
        useLayoutStore.getState().setCurrentPage(currentPage + 1)
      } else if (delta < 0 && currentPage > 0) {
        useLayoutStore.getState().setCurrentPage(currentPage - 1)
      }

      scrollTimeout = setTimeout(() => {
        isScrolling = false
      }, 500)
    }

    window.addEventListener('wheel', handleWheel, { passive: true })

    return () => {
      window.removeEventListener('wheel', handleWheel)
      if (scrollTimeout) clearTimeout(scrollTimeout)
    }
  }, [pages.length, currentPage, isEditMode])

  const visibleLayout = getVisibleLayout()
  const activeMergePreview = isEditMode ? mergePreview : null
  const mergePreviewPayload =
    activeMergePreview?.targetId && activeMergePreview.targetRect
      ? buildMergePreviewPayload(
          visibleLayout,
          activeMergePreview.sourceId,
          activeMergePreview.targetId,
        )
      : null

  const rglLayout = useMemo(
    () =>
      visibleLayout.map((item) => {
        const defaults = DEFAULT_SIZES[item.type] || { w: 2, h: 2 }
        return {
          ...item,
          w: item.w || defaults.w,
          h: item.h || defaults.h,
          isResizable: false,
        }
      }),
    [visibleLayout],
  )

  const layouts = useMemo(
    () => ({
      lg: rglLayout,
      md: rglLayout,
      sm: rglLayout,
    }),
    [rglLayout],
  )

  const handleLayoutChange = (currentLayout: Layout[]) => {
    if (!isEditMode) return

    const newLayout = currentLayout.map((item) => {
      const original = visibleLayout.find((layoutItem) => layoutItem.i === item.i)

      return {
        ...item,
        type: original?.type || 'unknown',
        data: original?.data,
        pinned: original?.pinned,
        w: item.w,
        h: item.h,
      }
    })

    updateLayout(newLayout)
  }

  const handleDragStop = (
    _layout: Layout[],
    _oldItem: Layout,
    newItem: Layout,
    _placeholder: Layout,
    event: MouseEvent,
  ) => {
    void _placeholder
    if (!isEditMode) return

    const draggedItem = visibleLayout.find((item) => item.i === newItem.i)
    if (!draggedItem || draggedItem.type !== 'shortcut') {
      setMergePreview(null)
      return
    }

    const targetId =
      activeMergePreview?.sourceId === draggedItem.i
        ? activeMergePreview.targetId
        : resolveMergePreviewTargetId(
            visibleLayout,
            draggedItem.i,
            event.clientX,
            event.clientY,
            null,
          )

    if (targetId) {
      mergeItemsIntoFolder(draggedItem.i, targetId)
    }

    setMergePreview(null)
  }

  const handleDragStart = (
    _layout: Layout[],
    _oldItem: Layout,
    newItem: Layout,
    _placeholder: Layout,
    _event: MouseEvent,
  ) => {
    void _placeholder
    void _event
    const draggedItem = visibleLayout.find((item) => item.i === newItem.i)
    if (!draggedItem || draggedItem.type !== 'shortcut') {
      setMergePreview(null)
      return
    }

    setMergePreview({ sourceId: draggedItem.i, targetId: null, targetRect: null })
  }

  const handleDrag = (
    _layout: Layout[],
    _oldItem: Layout,
    newItem: Layout,
    _placeholder: Layout,
    event: MouseEvent,
  ) => {
    void _placeholder
    if (!isEditMode) return

    const draggedItem = visibleLayout.find((item) => item.i === newItem.i)
    if (!draggedItem || draggedItem.type !== 'shortcut') {
      setMergePreview(null)
      return
    }

    const targetId = resolveMergePreviewTargetId(
      visibleLayout,
      draggedItem.i,
      event.clientX,
      event.clientY,
      mergePreview?.sourceId === draggedItem.i ? mergePreview.targetId : null,
    )
    const targetRect = targetId ? getMergeTargetOverlayRect(targetId) : null

    setMergePreview((currentPreview) => {
      if (
        currentPreview?.sourceId === draggedItem.i &&
        currentPreview.targetId === targetId &&
        areMergePreviewRectsEqual(currentPreview.targetRect, targetRect)
      ) {
        return currentPreview
      }

      return { sourceId: draggedItem.i, targetId, targetRect }
    })
  }

  const renderWidgetContent = (item: LayoutItem) => {
    switch (item.type) {
      case 'search':
        return <SearchWidget />
      case 'clock':
        return <ClockWidget id={item.i} />
      case 'shortcut':
        return <ShortcutWidget data={item.data} />
      case 'folder':
        return <FolderWidget id={item.i} data={item.data} />
      case 'weather':
        return <WeatherWidget id={item.i} />
      default:
        return (
          <div className="flex h-full items-center justify-center text-zinc-500">
            {item.type} widget
          </div>
        )
    }
  }

  return (
    <div
      className={clsx(
        'w-full min-h-screen pb-40',
        visible ? 'opacity-100' : 'opacity-0',
        animationsEnabled && 'app-loaded',
      )}
    >
      <ResponsiveGridLayout
        className={clsx('layout', !animationsEnabled && 'disable-transitions')}
        layouts={layouts}
        breakpoints={{ lg: 900, md: 800, sm: 768, xs: 480, xxs: 0 }}
        cols={{ lg: 12, md: 10, sm: 6, xs: 4, xxs: 2 }}
        rowHeight={70}
        maxRows={8}
        isDraggable={isEditMode}
        isResizable={false}
        onLayoutChange={handleLayoutChange}
        onDragStart={handleDragStart}
        onDrag={handleDrag}
        onDragStop={handleDragStop}
        margin={[20, 20]}
        draggableCancel=".no-drag"
        compactType={null}
        preventCollision={true}
        useCSSTransforms={true}
      >
        {visibleLayout.map((item) => {
          const isAnalogClock = item.type === 'clock' && item.data?.variant === 'analog'
          const isTransparent =
            item.type === 'shortcut' || item.type === 'folder' || item.type === 'search' || isAnalogClock
          const isShortcutLike = item.type === 'shortcut' || item.type === 'folder'

          return (
            <div
              key={item.i}
              data-shortcut-drop-target={isShortcutLike ? item.i : undefined}
              className={clsx(
                'relative',
                isShortcutLike && 'z-10',
                !item.pinned && 'fade-in-widget',
              )}
            >
              <WidgetContainer
                id={item.i}
                pinned={item.pinned}
                className={clsx(
                  (item.type === 'clock' || item.type === 'weather') && '!backdrop-blur-none',
                  isTransparent &&
                    '!bg-transparent !border-none !shadow-none !ring-0 !backdrop-blur-none hover:scale-100 hover:bg-transparent dark:hover:bg-transparent',
                  isShortcutLike && '!overflow-visible',
                )}
                contentClassName={
                  isShortcutLike || isTransparent
                    ? 'overflow-visible'
                    : 'overflow-hidden rounded-[2rem]'
                }
              >
                {renderWidgetContent(item)}
              </WidgetContainer>
            </div>
          )
        })}
      </ResponsiveGridLayout>

      {mergePreviewPayload &&
        activeMergePreview?.targetRect &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="pointer-events-none fixed z-[120]"
            style={{
              left: activeMergePreview.targetRect.centerX,
              top: activeMergePreview.targetRect.centerY,
            }}
          >
            <div className="relative -translate-x-1/2 -translate-y-1/2">
              <div className="absolute inset-[-0.55rem] rounded-[2rem] border border-indigo-400/70 bg-indigo-500/10 shadow-[0_0_0_1px_rgba(99,102,241,0.16),0_20px_46px_rgba(99,102,241,0.22)] backdrop-blur-[1px]" />
              <FolderPreviewGrid
                items={mergePreviewPayload.items}
                count={mergePreviewPayload.count}
                highlighted
                className="relative h-[5.35rem] w-[5.35rem] animate-[folder-merge-breathe_1.15s_ease-in-out_infinite_alternate]"
                shellClassName="h-full w-full"
              />
            </div>
          </div>,
          document.body,
        )}

      <style>{`
        .fade-in-widget {
          animation: fade-in-only-${pageChangeKey} 0.4s ease-out both;
        }
        @keyframes fade-in-only-${pageChangeKey} {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        @keyframes folder-merge-breathe {
          from { transform: scale(0.98); }
          to { transform: scale(1.04); }
        }
      `}</style>
    </div>
  )
}
