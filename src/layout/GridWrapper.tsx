import { useCallback, useMemo, useRef, useState, useEffect, type CSSProperties } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { createPortal } from 'react-dom'
import GridLayout, { type Layout } from 'react-grid-layout'
import 'react-grid-layout/css/styles.css'
import 'react-resizable/css/styles.css'
import clsx from 'clsx'
import {
  useLayoutStore,
  type FolderShortcutItem,
  type LayoutItem,
} from '../store/layoutStore'
import { DEFAULT_ITEM_SIZES } from '../store/migrations'
import { useGridMetrics } from './gridMetrics'
import { GRID_COLS, GRID_ROWS } from './placement'
import { WidgetContainer } from '../components/WidgetContainer'
import { SearchWidget } from '../widgets/search/SearchWidget'
import { ClockWidget } from '../widgets/clock/ClockWidget'
import { WorldClockWidget } from '../widgets/world-clock/WorldClockWidget'
import { ShortcutWidget } from '../widgets/ShortcutWidget'
import { FolderWidget } from '../widgets/FolderWidget'
import { WeatherWidget } from '../widgets/weather/WeatherWidget'
import { CalendarWidget } from '../widgets/calendar/CalendarWidget'
import { TimeProgressWidget } from '../widgets/time-progress/TimeProgressWidget'
import { TodoWidget } from '../widgets/todo/TodoWidget'
import { NoteWidget } from '../widgets/notes/NoteWidget'
import { PomodoroWidget } from '../widgets/pomodoro/PomodoroWidget'
import { FolderPreviewGrid } from '../components/FolderPreviewGrid'
import { hasBlockingOverlay, isEventInsideScrollableAncestor } from '../utils/overlayGuard'
import {
  captureMergeTargetCache,
  resolveMergePreviewTargetIdFromCache,
  type MergePreviewAnchorRect,
  type MergeTargetCache,
} from './dragMergeCache'

const GRID_CONTAINER_PADDING: [number, number] = [0, 0]

interface MergePreviewState {
  sourceId: string
  targetId: string | null
  targetRect: MergePreviewAnchorRect | null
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
  const { pages, currentPage, isEditMode, updateLayout, mergeItemsIntoFolder } = useLayoutStore(
    useShallow((state) => ({
      pages: state.pages,
      currentPage: state.currentPage,
      isEditMode: state.isEditMode,
      updateLayout: state.updateLayout,
      mergeItemsIntoFolder: state.mergeItemsIntoFolder,
    })),
  )
  const metrics = useGridMetrics()
  const [visible, setVisible] = useState(false)
  const [animationsEnabled, setAnimationsEnabled] = useState(false)
  const [mergePreview, setMergePreview] = useState<MergePreviewState | null>(null)
  const skipNextLayoutChangeRef = useRef(false)
  const mergeTargetCacheRef = useRef<MergeTargetCache | null>(null)
  const mergePreviewRef = useRef<MergePreviewState | null>(null)
  const dragResizeCleanupRef = useRef<(() => void) | null>(null)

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
      if (isEditMode || useLayoutStore.getState().isZenMode) return
      if (isScrolling) return
      if (hasBlockingOverlay()) return
      if (isEventInsideScrollableAncestor(event.target)) return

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

  const visibleLayout = useLayoutStore(useShallow((state) => state.getVisibleLayout()))
  const prevVisibleLayoutRef = useRef(visibleLayout)
  const prevMetricsRef = useRef(metrics)

  useEffect(() => {
    if (prevVisibleLayoutRef.current !== visibleLayout || prevMetricsRef.current !== metrics) {
      prevVisibleLayoutRef.current = visibleLayout
      prevMetricsRef.current = metrics
      if (mergeTargetCacheRef.current !== null) {
        mergeTargetCacheRef.current = null
      }
    }
  }, [visibleLayout, metrics])

  useEffect(() => {
    return () => {
      dragResizeCleanupRef.current?.()
      dragResizeCleanupRef.current = null
      mergeTargetCacheRef.current = null
      mergePreviewRef.current = null
    }
  }, [])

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
        const defaults = DEFAULT_ITEM_SIZES[item.type] || { w: 2, h: 2 }
        return {
          ...item,
          w: item.w || defaults.w,
          h: item.h || defaults.h,
          isResizable: false,
        }
      }),
    [visibleLayout],
  )

  const gridMargin = useMemo<[number, number]>(
    () => [metrics.gap, metrics.gap],
    [metrics.gap],
  )

  const gridStyle = useMemo<CSSProperties>(
    () =>
      ({
        width: metrics.width,
        paddingTop: metrics.top,
        '--icon-size': `${metrics.iconPx}px`,
        '--icon-radius': `${Math.round(metrics.iconPx * 0.24)}px`,
        '--label-size': `${metrics.labelPx}px`,
        '--label-max': `${metrics.S + metrics.gap}px`,
      }) as CSSProperties,
    [metrics.width, metrics.top, metrics.iconPx, metrics.labelPx, metrics.S, metrics.gap],
  )

  const clearDragCache = useCallback(() => {
    dragResizeCleanupRef.current?.()
    dragResizeCleanupRef.current = null
    mergeTargetCacheRef.current = null
  }, [])

  const getOrCaptureMergeTargetCache = useCallback((): MergeTargetCache => {
    const cached = mergeTargetCacheRef.current
    if (
      cached &&
      cached.viewportWidth === window.innerWidth &&
      cached.viewportHeight === window.innerHeight
    ) {
      return cached
    }

    const nextCache = captureMergeTargetCache()
    mergeTargetCacheRef.current = nextCache
    return nextCache
  }, [])

  const handleLayoutChange = useCallback(
    (currentLayout: Layout[]) => {
      if (!isEditMode) return
      if (skipNextLayoutChangeRef.current) {
        skipNextLayoutChangeRef.current = false
        return
      }

      const newLayout: LayoutItem[] = currentLayout.map((item) => {
        const original = visibleLayout.find((layoutItem) => layoutItem.i === item.i)

        const next: LayoutItem = {
          i: item.i,
          x: item.x,
          y: item.y,
          w: item.w,
          h: item.h,
          type: original?.type || 'unknown',
        }
        if (typeof original?.minW === 'number') next.minW = original.minW
        if (typeof original?.minH === 'number') next.minH = original.minH
        if (typeof original?.pinned === 'boolean') next.pinned = original.pinned
        if (original?.data !== undefined) next.data = original.data
        return next
      })

      updateLayout(newLayout)
    },
    [isEditMode, visibleLayout, updateLayout],
  )

  const handleDragStop = useCallback(
    (
      _layout: Layout[],
      _oldItem: Layout,
      newItem: Layout,
      _placeholder: Layout,
      event: MouseEvent,
    ) => {
      void _placeholder
      if (!isEditMode) {
        clearDragCache()
        mergePreviewRef.current = null
        return
      }

      const draggedItem = visibleLayout.find((item) => item.i === newItem.i)
      if (!draggedItem || draggedItem.type !== 'shortcut') {
        clearDragCache()
        mergePreviewRef.current = null
        setMergePreview(null)
        return
      }

      const currentPreview = mergePreviewRef.current
      const targetId =
        currentPreview?.sourceId === draggedItem.i
          ? currentPreview.targetId
          : resolveMergePreviewTargetIdFromCache(
              visibleLayout,
              getOrCaptureMergeTargetCache(),
              draggedItem.i,
              event.clientX,
              event.clientY,
              null,
            )

      if (targetId) {
        skipNextLayoutChangeRef.current = true
        mergeItemsIntoFolder(draggedItem.i, targetId)
        window.setTimeout(() => {
          skipNextLayoutChangeRef.current = false
        }, 0)
      }

      clearDragCache()
      mergePreviewRef.current = null
      setMergePreview(null)
    },
    [
      isEditMode,
      visibleLayout,
      mergeItemsIntoFolder,
      clearDragCache,
      getOrCaptureMergeTargetCache,
    ],
  )

  const handleDragStart = useCallback(
    (
      _layout: Layout[],
      _oldItem: Layout,
      newItem: Layout,
      _placeholder: Layout,
      _event: MouseEvent,
    ) => {
      void _placeholder
      void _event
      clearDragCache()
      const draggedItem = visibleLayout.find((item) => item.i === newItem.i)
      if (!draggedItem || draggedItem.type !== 'shortcut') {
        mergePreviewRef.current = null
        setMergePreview(null)
        return
      }

      mergeTargetCacheRef.current = captureMergeTargetCache()
      const handleResizeDuringDrag = () => {
        mergeTargetCacheRef.current = null
      }
      window.addEventListener('resize', handleResizeDuringDrag)
      dragResizeCleanupRef.current = () => {
        window.removeEventListener('resize', handleResizeDuringDrag)
      }

      const initialPreview: MergePreviewState = {
        sourceId: draggedItem.i,
        targetId: null,
        targetRect: null,
      }
      mergePreviewRef.current = initialPreview
      setMergePreview(initialPreview)
    },
    [visibleLayout, clearDragCache],
  )

  const handleDrag = useCallback(
    (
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
        clearDragCache()
        mergePreviewRef.current = null
        setMergePreview(null)
        return
      }

      const cache = getOrCaptureMergeTargetCache()
      const currentPreview = mergePreviewRef.current
      const targetId = resolveMergePreviewTargetIdFromCache(
        visibleLayout,
        cache,
        draggedItem.i,
        event.clientX,
        event.clientY,
        currentPreview?.sourceId === draggedItem.i ? currentPreview.targetId : null,
      )
      const targetRect = targetId ? (cache.byId.get(targetId)?.overlayRect ?? null) : null

      if (
        currentPreview?.sourceId === draggedItem.i &&
        currentPreview.targetId === targetId &&
        areMergePreviewRectsEqual(currentPreview.targetRect, targetRect)
      ) {
        return
      }

      const nextPreview: MergePreviewState = {
        sourceId: draggedItem.i,
        targetId,
        targetRect,
      }
      mergePreviewRef.current = nextPreview
      setMergePreview(nextPreview)
    },
    [isEditMode, visibleLayout, clearDragCache, getOrCaptureMergeTargetCache],
  )

  const renderWidgetContent = (item: LayoutItem) => {
    switch (item.type) {
      case 'search':
        return <SearchWidget />
      case 'clock':
        return <ClockWidget id={item.i} />
      case 'world-clock':
        return <WorldClockWidget id={item.i} />
      case 'shortcut':
        return <ShortcutWidget data={item.data} />
      case 'folder':
        return <FolderWidget id={item.i} data={item.data} />
      case 'weather':
        return <WeatherWidget id={item.i} />
      case 'calendar':
        return <CalendarWidget id={item.i} />
      case 'time-progress':
        return <TimeProgressWidget id={item.i} />
      case 'todo':
        return <TodoWidget id={item.i} />
      case 'note':
        return <NoteWidget id={item.i} />
      case 'pomodoro':
        return <PomodoroWidget id={item.i} />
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
      <div className="mx-auto" style={gridStyle}>
        <GridLayout
          className={clsx('layout', !animationsEnabled && 'disable-transitions')}
          layout={rglLayout}
          width={metrics.width}
          cols={GRID_COLS}
          rowHeight={metrics.S}
          margin={gridMargin}
          containerPadding={GRID_CONTAINER_PADDING}
          maxRows={GRID_ROWS}
          isDraggable={isEditMode}
          isResizable={false}
          onLayoutChange={handleLayoutChange}
          onDragStart={handleDragStart}
          onDrag={handleDrag}
          onDragStop={handleDragStop}
          draggableCancel=".no-drag"
          compactType={null}
          preventCollision={true}
          useCSSTransforms={true}
        >
          {visibleLayout.map((item) => {
            const isTransparent =
              item.type === 'shortcut' ||
              item.type === 'folder' ||
              item.type === 'search' ||
              item.type === 'clock' ||
              item.type === 'world-clock' ||
              item.type === 'weather'
            const isShortcutLike = item.type === 'shortcut' || item.type === 'folder'

            return (
              <div
                key={item.i}
                data-widget-id={item.i}
                data-widget-type={item.type}
                data-shortcut-drop-target={isShortcutLike ? item.i : undefined}
                className={clsx(
                  'relative',
                  isShortcutLike && 'z-10',
                  item.type === 'search' && 'z-30',
                  !item.pinned && 'fade-in-widget',
                )}
              >
                <WidgetContainer
                  id={item.i}
                  type={item.type}
                  pinned={item.pinned}
                  transparent={isTransparent}
                  className={clsx(
                    isShortcutLike && '!overflow-visible',
                  )}
                  contentClassName={
                    isShortcutLike || isTransparent
                      ? 'overflow-visible'
                      : 'overflow-hidden rounded-[var(--widget-radius)]'
                  }
                >
                  {renderWidgetContent(item)}
                </WidgetContainer>
              </div>
            )
          })}
        </GridLayout>
      </div>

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
              <div className="absolute inset-[-0.55rem] rounded-[var(--widget-radius)] border border-[var(--accent)] bg-[var(--accent-soft)] shadow-[0_0_0_1px_var(--accent-soft),0_20px_46px_var(--accent-soft)] backdrop-blur-[1px]" />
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
    </div>
  )
}
