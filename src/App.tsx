import { Settings, Check, Edit2, Plus } from 'lucide-react';
import { useState, useEffect, type DragEvent } from 'react';
import clsx from 'clsx';
import { GridWrapper } from './layout/GridWrapper';
import { useLayoutStore, AVAILABLE_PRESETS } from './store/layoutStore';
import { UNSPLASH_IMAGES } from './config/wallpapers';
import { SettingsPanel } from './components/SettingsPanel';
import { AddWidgetMenu } from './components/AddWidgetMenu';
import { ContextMenu } from './components/ContextMenu';
import { AddShortcutModal } from './components/AddShortcutModal';
import { ShortcutFolderPanel } from './components/ShortcutFolderPanel';
import { PageIndicator } from './components/PageIndicator';
import { DeletePageDialog } from './components/DeletePageDialog';
import { getImage } from './utils/imageStorage';
import { getGridPositionFromClientPoint } from './utils/gridPosition';

function isPointOverExistingWidget(clientX: number, clientY: number): boolean {
  const widgetElements = Array.from(
    document.querySelectorAll<HTMLElement>('.layout .react-grid-item'),
  );

  return widgetElements.some((element) => {
    const rect = element.getBoundingClientRect();
    return (
      clientX >= rect.left &&
      clientX <= rect.right &&
      clientY >= rect.top &&
      clientY <= rect.bottom
    );
  });
}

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
  } = useLayoutStore();
  const [isAddMenuOpen, setIsAddMenuOpen] = useState(false);
  const [localImageUrl, setLocalImageUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!hasHydrated) return;

    const checkPendingShortcut = async () => {
      try {
        const result = await chrome.storage.local.get('pendingShortcut');
        const pending = result.pendingShortcut as { url: string; title: string } | undefined;
        if (pending) {
          setPendingShortcutData({ url: pending.url, title: pending.title });
          toggleAddShortcut();
          await chrome.storage.local.remove('pendingShortcut');
        }
      } catch {
        console.log('Chrome storage not available');
      }
    };

    checkPendingShortcut();
  }, [hasHydrated, toggleAddShortcut, setPendingShortcutData]);

  useEffect(() => {
    if (wallpaper.mode === 'bing') {
      fetchBingWallpaper();
    }
  }, [wallpaper.mode, fetchBingWallpaper]);

  useEffect(() => {
    if (wallpaper.mode !== 'local') {
      return;
    }

    let active = true;
    let nextObjectUrl: string | null = null;

    const loadLocalImage = async () => {
      try {
        const blob = await getImage('local-wallpaper');
        if (!active) return;

        if (!blob) {
          setLocalImageUrl(null);
          return;
        }

        nextObjectUrl = URL.createObjectURL(blob);
        setLocalImageUrl((previousUrl) => {
          if (previousUrl) {
            URL.revokeObjectURL(previousUrl);
          }
          return nextObjectUrl;
        });
      } catch (error) {
        console.error('Failed to load local wallpaper', error);
      }
    };

    loadLocalImage();

    return () => {
      active = false;
      if (nextObjectUrl) {
        URL.revokeObjectURL(nextObjectUrl);
      }
    };
  }, [wallpaper.mode, wallpaper.localTimestamp]);

  useEffect(() => {
    if (wallpaper.mode === 'unsplash' && wallpaper.unsplashId) {
      cacheUnsplashImage(wallpaper.unsplashId);
    }
  }, [wallpaper.mode, wallpaper.unsplashId, cacheUnsplashImage]);

  const handleFolderShortcutDragOver = (event: DragEvent<HTMLElement>) => {
    if (!draggingFolderShortcut) return;

    if (isPointOverExistingWidget(event.clientX, event.clientY)) {
      event.dataTransfer.dropEffect = 'none';
      return;
    }

    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
  };

  const handleFolderShortcutDrop = (event: DragEvent<HTMLElement>) => {
    if (!draggingFolderShortcut) return;

    event.preventDefault();
    if (isPointOverExistingWidget(event.clientX, event.clientY)) {
      return;
    }

    const position = getGridPositionFromClientPoint(event.clientX, event.clientY);
    extractShortcutFromFolder(
      draggingFolderShortcut.folderId,
      draggingFolderShortcut.shortcutId,
      position,
    );
    setDraggingFolderShortcut(null);
  };

  const renderBackground = () => {
    if (wallpaper.mode === 'bing') {
      const currentBing = bingCache[wallpaper.bingIndex || 0] || bingCache[0];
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
        );
      }
      return <div className="fixed inset-0 z-[-10] bg-black" />;
    }

    if (wallpaper.mode === 'unsplash') {
      const currentImage =
        UNSPLASH_IMAGES.find((image) => image.id === wallpaper.unsplashId) || UNSPLASH_IMAGES[0];
      const cachedBase64 = getCachedUnsplashBase64(currentImage.id);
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
      );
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
        );
      }
      return (
        <div className="fixed inset-0 z-[-10] flex items-center justify-center bg-zinc-900 text-white/20">
          No Image Selected
        </div>
      );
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
          );
        case 'gradient-blue':
          return <div className="fixed inset-0 z-[-10] bg-gradient-to-br from-cyan-500 to-blue-600" />;
        case 'gradient-purple':
          return <div className="fixed inset-0 z-[-10] bg-gradient-to-br from-purple-500 to-indigo-600" />;
        case 'solid-gray':
          return <div className="fixed inset-0 z-[-10] bg-zinc-100" />;
        case 'mesh-light':
        default:
          return (
            <div className="fixed inset-0 z-[-10] bg-[#f0f4f8]">
              <div className="absolute left-[-10%] top-[-20%] h-[70%] w-[70%] animate-blob rounded-full bg-[#ffdede] opacity-60 blur-[120px] mix-blend-multiply" />
              <div className="animation-delay-2000 absolute right-[-20%] top-[10%] h-[60%] w-[60%] animate-blob rounded-full bg-[#e0f2fe] opacity-70 blur-[120px] mix-blend-multiply" />
              <div className="animation-delay-4000 absolute bottom-[-20%] left-[20%] h-[60%] w-[60%] animate-blob rounded-full bg-[#fae8ff] opacity-60 blur-[120px] mix-blend-multiply" />
              <div className="absolute inset-0 bg-[url('https://grainy-gradients.vercel.app/noise.svg')] opacity-30 mix-blend-overlay"></div>
            </div>
          );
      }
    }

    return null;
  };

  let isDarkBg = false;
  if (wallpaper.mode === 'bing' || wallpaper.mode === 'unsplash' || wallpaper.mode === 'local') {
    isDarkBg = true;
  } else {
    const currentPreset = AVAILABLE_PRESETS.find((preset) => preset.id === wallpaper.presetId);
    isDarkBg = currentPreset ? currentPreset.isDark : false;
  }

  if (!hasHydrated) {
    return <div className="min-h-screen bg-zinc-50 transition-colors dark:bg-zinc-900" />;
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
          'container mx-auto max-w-[1600px] px-8 py-12 transition-all',
          draggingFolderShortcut && 'rounded-[2.5rem] ring-2 ring-dashed ring-indigo-400/70 ring-offset-4 ring-offset-transparent',
        )}
        onDragOver={handleFolderShortcutDragOver}
        onDrop={handleFolderShortcutDrop}
      >
        <GridWrapper />
      </main>
    </div>
  );
}

export default App;
