import { Settings, Check, Edit2, Plus } from 'lucide-react';
import { useState, useEffect } from 'react';
import { GridWrapper } from './layout/GridWrapper';
import { useLayoutStore, AVAILABLE_PRESETS } from './store/layoutStore';
import { UNSPLASH_IMAGES } from './config/wallpapers';
import { SettingsPanel } from './components/SettingsPanel';
import { AddWidgetMenu } from './components/AddWidgetMenu';
import { ContextMenu } from './components/ContextMenu';
import { AddShortcutModal } from './components/AddShortcutModal';
import { PageIndicator } from './components/PageIndicator';
import { DeletePageDialog } from './components/DeletePageDialog';
import { getImage } from './utils/imageStorage';
import clsx from 'clsx';

function App() {
    const { isEditMode, toggleEditMode, toggleSettings, wallpaper, bingCache, fetchBingWallpaper, hasHydrated, toggleAddShortcut, setPendingShortcutData, getCachedUnsplashBase64, cacheUnsplashImage } = useLayoutStore();
    const [isAddMenuOpen, setIsAddMenuOpen] = useState(false);
    const [localImageUrl, setLocalImageUrl] = useState<string | null>(null);

    // Hydration Lock - Prevent FOUC
    const [isReady, setIsReady] = useState(false);
    useEffect(() => {
        if (hasHydrated) {
            setIsReady(true);
        }
    }, [hasHydrated]);

    // Check for pending shortcut from context menu
    useEffect(() => {
        if (!hasHydrated) return;

        const checkPendingShortcut = async () => {
            try {
                const result = await chrome.storage.local.get('pendingShortcut');
                const pending = result.pendingShortcut as { url: string; title: string } | undefined;
                if (pending) {
                    // Set the pending data for the modal
                    setPendingShortcutData({ url: pending.url, title: pending.title });
                    // Open the modal
                    toggleAddShortcut();
                    // Clear the pending data
                    await chrome.storage.local.remove('pendingShortcut');
                }
            } catch (e) {
                // chrome.storage might not be available in dev mode
                console.log('Chrome storage not available');
            }
        };

        checkPendingShortcut();
    }, [hasHydrated, toggleAddShortcut, setPendingShortcutData]);

    // Effect to fetch Bing wallpaper
    useEffect(() => {
        if (wallpaper.mode === 'bing') {
            fetchBingWallpaper();
        }
    }, [wallpaper.mode, fetchBingWallpaper]);

    // Effect to load local image from IDB
    useEffect(() => {
        if (wallpaper.mode === 'local') {
            const loadLocal = async () => {
                try {
                    const blob = await getImage('local-wallpaper');
                    if (blob) {
                        const url = URL.createObjectURL(blob);
                        setLocalImageUrl(url);
                        return () => URL.revokeObjectURL(url);
                    } else {
                        setLocalImageUrl(null);
                    }
                } catch (e) {
                    console.error('Failed to load local wallpaper', e);
                }
            };
            loadLocal();
        }
    }, [wallpaper.mode, wallpaper.localTimestamp]); // Re-run when timestamp updates

    // Effect to cache current Unsplash image
    useEffect(() => {
        if (wallpaper.mode === 'unsplash' && wallpaper.unsplashId) {
            cacheUnsplashImage(wallpaper.unsplashId);
        }
    }, [wallpaper.mode, wallpaper.unsplashId, cacheUnsplashImage]);

    // Render background based on wallpaper config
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
                        <div className="fixed bottom-4 right-4 z-[-9] text-white/80 text-xs bg-black/30 px-3 py-1.5 rounded-full backdrop-blur-md shadow-sm">
                            {currentBing.copyright}
                        </div>
                    </>
                );
            }
            return <div className="fixed inset-0 z-[-10] bg-black" />;
        }

        if (wallpaper.mode === 'unsplash') {
            const currentImg = UNSPLASH_IMAGES.find(img => img.id === wallpaper.unsplashId) || UNSPLASH_IMAGES[0];
            const cachedBase64 = getCachedUnsplashBase64(currentImg.id);
            return (
                <>
                    <div
                        className="fixed inset-0 z-[-10] bg-cover bg-center transition-opacity duration-700"
                        style={{ backgroundImage: `url(${cachedBase64 || currentImg.fullUrl})` }}
                    />
                    <div className="fixed inset-0 z-[-9] bg-black/20" />
                    {/* Credit Author */}
                    <div className="fixed bottom-4 right-4 z-[-9] text-white/80 text-xs bg-black/30 px-3 py-1.5 rounded-full backdrop-blur-md shadow-sm">
                        Photo by {currentImg.author} / Unsplash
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
            return <div className="fixed inset-0 z-[-10] bg-zinc-900 flex items-center justify-center text-white/20">No Image Selected</div>;
        }

        if (wallpaper.mode === 'preset') {
            switch (wallpaper.presetId) {
                case 'mesh-dark':
                    return (
                        <div className="fixed inset-0 z-[-10] bg-[#0f172a]">
                            <div className="absolute top-[-20%] left-[-10%] w-[70%] h-[70%] rounded-full bg-indigo-900/40 blur-[120px] animate-blob" />
                            <div className="absolute bottom-[-20%] right-[-10%] w-[70%] h-[70%] rounded-full bg-purple-900/30 blur-[120px] animate-blob animation-delay-2000" />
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
                            <div className="absolute top-[-20%] left-[-10%] w-[70%] h-[70%] rounded-full bg-[#ffdede] blur-[120px] opacity-60 mix-blend-multiply animate-blob" />
                            <div className="absolute top-[10%] right-[-20%] w-[60%] h-[60%] rounded-full bg-[#e0f2fe] blur-[120px] opacity-70 mix-blend-multiply animate-blob animation-delay-2000" />
                            <div className="absolute bottom-[-20%] left-[20%] w-[60%] h-[60%] rounded-full bg-[#fae8ff] blur-[120px] opacity-60 mix-blend-multiply animate-blob animation-delay-4000" />
                            <div className="absolute inset-0 bg-[url('https://grainy-gradients.vercel.app/noise.svg')] opacity-30 mix-blend-overlay"></div>
                        </div>
                    );
            }
        }
        return null;
    };

    // Determine theme
    let isDarkBg = false;
    if (wallpaper.mode === 'bing' || wallpaper.mode === 'unsplash' || wallpaper.mode === 'local') {
        isDarkBg = true; // Always dark mode (white text) for images
    } else {
        const currentPreset = AVAILABLE_PRESETS.find(w => w.id === wallpaper.presetId);
        isDarkBg = currentPreset ? currentPreset.isDark : false;
    }

    // Show nothing or loader until hydrated
    if (!isReady) {
        return <div className="min-h-screen bg-zinc-50 dark:bg-zinc-900 transition-colors" />;
    }

    return (
        <div className={clsx(
            "min-h-screen overflow-x-hidden relative selection:bg-indigo-500/20 font-sans transition-colors duration-500",
            isDarkBg ? "dark text-zinc-100" : "text-zinc-800"
        )}>
            {renderBackground()}

            <SettingsPanel />
            <AddShortcutModal />
            <ContextMenu />
            <PageIndicator />
            <DeletePageDialog />

            {/* Header / Toolbar - Floating & Clean */}
            <header className="sticky top-0 z-40 flex items-center justify-between px-8 py-6 pointer-events-none">
                <div className="pointer-events-auto flex items-center space-x-2 opacity-60 hover:opacity-100 transition-opacity">
                    {/* Logo area intentionally left minimal */}
                </div>

                <div className="pointer-events-auto flex items-center gap-4">

                    {/* Add Widget Button & Menu */}
                    {isEditMode && (
                        <>
                            <button
                                onClick={() => setIsAddMenuOpen(!isAddMenuOpen)}
                                className="flex items-center gap-2 px-4 py-2 bg-indigo-500 hover:bg-indigo-400 text-white rounded-full shadow-lg shadow-indigo-500/30 transition-all active:scale-95 border border-indigo-400/20"
                            >
                                <Plus size={18} strokeWidth={2.5} />
                                <span className="text-sm font-semibold tracking-wide">添加</span>
                            </button>

                            {isAddMenuOpen && (
                                <AddWidgetMenu onClose={() => setIsAddMenuOpen(false)} />
                            )}
                        </>
                    )}

                    {/* Action Buttons Group - Improved Visibility */}
                    <div className="flex items-center gap-2 bg-white/60 dark:bg-black/40 backdrop-blur-xl p-1 rounded-full border border-white/40 dark:border-white/10 shadow-md">
                        {/* Edit Mode Toggle */}
                        <button
                            onClick={toggleEditMode}
                            className={clsx(
                                "p-2.5 rounded-full transition-all active:scale-95",
                                isEditMode
                                    ? "bg-white text-indigo-600 shadow-sm"
                                    : "hover:bg-black/5 dark:hover:bg-white/10 text-zinc-700 dark:text-zinc-200"
                            )}
                            title={isEditMode ? "Done" : "Edit Layout"}
                        >
                            {isEditMode ? <Check size={18} strokeWidth={3} /> : <Edit2 size={18} />}
                        </button>

                        {/* Settings Button */}
                        <button
                            onClick={toggleSettings}
                            className="p-2.5 rounded-full hover:bg-black/5 dark:hover:bg-white/10 text-zinc-700 dark:text-zinc-200 transition-all active:scale-95"
                            title="Settings"
                        >
                            <Settings size={18} />
                        </button>
                    </div>
                </div>
            </header>

            {/* Main Grid */}
            <main className="container mx-auto px-8 py-12 max-w-[1600px]">
                <GridWrapper />
            </main>
        </div>
    );
}

export default App;
