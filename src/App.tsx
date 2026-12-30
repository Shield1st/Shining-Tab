import { Settings, Check, Edit2, Plus, X, ListTodo, Timer, Pause, Maximize2, Minimize2, Command } from 'lucide-react'
import { Suspense, lazy, memo, useState, useEffect, useRef, type DragEvent } from 'react'
import { useShallow } from 'zustand/react/shallow'
import clsx from 'clsx'
import { GridWrapper } from './layout/GridWrapper'
import { useLayoutStore } from './store/layoutStore'
import { resolveEngineQuery } from './store/migrations'
import { ContextMenuHost } from './components/ContextMenuHost'
import { CommandPalette } from './components/CommandPalette'
import { ShortcutHelpModal } from './components/ShortcutHelpModal'
import { PageIndicator } from './components/PageIndicator'
import { FocusGlanceBar } from './components/FocusGlanceBar'
import { ZenHeroClock } from './components/ZenHeroClock'
import { ShortcutGlyph } from './components/ShortcutGlyph'
import { WallpaperLayer } from './components/wallpaper/WallpaperLayer'
import { WallpaperControls } from './components/wallpaper/WallpaperControls'
import { Toaster } from './components/Toaster'
import { toast } from './store/toastStore'
import { onStorageWriteError } from './utils/storage'
import { useWallpaperRuntime } from './wallpaper/runtime'
import { useTone } from './hooks/useTone'
import { usePomodoroTicker } from './hooks/usePomodoroTicker'
import { usePomodoroAmbientAudio } from './hooks/usePomodoroAmbientAudio'
import { useGlobalShortcuts } from './hooks/useGlobalShortcuts'
import { useZenChromeVisibility } from './hooks/useZenChromeVisibility'
import { Z_INDEX, useOverlayEscape } from './utils/overlayGuard'
import { getToolbarActionTooltip } from './utils/shortcutRegistry'
import { openProductivityTab } from './components/productivityNavigation'
import { formatPomodoroDisplay, getPhaseLabel } from './widgets/pomodoro/pomodoroTimer'
import {
  areFolderExtractPreviewsEqual,
  getGridCellRectFromCoordinates,
  getGridPositionFromClientPoint,
  getLayoutRect,
  isPointInsideAnyRect,
  type ClientRectBounds,
  type FolderExtractPreviewState,
  type LayoutRect,
} from './utils/gridPosition'
import { useGridMetrics } from './layout/gridMetrics'

const SettingsPanel = lazy(() =>
  import('./components/SettingsPanel').then((module) => ({ default: module.SettingsPanel })),
)
const ProductivityDrawer = lazy(() =>
  import('./components/ProductivityDrawer').then((module) => ({
    default: module.ProductivityDrawer,
  })),
)
const AddWidgetMenu = lazy(() =>
  import('./components/AddWidgetMenu').then((module) => ({ default: module.AddWidgetMenu })),
)
const AddShortcutModal = lazy(() =>
  import('./components/AddShortcutModal').then((module) => ({ default: module.AddShortcutModal })),
)
const ShortcutFolderPanel = lazy(() =>
  import('./components/ShortcutFolderPanel').then((module) => ({
    default: module.ShortcutFolderPanel,
  })),
)
const DeletePageDialog = lazy(() =>
  import('./components/DeletePageDialog').then((module) => ({ default: module.DeletePageDialog })),
)
const CountdownEditorModal = lazy(() =>
  import('./widgets/countdown/CountdownEditorModal').then((module) => ({
    default: module.CountdownEditorModal,
  })),
)

const STORAGE_ERROR_TOAST_THROTTLE_MS = 5000

interface FolderDragRectCache {
  layoutRect: LayoutRect | null
  widgetRects: ClientRectBounds[]
  viewportWidth: number
  viewportHeight: number
}

function captureFolderDragRects(): FolderDragRectCache {
  const domLayoutRect = getLayoutRect()
  const layoutRect: LayoutRect | null = domLayoutRect
    ? { left: domLayoutRect.left, top: domLayoutRect.top }
    : null
  const widgetRects: ClientRectBounds[] = Array.from(
    document.querySelectorAll<HTMLElement>('.layout .react-grid-item'),
  ).map((element) => {
    const rect = element.getBoundingClientRect()
    return {
      left: rect.left,
      right: rect.right,
      top: rect.top,
      bottom: rect.bottom,
    }
  })

  return {
    layoutRect,
    widgetRects,
    viewportWidth: window.innerWidth,
    viewportHeight: window.innerHeight,
  }
}

const ToneSync = memo(function ToneSync() {
  useTone()
  return null
})

function ZenExitButton({ onExit, tooltip }: { onExit: () => void; tooltip: string }) {
  const [hovered, setHovered] = useState(false)
  const [focused, setFocused] = useState(false)
  const isVisible = useZenChromeVisibility(true, { pinned: hovered || focused })

  return (
    <button
      type="button"
      data-testid="zen-mode-trigger"
      onClick={onExit}
      onPointerEnter={() => setHovered(true)}
      onPointerLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      title={tooltip}
      aria-label={tooltip}
      aria-pressed={true}
      className={clsx(
        'flex items-center gap-1.5 rounded-[var(--widget-radius)] border border-[var(--glass-border)] bg-[var(--glass-bg)] px-3.5 py-2 text-sm font-medium text-zinc-700 shadow-md backdrop-blur-[length:var(--glass-blur)] transition-opacity duration-200 hover:opacity-100 focus-visible:opacity-100 active:scale-95 motion-reduce:transition-none dark:text-zinc-100',
        isVisible ? 'opacity-100' : 'opacity-0',
      )}
    >
      <Minimize2 size={15} />
      <span>退出纯净壁纸</span>
    </button>
  )
}

function App() {
  const {
    isEditMode,
    toggleEditMode,
    isZenMode,
    toggleZenMode,
    isSettingsOpen,
    toggleSettings,
    isProductivityOpen,
    toggleProductivity,
    hasHydrated,
    isAddShortcutOpen,
    toggleAddShortcut,
    editingCountdownTarget,
    setPendingShortcutData,
    openFolderId,
    isDeletePageDialogOpen,
    isCommandPaletteOpen,
    isShortcutHelpOpen,
    toggleCommandPalette,
    draggingFolderShortcut,
    setDraggingFolderShortcut,
    extractShortcutFromFolder,
    pomodoroStatus,
    pomodoroPhase,
    pomodoroFocusLabel,
    pomodoroCalmMode,
    dailyFocus,
    showFocusGlance,
    pageSwitcherPosition,
  } = useLayoutStore(
    useShallow((state) => ({
      isEditMode: state.isEditMode,
      toggleEditMode: state.toggleEditMode,
      isZenMode: state.isZenMode,
      toggleZenMode: state.toggleZenMode,
      isSettingsOpen: state.isSettingsOpen,
      toggleSettings: state.toggleSettings,
      isProductivityOpen: state.isProductivityOpen,
      toggleProductivity: state.toggleProductivity,
      hasHydrated: state.hasHydrated,
      isAddShortcutOpen: state.isAddShortcutOpen,
      toggleAddShortcut: state.toggleAddShortcut,
      editingCountdownTarget: state.editingCountdownTarget,
      setPendingShortcutData: state.setPendingShortcutData,
      openFolderId: state.openFolderId,
      isDeletePageDialogOpen: state.isDeletePageDialogOpen,
      isCommandPaletteOpen: state.isCommandPaletteOpen,
      isShortcutHelpOpen: state.isShortcutHelpOpen,
      toggleCommandPalette: state.toggleCommandPalette,
      draggingFolderShortcut: state.draggingFolderShortcut,
      setDraggingFolderShortcut: state.setDraggingFolderShortcut,
      extractShortcutFromFolder: state.extractShortcutFromFolder,
      pomodoroStatus: state.productivity.pomodoro.status,
      pomodoroPhase: state.productivity.pomodoro.phase,
      pomodoroFocusLabel: state.productivity.pomodoro.focusLabel,
      pomodoroCalmMode: state.widgets.pomodoro.calmMode,
      dailyFocus: state.productivity.dailyFocus,
      showFocusGlance: state.widgets.showFocusGlance,
      pageSwitcherPosition: state.appearance.pageSwitcherPosition,
    })),
  )
  const wallpaperSource = useLayoutStore((state) => state.wallpaper.source)
  const wallpaperQuery = useLayoutStore((state) => resolveEngineQuery(state.wallpaper))
  const initWallpaper = useWallpaperRuntime((state) => state.init)
  const onWallpaperSettingsChanged = useWallpaperRuntime((state) => state.onSettingsChanged)
  const [isAddMenuOpen, setIsAddMenuOpen] = useState(false)
  const addWidgetButtonRef = useRef<HTMLButtonElement>(null)
  const [hasOpenedFolder, setHasOpenedFolder] = useState(false)
  const [hasOpenedDeleteDialog, setHasOpenedDeleteDialog] = useState(false)
  const [folderExtractPreview, setFolderExtractPreview] = useState<FolderExtractPreviewState>(null)
  const commandPaletteTooltip = getToolbarActionTooltip('command-palette')
  const zenModeTooltip = getToolbarActionTooltip('zen-mode')
  const zenModeExitTooltip = getToolbarActionTooltip('zen-mode-exit')
  const productivityTooltip = getToolbarActionTooltip('productivity')
  const settingsTooltip = getToolbarActionTooltip('settings')

  if (openFolderId && !hasOpenedFolder) {
    setHasOpenedFolder(true)
  }
  if (isDeletePageDialogOpen && !hasOpenedDeleteDialog) {
    setHasOpenedDeleteDialog(true)
  }
  if (!isEditMode && isAddMenuOpen) {
    setIsAddMenuOpen(false)
  }
  // null until the first post-hydration snapshot: the persisted settings are not a user change.
  const settingsRef = useRef<{ source: string; query: string } | null>(null)
  const gridMetrics = useGridMetrics()
  const pomodoroRemainingMs = usePomodoroTicker()
  usePomodoroAmbientAudio()

  // Precise subscription: layout changes re-render, wallpaper slider writes do not.
  const visibleLayout = useLayoutStore(useShallow((state) => state.getVisibleLayout()))
  const folderDragCacheRef = useRef<FolderDragRectCache | null>(null)
  const prevVisibleLayoutRef = useRef(visibleLayout)
  const draggingFolderItem = draggingFolderShortcut
    ? visibleLayout.find(
        (item) => item.i === draggingFolderShortcut.folderId && item.type === 'folder',
      )
    : null
  const draggingShortcutData = draggingFolderShortcut
    ? draggingFolderItem?.data?.items?.find(
        (item) => item.id === draggingFolderShortcut.shortcutId,
      )
    : undefined

  useEffect(() => {
    let lastShownAt = -Infinity
    return onStorageWriteError(() => {
      const now = Date.now()
      if (now - lastShownAt < STORAGE_ERROR_TOAST_THROTTLE_MS) return
      lastShownAt = now
      toast('保存更改失败，请检查浏览器存储空间后重试', { tone: 'error' })
    })
  }, [])

  useEffect(() => {
    if (!hasHydrated) return

    const checkPendingShortcut = async () => {
      try {
        const result = await chrome.storage.local.get('pendingShortcut')
        const pending = result.pendingShortcut as { url: string; title: string } | undefined
        if (pending) {
          setPendingShortcutData({ url: pending.url, title: pending.title })
          toggleAddShortcut()
          await chrome.storage.local.remove('pendingShortcut')
        }
      } catch {
        // Ignore when running outside the extension environment.
      }
    }

    checkPendingShortcut()
  }, [hasHydrated, toggleAddShortcut, setPendingShortcutData])

  useEffect(() => {
    if (hasHydrated) void initWallpaper()
  }, [hasHydrated, initWallpaper])

  useGlobalShortcuts({
    onCloseAddMenu: () => setIsAddMenuOpen(false),
  })

  useOverlayEscape('folder-drag', Boolean(draggingFolderShortcut), () => {
    folderDragCacheRef.current = null
    setFolderExtractPreview(null)
    setDraggingFolderShortcut(null)
  })

  useEffect(() => {
    // Hydration itself must not look like "the user switched library": init() owns the first
    // resolveOnLoad/hint hand-off, so the first hydrated snapshot is only recorded.
    if (!hasHydrated) return
    const next = { source: wallpaperSource, query: wallpaperQuery }
    const previous = settingsRef.current
    settingsRef.current = next
    if (!previous) return
    if (previous.source === next.source && previous.query === next.query) return
    void onWallpaperSettingsChanged(previous, next)
  }, [hasHydrated, wallpaperSource, wallpaperQuery, onWallpaperSettingsChanged])

  useEffect(() => {
    if (prevVisibleLayoutRef.current !== visibleLayout) {
      prevVisibleLayoutRef.current = visibleLayout
      if (folderDragCacheRef.current !== null) {
        folderDragCacheRef.current = null
      }
    }
  }, [visibleLayout])

  useEffect(() => {
    if (draggingFolderShortcut) {
      folderDragCacheRef.current = captureFolderDragRects()

      const clearFolderDragState = () => {
        folderDragCacheRef.current = null
        setFolderExtractPreview(null)
        setDraggingFolderShortcut(null)
      }

      const handleGlobalDragEnd = () => {
        clearFolderDragState()
      }

      const handlePointerRelease = () => {
        window.setTimeout(() => {
          clearFolderDragState()
        }, 0)
      }

      const handleVisibilityChange = () => {
        if (document.visibilityState !== 'visible') {
          clearFolderDragState()
        }
      }

      const handleResize = () => {
        folderDragCacheRef.current = null
      }

      document.addEventListener('dragend', handleGlobalDragEnd, true)
      document.addEventListener('drop', handlePointerRelease, true)
      document.addEventListener('mouseup', handlePointerRelease, true)
      document.addEventListener('visibilitychange', handleVisibilityChange)
      window.addEventListener('blur', clearFolderDragState)
      window.addEventListener('resize', handleResize)

      return () => {
        folderDragCacheRef.current = null
        document.removeEventListener('dragend', handleGlobalDragEnd, true)
        document.removeEventListener('drop', handlePointerRelease, true)
        document.removeEventListener('mouseup', handlePointerRelease, true)
        document.removeEventListener('visibilitychange', handleVisibilityChange)
        window.removeEventListener('blur', clearFolderDragState)
        window.removeEventListener('resize', handleResize)
      }
    }

    folderDragCacheRef.current = null
  }, [draggingFolderShortcut, setDraggingFolderShortcut])

  const getFolderDragRects = (): FolderDragRectCache => {
    const cached = folderDragCacheRef.current
    if (
      cached &&
      cached.viewportWidth === window.innerWidth &&
      cached.viewportHeight === window.innerHeight
    ) {
      return cached
    }

    const nextCache = captureFolderDragRects()
    folderDragCacheRef.current = nextCache
    return nextCache
  }

  const handleFolderShortcutDragOver = (event: DragEvent<HTMLElement>) => {
    if (!draggingFolderShortcut) return
    event.preventDefault()

    const cache = getFolderDragRects()

    if (isPointInsideAnyRect(event.clientX, event.clientY, cache.widgetRects)) {
      const nextPreview: FolderExtractPreviewState = {
        mode: 'invalid',
        left: event.clientX + 16,
        top: event.clientY - 16,
      }
      setFolderExtractPreview((previous) =>
        areFolderExtractPreviewsEqual(previous, nextPreview) ? previous : nextPreview,
      )
      event.dataTransfer.dropEffect = 'none'
      return
    }

    const position = getGridPositionFromClientPoint(
      event.clientX,
      event.clientY,
      gridMetrics,
      cache.layoutRect,
    )
    const rect = getGridCellRectFromCoordinates(position, gridMetrics, cache.layoutRect)

    if (!rect) {
      const nextPreview: FolderExtractPreviewState = {
        mode: 'invalid',
        left: event.clientX + 16,
        top: event.clientY - 16,
      }
      setFolderExtractPreview((previous) =>
        areFolderExtractPreviewsEqual(previous, nextPreview) ? previous : nextPreview,
      )
      event.dataTransfer.dropEffect = 'none'
      return
    }

    event.dataTransfer.dropEffect = 'move'
    const nextPreview: FolderExtractPreviewState = { mode: 'valid', rect, position }
    setFolderExtractPreview((previous) =>
      areFolderExtractPreviewsEqual(previous, nextPreview) ? previous : nextPreview,
    )
  }

  const handleFolderShortcutDrop = (event: DragEvent<HTMLElement>) => {
    if (!draggingFolderShortcut) return

    event.preventDefault()
    const cache = getFolderDragRects()
    if (isPointInsideAnyRect(event.clientX, event.clientY, cache.widgetRects)) {
      folderDragCacheRef.current = null
      setFolderExtractPreview(null)
      setDraggingFolderShortcut(null)
      return
    }

    const fallbackPosition = getGridPositionFromClientPoint(
      event.clientX,
      event.clientY,
      gridMetrics,
      cache.layoutRect,
    )
    const position =
      folderExtractPreview?.mode === 'valid' ? folderExtractPreview.position : fallbackPosition

    extractShortcutFromFolder(
      draggingFolderShortcut.folderId,
      draggingFolderShortcut.shortcutId,
      position,
    )
    folderDragCacheRef.current = null
    setFolderExtractPreview(null)
    setDraggingFolderShortcut(null)
  }

  const activeFolderExtractPreview = draggingFolderShortcut ? folderExtractPreview : null
  const isPomodoroActive = pomodoroStatus === 'running' || pomodoroStatus === 'paused'
  const activePomodoroLabel = pomodoroFocusLabel.trim() || dailyFocus.trim()
  const formattedPomodoroTime = formatPomodoroDisplay(pomodoroRemainingMs, pomodoroCalmMode)
  const pomodoroPhaseLabel = getPhaseLabel(pomodoroPhase)

  if (!hasHydrated) {
    // Transparent on purpose: the hint colour painted on <html> by main.tsx must stay visible
    // during hydration (DESIGN §1.1 / B2).
    return (
      <div className="min-h-screen">
        <ToneSync />
      </div>
    )
  }

  return (
    <div className="relative min-h-screen overflow-x-hidden font-sans text-zinc-800 transition-colors duration-500 selection:bg-[var(--accent-soft)]">
      <ToneSync />
      <WallpaperLayer />

      {isSettingsOpen && (
        <Suspense fallback={null}>
          <SettingsPanel />
        </Suspense>
      )}
      {isProductivityOpen && (
        <Suspense fallback={null}>
          <ProductivityDrawer />
        </Suspense>
      )}
      {isAddShortcutOpen && (
        <Suspense fallback={null}>
          <AddShortcutModal />
        </Suspense>
      )}
      {editingCountdownTarget && (
        <Suspense fallback={null}>
          <CountdownEditorModal
            key={`${editingCountdownTarget.widgetId}-${editingCountdownTarget.eventId ?? 'new'}`}
          />
        </Suspense>
      )}
      <ContextMenuHost />
      {(hasOpenedFolder || Boolean(openFolderId)) && (
        <Suspense fallback={null}>
          <ShortcutFolderPanel />
        </Suspense>
      )}
      {pageSwitcherPosition !== 'top' && <PageIndicator />}
      {(hasOpenedDeleteDialog || isDeletePageDialogOpen) && (
        <Suspense fallback={null}>
          <DeletePageDialog />
        </Suspense>
      )}
      <WallpaperControls />
      <Toaster />
      {isCommandPaletteOpen && <CommandPalette />}
      {isShortcutHelpOpen && <ShortcutHelpModal />}

      {draggingShortcutData && activeFolderExtractPreview?.mode === 'valid' && (
        <div
          className="pointer-events-none fixed"
          style={{
            zIndex: Z_INDEX.dragOverlay,
            left: activeFolderExtractPreview.rect.left,
            top: activeFolderExtractPreview.rect.top,
            width: activeFolderExtractPreview.rect.width,
            height: activeFolderExtractPreview.rect.height,
          }}
        >
          <div className="absolute inset-0 rounded-[1.7rem] border border-dashed border-[var(--accent)] bg-[var(--accent-soft)] shadow-[0_20px_36px_var(--accent-soft)] backdrop-blur-lg" />
          <div className="absolute inset-1.5 rounded-[1.45rem] border border-white/30 bg-white/30 shadow-[inset_0_1px_0_rgba(255,255,255,0.22)] dark:border-white/10 dark:bg-black/10" />
          <div className="absolute inset-0 flex items-center justify-center">
            <ShortcutGlyph
              title={draggingShortcutData.title}
              url={draggingShortcutData.url}
              iconUrl={draggingShortcutData.iconUrl}
              base64Icon={draggingShortcutData.base64Icon}
              iconMode={draggingShortcutData.iconMode}
              className="scale-[0.9]"
              iconClassName="h-10 w-10"
              iconLetterClassName="text-xl"
              labelMaxWidthClassName="max-w-[72px]"
              labelVariant="wallpaper"
              interactive={false}
              active
            />
          </div>
        </div>
      )}

      {draggingShortcutData && activeFolderExtractPreview?.mode === 'invalid' && (
        <div
          className="pointer-events-none fixed"
          style={{
            zIndex: Z_INDEX.dragOverlay,
            left: activeFolderExtractPreview.left,
            top: activeFolderExtractPreview.top,
          }}
        >
          <div className="relative">
            <div className="absolute inset-[-0.45rem] rounded-[1.9rem] border border-rose-400/70 bg-rose-500/12 shadow-[0_18px_42px_rgba(244,63,94,0.22)] backdrop-blur-md" />
            <div className="rounded-[1.6rem] border border-white/25 bg-white/60 px-2.5 py-2 shadow-[inset_0_1px_0_rgba(255,255,255,0.22)] backdrop-blur-xl dark:border-white/10 dark:bg-black/32">
              <ShortcutGlyph
                title={draggingShortcutData.title}
                url={draggingShortcutData.url}
                iconUrl={draggingShortcutData.iconUrl}
                base64Icon={draggingShortcutData.base64Icon}
                iconMode={draggingShortcutData.iconMode}
                className="scale-[0.82] opacity-62"
                iconClassName="h-10 w-10"
                iconLetterClassName="text-xl"
                labelMaxWidthClassName="max-w-[72px]"
                labelVariant="wallpaper"
                interactive={false}
              />
            </div>
            <div className="absolute -right-1.5 -top-1.5 flex h-6 w-6 items-center justify-center rounded-full border border-white/35 bg-rose-500 text-white shadow-[0_12px_24px_rgba(244,63,94,0.35)]">
              <X size={14} strokeWidth={3} />
            </div>
          </div>
        </div>
      )}

      {/* Fixed (out of flow) so the grid top equals metrics.top, measured from the viewport (G-08). */}
      <header
        style={{ zIndex: Z_INDEX.fixedChrome }}
        className="pointer-events-none fixed inset-x-0 top-0 flex items-center justify-between gap-4 px-8 py-6"
      >
        <div
          className={clsx(
            'flex min-w-0 items-center',
            pageSwitcherPosition === 'top' && 'flex-1 justify-start',
            pageSwitcherPosition === 'top' &&
              showFocusGlance &&
              !isEditMode &&
              !isZenMode &&
              'min-w-[200px]',
          )}
        >
          <div className="pointer-events-auto flex min-w-0 max-w-full items-center">
            <FocusGlanceBar />
          </div>
        </div>

        {pageSwitcherPosition === 'top' && (
          <div className="pointer-events-auto flex min-w-0 max-w-full flex-[0_1_auto] items-center justify-center">
            <PageIndicator />
          </div>
        )}

        <div
          className={clsx(
            'flex shrink-0 items-center',
            pageSwitcherPosition === 'top' && 'min-w-fit flex-1 justify-end',
          )}
        >
          <div className="pointer-events-auto flex shrink-0 items-center gap-4">
          {!isZenMode && isEditMode && (
            <>
              <button
                ref={addWidgetButtonRef}
                data-testid="add-widget-button"
                onClick={() => setIsAddMenuOpen(!isAddMenuOpen)}
                className="flex items-center gap-2 rounded-full border border-[var(--accent)] bg-[var(--accent)] px-4 py-2 text-white shadow-lg shadow-[var(--accent-soft)] transition-all active:scale-95 hover:brightness-110"
              >
                <Plus size={18} strokeWidth={2.5} />
                <span className="text-sm font-semibold tracking-wide">添加</span>
              </button>

              {isAddMenuOpen && (
                <Suspense fallback={null}>
                  <AddWidgetMenu
                    anchorRef={addWidgetButtonRef}
                    onClose={() => setIsAddMenuOpen(false)}
                  />
                </Suspense>
              )}
            </>
          )}

          {!isZenMode && isPomodoroActive && (
            <button
              type="button"
              data-testid="pomodoro-toolbar-pill"
              data-status={pomodoroStatus}
              onClick={() => openProductivityTab('pomodoro')}
              title={
                pomodoroStatus === 'paused'
                  ? `${pomodoroPhaseLabel}已暂停${activePomodoroLabel ? ` · ${activePomodoroLabel}` : ''}，点击继续`
                  : `${pomodoroPhaseLabel}进行中${activePomodoroLabel ? ` · ${activePomodoroLabel}` : ''}，点击查看`
              }
              aria-label={
                pomodoroStatus === 'paused'
                  ? `${pomodoroPhaseLabel}已暂停${activePomodoroLabel ? ` · ${activePomodoroLabel}` : ''}，剩余 ${formattedPomodoroTime}`
                  : `${pomodoroPhaseLabel}倒计时 ${formattedPomodoroTime}${activePomodoroLabel ? ` · ${activePomodoroLabel}` : ''}`
              }
              className={clsx(
                'flex max-w-[min(320px,45vw)] items-center gap-1.5 rounded-[var(--widget-radius)] border border-[var(--glass-border)] bg-[var(--glass-bg)] px-3.5 py-2 text-sm font-medium tabular-nums shadow-md backdrop-blur-[length:var(--glass-blur)] transition-all active:scale-95 hover:brightness-105',
                pomodoroStatus === 'paused'
                  ? 'text-zinc-600 opacity-85 dark:text-zinc-300'
                  : 'text-zinc-700 dark:text-zinc-100',
              )}
            >
              {pomodoroStatus === 'paused' ? (
                <Pause size={14} className="shrink-0 text-amber-500 dark:text-amber-400" />
              ) : (
                <Timer size={15} className="shrink-0 text-[var(--accent)]" />
              )}
              <span className="shrink-0">{formattedPomodoroTime}</span>
              {activePomodoroLabel && (
                <span
                  data-testid="pomodoro-toolbar-label"
                  className="max-w-[140px] truncate text-xs font-normal text-zinc-600 dark:text-zinc-300"
                >
                  {activePomodoroLabel}
                </span>
              )}
              {pomodoroStatus === 'paused' && (
                <span
                  data-testid="pomodoro-paused-label"
                  className="shrink-0 text-xs font-normal text-zinc-500 dark:text-zinc-400"
                >
                  已暂停
                </span>
              )}
            </button>
          )}

          {isZenMode ? (
            <ZenExitButton onExit={toggleZenMode} tooltip={zenModeExitTooltip} />
          ) : (
            <div
              data-testid="top-toolbar"
              className="flex items-center gap-2 rounded-[var(--widget-radius)] border border-[var(--glass-border)] bg-[var(--glass-bg)] p-1 shadow-md backdrop-blur-[length:var(--glass-blur)]"
            >
              <button
                type="button"
                data-testid="command-palette-trigger"
                onClick={() => {
                  setIsAddMenuOpen(false)
                  toggleCommandPalette()
                }}
                className={clsx(
                  'rounded-full p-2.5 transition-all active:scale-95',
                  isCommandPaletteOpen
                    ? 'bg-white text-[var(--accent)] shadow-sm dark:bg-zinc-700 dark:text-white'
                    : 'text-zinc-700 hover:bg-black/5 dark:text-zinc-200 dark:hover:bg-white/10',
                )}
                title={commandPaletteTooltip}
                aria-label={commandPaletteTooltip}
                aria-expanded={isCommandPaletteOpen}
              >
                <Command size={18} />
              </button>

              <button
                type="button"
                data-testid="zen-mode-trigger"
                onClick={toggleZenMode}
                className="rounded-full p-2.5 text-zinc-700 transition-all active:scale-95 hover:bg-black/5 dark:text-zinc-200 dark:hover:bg-white/10"
                title={zenModeTooltip}
                aria-label={zenModeTooltip}
                aria-pressed={false}
              >
                <Maximize2 size={18} />
              </button>

              <button
                type="button"
                data-testid="productivity-trigger"
                onClick={toggleProductivity}
                className={clsx(
                  'rounded-full p-2.5 transition-all active:scale-95',
                  isProductivityOpen
                    ? 'bg-white text-[var(--accent)] shadow-sm dark:bg-zinc-700 dark:text-white'
                    : 'text-zinc-700 hover:bg-black/5 dark:text-zinc-200 dark:hover:bg-white/10',
                )}
                title={productivityTooltip}
                aria-label={productivityTooltip}
              >
                <ListTodo size={18} />
              </button>

              <button
                type="button"
                data-testid="edit-layout-trigger"
                onClick={toggleEditMode}
                className={clsx(
                  'rounded-full p-2.5 transition-all active:scale-95',
                  isEditMode
                    ? 'bg-white text-[var(--accent)] shadow-sm dark:bg-zinc-700 dark:text-white'
                    : 'text-zinc-700 hover:bg-black/5 dark:text-zinc-200 dark:hover:bg-white/10',
                )}
                title={isEditMode ? '完成' : '编辑布局'}
                aria-label={isEditMode ? '完成' : '编辑布局'}
              >
                {isEditMode ? <Check size={18} strokeWidth={3} /> : <Edit2 size={18} />}
              </button>

              <button
                type="button"
                data-testid="settings-trigger"
                onClick={toggleSettings}
                className="rounded-full p-2.5 text-zinc-700 transition-all active:scale-95 hover:bg-black/5 dark:text-zinc-200 dark:hover:bg-white/10"
                title={settingsTooltip}
                aria-label={settingsTooltip}
              >
                <Settings size={18} />
              </button>
            </div>
          )}
          </div>
        </div>
      </header>

      <ZenHeroClock visible={isZenMode} />

      <main
        data-testid="workspace-grid-layer"
        aria-hidden={isZenMode}
        inert={isZenMode}
        className={clsx(
          'relative transition-opacity duration-300 motion-reduce:transition-none',
          isZenMode ? 'pointer-events-none select-none opacity-0' : 'opacity-100',
        )}
      >
        <div
          className={clsx(
            'mx-auto transition-all',
            draggingFolderShortcut &&
              (activeFolderExtractPreview?.mode === 'invalid'
                ? 'rounded-[2.5rem] ring-2 ring-dashed ring-rose-300/75 ring-offset-4 ring-offset-transparent'
                : 'rounded-[2.5rem] ring-2 ring-dashed ring-[var(--accent)] ring-offset-4 ring-offset-transparent'),
          )}
          style={{ width: gridMetrics.width }}
          onDragOver={handleFolderShortcutDragOver}
          onDrop={handleFolderShortcutDrop}
        >
          <GridWrapper />
        </div>
      </main>
    </div>
  )
}

export default App
