import { useEffect, useState, useRef } from 'react';
import { useLayoutStore } from '../store/layoutStore';
import { Globe, Clock, Search, Cloud, Plus, Settings, ChevronRight, ChevronLeft, ExternalLink, Edit2, Trash2 } from 'lucide-react';

export function ContextMenu() {
    const {
        addItem,
        removeItem,
        toggleSettings,
        toggleAddShortcut,
        contextMenuTargetId,
        setContextMenuTargetId,
        setEditingWidgetId,
        getVisibleLayout,
        general,
        wallpaper,
        setPendingAddPosition,
        nextBingWallpaper,
        prevBingWallpaper,
        nextUnsplashWallpaper,
        prevUnsplashWallpaper,
    } = useLayoutStore();

    const [visible, setVisible] = useState(false);
    const [position, setPosition] = useState({ x: 0, y: 0 });
    const menuRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const handleContextMenu = (e: MouseEvent) => {
            const target = e.target as HTMLElement;

            // Don't show custom context menu in these cases:
            // 1. Inside input/textarea (allow paste)
            // 2. Inside dialogs (settings, add shortcut modal, delete page dialog)
            // 3. Inside elements with data-no-context-menu attribute
            const isInput = target.tagName === 'INPUT' || target.tagName === 'TEXTAREA';
            const isInDialog = target.closest('[role="dialog"]') ||
                target.closest('.fixed.inset-0') || // Modals use this pattern
                target.closest('[data-no-context-menu]');

            if (isInput || isInDialog) {
                // Let the browser handle the default context menu
                return;
            }

            e.preventDefault();
            setVisible(true);
            const x = Math.min(e.clientX, window.innerWidth - 220);
            const y = Math.min(e.clientY, window.innerHeight - 200);
            setPosition({ x, y });

            const widgetEl = target.closest('.react-grid-item');
            if (!widgetEl) {
                setContextMenuTargetId(null);
            }
        };

        const handleClick = (e: MouseEvent) => {
            if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
                setVisible(false);
                setContextMenuTargetId(null); // Reset target on close
                setPendingAddPosition(null); // Clear pending position
            }
        };

        document.addEventListener('contextmenu', handleContextMenu);
        document.addEventListener('click', handleClick);
        document.addEventListener('scroll', () => setVisible(false));

        return () => {
            document.removeEventListener('contextmenu', handleContextMenu);
            document.removeEventListener('click', handleClick);
            document.removeEventListener('scroll', () => setVisible(false));
        };
    }, [setContextMenuTargetId, setPendingAddPosition]);

    // Helper to calculate grid position from screen coordinates
    const calculateGridPos = (clientX: number, clientY: number): { x: number, y: number } => {
        const layoutEl = document.querySelector('.layout');
        if (!layoutEl) return { x: 0, y: 0 }; // Default to 0,0 if layout not found

        const rect = layoutEl.getBoundingClientRect();
        const gridWidth = rect.width;
        const gridLeft = rect.left;
        const gridTop = rect.top;

        // Constants from GridWrapper (must match for accurate calculation)
        const cols = 12;
        const margin = 20;  // Match GridWrapper margin={[20, 20]}
        const rowHeight = 70;  // Match GridWrapper rowHeight={70}

        const colWidth = (gridWidth - (cols + 1) * margin) / cols;

        // Relative click position within the grid container
        const relativeX = clientX - gridLeft;
        const relativeY = clientY - gridTop;

        // Calculate grid x, y
        let x = Math.floor((relativeX - margin / 2) / (colWidth + margin));
        let y = Math.floor((relativeY - margin / 2) / (rowHeight + margin));

        // Clamp to valid grid boundaries
        x = Math.max(0, Math.min(x, cols - 1));
        y = Math.max(0, y);

        return { x, y };
    };

    const handleAddWidget = (type: string, w: number, h: number, minW: number, minH: number) => {
        const id = `${type}-${Date.now()}`;
        // Widgets should be placed at the right-clicked position
        const { x, y } = calculateGridPos(position.x, position.y);

        addItem({
            i: id,
            x,
            y,
            w,
            h,
            minW,
            minH,
            type,
        });
        setVisible(false);
    };

    const handleAddShortcutMenuItem = () => {
        const { x, y } = calculateGridPos(position.x, position.y);
        setPendingAddPosition({ x, y }); // Store where the shortcut should be added
        toggleAddShortcut(); // Open the modal
        setVisible(false); // Close the context menu
    }

    // Widget Actions
    const targetItem = contextMenuTargetId ? getVisibleLayout().find((i: any) => i.i === contextMenuTargetId) : null;

    const handleOpen = () => {
        if (targetItem?.type === 'shortcut' && targetItem.data?.url) {
            window.open(targetItem.data.url, general.openInNewTab ? '_blank' : '_self');
        }
        setVisible(false);
    };

    const handleEdit = () => {
        if (targetItem?.type === 'shortcut') {
            setEditingWidgetId(targetItem.i);
            toggleAddShortcut(); // Reuse modal for editing
        }
        setVisible(false);
    };

    const handleDelete = () => {
        if (targetItem) {
            removeItem(targetItem.i);
        }
        setVisible(false);
    };

    if (!visible) return null;

    // ----------------------------------------------------------------
    // Render: Widget Context Menu (when right-clicking an existing widget)
    // ----------------------------------------------------------------
    if (targetItem) {
        return (
            <div
                ref={menuRef}
                className="fixed z-[9999] w-48 bg-white/90 dark:bg-zinc-900/90 backdrop-blur-xl border border-black/5 dark:border-white/10 rounded-xl shadow-2xl py-1.5 animate-in fade-in zoom-in-95 duration-100 origin-top-left"
                style={{ top: position.y, left: position.x }}
            >
                {targetItem.type === 'shortcut' && (
                    <>
                        <button onClick={handleOpen} className="w-full px-3 py-2 text-left flex items-center gap-3 hover:bg-indigo-500 hover:text-white text-zinc-700 dark:text-zinc-200 text-sm transition-colors group">
                            <ExternalLink size={16} className="text-zinc-400 dark:text-zinc-500 group-hover:text-white/80" />
                            <span>打开</span>
                        </button>
                        <button onClick={handleEdit} className="w-full px-3 py-2 text-left flex items-center gap-3 hover:bg-indigo-500 hover:text-white text-zinc-700 dark:text-zinc-200 text-sm transition-colors group">
                            <Edit2 size={16} className="text-zinc-400 dark:text-zinc-500 group-hover:text-white/80" />
                            <span>编辑</span>
                        </button>
                        <div className="my-1.5 h-px bg-zinc-200 dark:bg-white/10 mx-2" />
                    </>
                )}

                <button onClick={handleDelete} className="w-full px-3 py-2 text-left flex items-center gap-3 hover:bg-red-500 hover:text-white text-red-500 text-sm transition-colors group">
                    <Trash2 size={16} className="group-hover:text-white/80" />
                    <span>删除</span>
                </button>
            </div>
        );
    }

    // ----------------------------------------------------------------
    // Render: Global Context Menu (when right-clicking on blank space)
    // ----------------------------------------------------------------
    return (
        <div
            ref={menuRef}
            className="fixed z-[9999] w-56 bg-white/90 dark:bg-zinc-900/90 backdrop-blur-xl border border-black/5 dark:border-white/10 rounded-xl shadow-2xl py-1.5 animate-in fade-in zoom-in-95 duration-100 origin-top-left"
            style={{ top: position.y, left: position.x }}
        >
            <button
                onClick={handleAddShortcutMenuItem}
                className="w-full px-3 py-2 text-left flex items-center gap-3 hover:bg-indigo-500 hover:text-white text-zinc-700 dark:text-zinc-200 text-sm transition-colors group"
            >
                <Globe size={16} className="text-zinc-400 dark:text-zinc-500 group-hover:text-white/80" />
                <span>添加网页快捷方式</span>
            </button>

            <div className="relative group/submenu w-full">
                <button
                    className="w-full px-3 py-2 text-left flex items-center justify-between hover:bg-indigo-500 hover:text-white text-zinc-700 dark:text-zinc-200 text-sm transition-colors group"
                >
                    <div className="flex items-center gap-3">
                        <Plus size={16} className="text-zinc-400 dark:text-zinc-500 group-hover:text-white/80" />
                        <span>添加组件</span>
                    </div>
                    <ChevronRight size={14} className="opacity-50" />
                </button>

                {/* Submenu */}
                <div className="absolute left-full top-0 ml-1 w-48 bg-white/90 dark:bg-zinc-900/90 backdrop-blur-xl border border-black/5 dark:border-white/10 rounded-xl shadow-xl py-1.5 hidden group-hover/submenu:block animate-in fade-in slide-in-from-left-2 duration-100">
                    <button
                        onClick={() => handleAddWidget('clock', 2, 2, 2, 2)}
                        className="w-full px-3 py-2 text-left flex items-center gap-3 hover:bg-indigo-500 hover:text-white text-zinc-700 dark:text-zinc-200 text-sm transition-colors group"
                    >
                        <Clock size={16} className="text-blue-500 group-hover:text-white/80" />
                        <span>时钟</span>
                    </button>
                    <button
                        onClick={() => handleAddWidget('search', 4, 1, 4, 1)}
                        className="w-full px-3 py-2 text-left flex items-center gap-3 hover:bg-indigo-500 hover:text-white text-zinc-700 dark:text-zinc-200 text-sm transition-colors group"
                    >
                        <Search size={16} className="text-purple-500 group-hover:text-white/80" />
                        <span>搜索栏</span>
                    </button>
                    <button
                        onClick={() => handleAddWidget('weather', 2, 2, 2, 2)}
                        className="w-full px-3 py-2 text-left flex items-center gap-3 hover:bg-indigo-500 hover:text-white text-zinc-700 dark:text-zinc-200 text-sm transition-colors group"
                    >
                        <Cloud size={16} className="text-orange-500 group-hover:text-white/80" />
                        <span>天气</span>
                    </button>
                </div>
            </div>

            <div className="my-1.5 h-px bg-zinc-200 dark:bg-white/10 mx-2" />

            {/* Wallpaper Controls - Bing & Unsplash */}
            {(wallpaper.mode === 'bing' || wallpaper.mode === 'unsplash') && (
                <>
                    <button
                        onClick={() => {
                            if (wallpaper.mode === 'bing') prevBingWallpaper();
                            if (wallpaper.mode === 'unsplash') prevUnsplashWallpaper();
                        }}
                        className="w-full px-3 py-2 text-left flex items-center gap-3 hover:bg-indigo-500 hover:text-white text-zinc-700 dark:text-zinc-200 text-sm transition-colors group"
                    >
                        <ChevronLeft size={16} className="text-zinc-400 dark:text-zinc-500 group-hover:text-white/80" />
                        <span>上一张壁纸</span>
                    </button>
                    <button
                        onClick={() => {
                            if (wallpaper.mode === 'bing') nextBingWallpaper();
                            if (wallpaper.mode === 'unsplash') nextUnsplashWallpaper();
                        }}
                        className="w-full px-3 py-2 text-left flex items-center gap-3 hover:bg-indigo-500 hover:text-white text-zinc-700 dark:text-zinc-200 text-sm transition-colors group"
                    >
                        <ChevronRight size={16} className="text-zinc-400 dark:text-zinc-500 group-hover:text-white/80" />
                        <span>下一张壁纸</span>
                    </button>
                    <div className="my-1.5 h-px bg-zinc-200 dark:bg-white/10 mx-2" />
                </>
            )}

            <button
                onClick={() => {
                    toggleSettings();
                    setVisible(false);
                }}
                className="w-full px-3 py-2 text-left flex items-center gap-3 hover:bg-indigo-500 hover:text-white text-zinc-700 dark:text-zinc-200 text-sm transition-colors group"
            >
                <Settings size={16} className="text-zinc-400 dark:text-zinc-500 group-hover:text-white/80" />
                <span>设置</span>
            </button>
        </div>
    );
}
