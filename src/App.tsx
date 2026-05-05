import { Settings, Check, Edit2, Plus, X } from 'lucide-react'
import { useState, useEffect, type DragEvent } from 'react'
import clsx from 'clsx'
import { GridWrapper } from './layout/GridWrapper'
import { useLayoutStore, AVAILABLE_PRESETS } from './store/layoutStore'
import { UNSPLASH_IMAGES } from './config/wallpapers'
import { SettingsPanel } from './components/SettingsPanel'
import { AddWidgetMenu } from './components/AddWidgetMenu'
import { ContextMenu } from './components/ContextMenu'
import { AddShortcutModal } from './components/AddShortcutModal'
import { ShortcutFolderPanel } from './components/ShortcutFolderPanel'
import { PageIndicator } from './components/PageIndicator'
import { DeletePageDialog } from './components/DeletePageDialog'
import { ShortcutGlyph } from './components/ShortcutGlyph'
import { getImage } from './utils/imageStorage'
import {
  getGridCellRectFromCoordinates,
  getGridPositionFromClientPoint,
  type GridCellRect,
} from './utils/gridPosition'

function isPointOverExistingWidget(clientX: number, clientY: number): boolean {
  const widgetElements = Array.from(
    document.querySelectorAll<HTMLElement>('.layout .react-grid-item'),
  )

  return widgetElements.some((element) => {
    const rect = element.getBoundingClientRect()
    return (
      clientX >= rect.left &&
      clientX <= rect.right &&
      clientY >= rect.top &&
      clientY <= rect.bottom
    )
  })
}

type FolderExtractPreviewState =
  | {
      mode: 'valid'
      rect: GridCellRect
      position: { x: number; y: number }
    }
  | {
      mode: 'invalid'
      left: number
      top: number
    }
  | null

function App() {
  const {
    isEditMode,
    toggleEditMode,
    toggleSettings,
    wallpaper,
    bingCache,
    fetchBingWallpaper,
    hasHydrated,
    toggleAddShortcut,
    setPendingShortcutData,
    getCachedUnsplashBase64,
    cacheUnsplashImage,
    draggingFolderShortcut,
    setDraggingFolderShortcut,
    extractShortcutFromFolder,
    getVisibleLayout,
  } = useLayoutStore()
  const [isAddMenuOpen, setIsAddMenuOpen] = useState(false)
  const [localImageUrl, setLocalImageUrl] = useState<string | null>(null)
  const [folderExtractPreview, setFolderExtractPreview] = useState<FolderExtractPreviewState>(null)

  const visibleLayout = getVisibleLayout()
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
    if (wallpaper.mode === 'bing') {
      fetchBingWallpaper()
    }
  }, [wallpaper.mode, fetchBingWallpaper])

  useEffect(() => {
    if (wallpaper.mode !== 'local') {
      return
    }

    let active = true
    let nextObjectUrl: string | null = null

    const loadLocalImage = async () => {
      try {
        const blob = await getImage('local-wallpaper')
        if (!active) return

        if (!blob) {
          setLocalImageUrl(null)
          return
        }

        nextObjectUrl = URL.createObjectURL(blob)
        setLocalImageUrl((previousUrl) => {
          if (previousUrl) {
            URL.revokeObjectURL(previousUrl)
          }
          return nextObjectUrl
        })
      } catch (error) {
        console.error('Failed to load local wallpaper', error)
      }
    }

    loadLocalImage()

    return () => {
      active = false
      if (nextObjectUrl) {
        URL.revokeObjectURL(nextObjectUrl)
      }
    }
  }, [wallpaper.mode, wallpaper.localTimestamp])

  useEffect(() => {
    if (wallpaper.mode === 'unsplash' && wallpaper.unsplashId) {
      cacheUnsplashImage(wallpaper.unsplashId)
    }
  }, [wallpaper.mode, wallpaper.unsplashId, cacheUnsplashImage])

  useEffect(() => {
    if (draggingFolderShortcut) {
      const clearFolderDragState = () => {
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

      const handleEscape = (event: globalThis.KeyboardEvent) => {
        if (event.key === 'Escape') {
          clearFolderDragState()
        }
      }

      const handleVisibilityChange = () => {
        if (document.visibilityState !== 'visible') {
          clearFolderDragState()
        }
      }

      document.addEventListener('dragend', handleGlobalDragEnd, true)
      document.addEventListener('drop', handlePointerRelease, true)
      document.addEventListener('mouseup', handlePointerRelease, true)
      document.addEventListener('keydown', handleEscape, true)
      document.addEventListener('visibilitychange', handleVisibilityChange)
      window.addEventListener('blur', clearFolderDragState)

      return () => {
        document.removeEventListener('dragend', handleGlobalDragEnd, true)
        document.removeEventListener('drop', handlePointerRelease, true)
        document.removeEventListener('mouseup', handlePointerRelease, true)
        document.removeEventListener('keydown', handleEscape, true)
        document.removeEventListener('visibilitychange', handleVisibilityChange)
        window.removeEventListener('blur', clearFolderDragState)
      }
    }
  }, [draggingFolderShortcut, setDraggingFolderShortcut])

  const handleFolderShortcutDragOver = (event: DragEvent<HTMLElement>) => {
    if (!draggingFolderShortcut) return
    event.preventDefault()

    if (isPointOverExistingWidget(event.clientX, event.clientY)) {
      setFolderExtractPreview({
        mode: 'invalid',
        left: event.clientX + 16,
        top: event.clientY - 16,
      })
      event.dataTransfer.dropEffect = 'none'
      return
    }

    const position = getGridPositionFromClientPoint(event.clientX, event.clientY)
    const rect = getGridCellRectFromCoordinates(position)

    if (!rect) {
      setFolderExtractPreview({
        mode: 'invalid',
        left: event.clientX + 16,
        top: event.clientY - 16,
      })
      event.dataTransfer.dropEffect = 'none'
      return
    }

    event.dataTransfer.dropEffect = 'move'
    setFolderExtractPreview({ mode: 'valid', rect, position })
  }

  const handleFolderShortcutDrop = (event: DragEvent<HTMLElement>) => {
    if (!draggingFolderShortcut) return

    event.preventDefault()
    if (isPointOverExistingWidget(event.clientX, event.clientY)) {
      setFolderExtractPreview(null)
      setDraggingFolderShortcut(null)
      return
    }

    const fallbackPosition = getGridPositionFromClientPoint(event.clientX, event.clientY)
    const position =
      folderExtractPreview?.mode === 'valid' ? folderExtractPreview.position : fallbackPosition

    extractShortcutFromFolder(
      draggingFolderShortcut.folderId,
      draggingFolderShortcut.shortcutId,
      position,
    )
    setFolderExtractPreview(null)
    setDraggingFolderShortcut(null)
  }

  const activeFolderExtractPreview = draggingFolderShortcut ? folderExtractPreview : null

  const renderBackground = () => {
    if (wallpaper.mode === 'bing') {
      const currentBing = bingCache[wallpaper.bingIndex || 0] || bingCache[0]
      if (currentBing) {
        return (
          <>
            <div
              className="fixed inset-0 z-[-10] bg-cover bg-center transition-opacity duration-700"
              style={{ backgroundImage: `url(${currentBing.base64 || currentBing.fullUrl})` }}
            />
            <div className="fixed inset-0 z-[-9] bg-black/20" />
            <div className="fixed bottom-4 right-4 z-[-9] rounded-full bg-black/30 px-3 py-1.5 text-xs text-white/80 shadow-sm backdrop-blur-md">
              {currentBing.copyright}
            </div>
          </>
        )
      }
      return <div className="fixed inset-0 z-[-10] bg-black" />
    }

    if (wallpaper.mode === 'unsplash') {
      const currentImage =
        UNSPLASH_IMAGES.find((image) => image.id === wallpaper.unsplashId) || UNSPLASH_IMAGES[0]
      const cachedBase64 = getCachedUnsplashBase64(currentImage.id)
      return (
        <>
          <div
            className="fixed inset-0 z-[-10] bg-cover bg-center transition-opacity duration-700"
            style={{ backgroundImage: `url(${cachedBase64 || currentImage.fullUrl})` }}
          />
          <div className="fixed inset-0 z-[-9] bg-black/20" />
          <div className="fixed bottom-4 right-4 z-[-9] rounded-full bg-black/30 px-3 py-1.5 text-xs text-white/80 shadow-sm backdrop-blur-md">
            Photo by {currentImage.author} / Unsplash
          </div>
        </>
      )
    }

    if (wallpaper.mode === 'local') {
      if (localImageUrl) {
        return (
          <>
            <div
              className="fixed inset-0 z-[-10] bg-cover bg-center transition-opacity duration-700"
              style={{ backgroundImage: `url(${localImageUrl})` }}
            />
            <div className="fixed inset-0 z-[-9] bg-black/20" />
          </>
        )
      }
      return (
        <div className="fixed inset-0 z-[-10] flex items-center justify-center bg-zinc-900 text-white/20">
          No Image Selected
        </div>
      )
    }

    if (wallpaper.mode === 'preset') {
      switch (wallpaper.presetId) {
        case 'mesh-dark':
          return (
            <div className="fixed inset-0 z-[-10] bg-[#0f172a]">
              <div className="absolute left-[-10%] top-[-20%] h-[70%] w-[70%] animate-blob rounded-full bg-indigo-900/40 blur-[120px]" />
              <div className="animation-delay-2000 absolute bottom-[-20%] right-[-10%] h-[70%] w-[70%] animate-blob rounded-full bg-purple-900/30 blur-[120px]" />
              <div className="absolute inset-0 bg-[url('https://grainy-gradients.vercel.app/noise.svg')] opacity-20 mix-blend-overlay"></div>
            </div>
          )
        case 'gradient-blue':
          return <div className="fixed inset-0 z-[-10] bg-gradient-to-br from-cyan-500 to-blue-600" />
        case 'gradient-purple':
          return <div className="fixed inset-0 z-[-10] bg-gradient-to-br from-purple-500 to-indigo-600" />
        case 'solid-gray':
          return <div className="fixed inset-0 z-[-10] bg-zinc-100" />
        case 'mesh-light':
        default:
          return (
            <div className="fixed inset-0 z-[-10] bg-[#f0f4f8]">
              <div className="absolute left-[-10%] top-[-20%] h-[70%] w-[70%] animate-blob rounded-full bg-[#ffdede] opacity-60 blur-[120px] mix-blend-multiply" />
              <div className="animation-delay-2000 absolute right-[-20%] top-[10%] h-[60%] w-[60%] animate-blob rounded-full bg-[#e0f2fe] opacity-70 blur-[120px] mix-blend-multiply" />
              <div className="animation-delay-4000 absolute bottom-[-20%] left-[20%] h-[60%] w-[60%] animate-blob rounded-full bg-[#fae8ff] opacity-60 blur-[120px] mix-blend-multiply" />
              <div className="absolute inset-0 bg-[url('https://grainy-gradients.vercel.app/noise.svg')] opacity-30 mix-blend-overlay"></div>
            </div>
          )
      }
    }

    return null
  }

  let isDarkBg = false
  if (wallpaper.mode === 'bing' || wallpaper.mode === 'unsplash' || wallpaper.mode === 'local') {
    isDarkBg = true
  } else {
    const currentPreset = AVAILABLE_PRESETS.find((preset) => preset.id === wallpaper.presetId)
    isDarkBg = currentPreset ? currentPreset.isDark : false
  }

  if (!hasHydrated) {
    return <div className="min-h-screen bg-zinc-50 transition-colors dark:bg-zinc-900" />
  }

  return (
    <div
      className={clsx(
        'relative min-h-screen overflow-x-hidden font-sans transition-colors duration-500 selection:bg-indigo-500/20',
        isDarkBg ? 'dark text-zinc-100' : 'text-zinc-800',
      )}
    >
      {renderBackground()}

      <SettingsPanel />
      <AddShortcutModal />
      <ContextMenu />
      <ShortcutFolderPanel />
      <PageIndicator />
      <DeletePageDialog />

      {draggingShortcutData && activeFolderExtractPreview?.mode === 'valid' && (
        <div
          className="pointer-events-none fixed z-[110]"
          style={{
            left: activeFolderExtractPreview.rect.left,
            top: activeFolderExtractPreview.rect.top,
            width: activeFolderExtractPreview.rect.width,
            height: activeFolderExtractPreview.rect.height,
          }}
        >
          <div className="absolute inset-0 rounded-[1.7rem] border border-dashed border-indigo-400/80 bg-white/18 shadow-[0_20px_36px_rgba(99,102,241,0.22)] backdrop-blur-lg dark:bg-indigo-500/10" />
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
              labelContainerClassName="bg-white/80 dark:bg-black/45"
              labelMaxWidthClassName="max-w-[72px]"
              interactive={false}
              active
            />
          </div>
        </div>
      )}

      {draggingShortcutData && activeFolderExtractPreview?.mode === 'invalid' && (
        <div
          className="pointer-events-none fixed z-[110]"
          style={{ left: activeFolderExtractPreview.left, top: activeFolderExtractPreview.top }}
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
                labelContainerClassName="bg-white/72 dark:bg-black/40"
                labelMaxWidthClassName="max-w-[72px]"
                interactive={false}
              />
            </div>
            <div className="absolute -right-1.5 -top-1.5 flex h-6 w-6 items-center justify-center rounded-full border border-white/35 bg-rose-500 text-white shadow-[0_12px_24px_rgba(244,63,94,0.35)]">
              <X size={14} strokeWidth={3} />
            </div>
          </div>
        </div>
      )}

      <header className="pointer-events-none sticky top-0 z-40 flex items-center justify-between px-8 py-6">
        <div className="pointer-events-auto flex items-center space-x-2 opacity-60 transition-opacity hover:opacity-100" />

        <div className="pointer-events-auto flex items-center gap-4">
          {isEditMode && (
            <>
              <button
                onClick={() => setIsAddMenuOpen(!isAddMenuOpen)}
                className="flex items-center gap-2 rounded-full border border-indigo-400/20 bg-indigo-500 px-4 py-2 text-white shadow-lg shadow-indigo-500/30 transition-all active:scale-95 hover:bg-indigo-400"
              >
                <Plus size={18} strokeWidth={2.5} />
                <span className="text-sm font-semibold tracking-wide">添加</span>
              </button>

              {isAddMenuOpen && <AddWidgetMenu onClose={() => setIsAddMenuOpen(false)} />}
            </>
          )}

          <div className="flex items-center gap-2 rounded-full border border-white/40 bg-white/60 p-1 shadow-md backdrop-blur-xl dark:border-white/10 dark:bg-black/40">
            <button
              onClick={toggleEditMode}
              className={clsx(
                'rounded-full p-2.5 transition-all active:scale-95',
                isEditMode
                  ? 'bg-white text-indigo-600 shadow-sm'
                  : 'text-zinc-700 hover:bg-black/5 dark:text-zinc-200 dark:hover:bg-white/10',
              )}
              title={isEditMode ? 'Done' : 'Edit Layout'}
            >
              {isEditMode ? <Check size={18} strokeWidth={3} /> : <Edit2 size={18} />}
            </button>

            <button
              onClick={toggleSettings}
              className="rounded-full p-2.5 text-zinc-700 transition-all active:scale-95 hover:bg-black/5 dark:text-zinc-200 dark:hover:bg-white/10"
              title="Settings"
            >
              <Settings size={18} />
            </button>
          </div>
        </div>
      </header>

      <main
        className={clsx(
          'container relative mx-auto max-w-[1600px] px-8 py-12 transition-all',
          draggingFolderShortcut &&
            (activeFolderExtractPreview?.mode === 'invalid'
              ? 'rounded-[2.5rem] ring-2 ring-dashed ring-rose-300/75 ring-offset-4 ring-offset-transparent'
              : 'rounded-[2.5rem] ring-2 ring-dashed ring-indigo-400/70 ring-offset-4 ring-offset-transparent'),
        )}
        onDragOver={handleFolderShortcutDragOver}
        onDrop={handleFolderShortcutDrop}
      >
        <GridWrapper />
      </main>
    </div>
  )
}

export default App
