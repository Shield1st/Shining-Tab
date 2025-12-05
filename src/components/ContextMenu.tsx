import { useEffect, useState, useRef } from 'react';
import { useLayoutStore } from '../store/layoutStore';
import { Globe, Clock, Search, Cloud, Plus, Settings, ChevronRight, ChevronLeft, ExternalLink, Edit2, Trash2, LayoutTemplate } from 'lucide-react';

// Definition of available variants for each widget type
const WIDGET_VARIANTS = {
    clock: [
        { id: 'default', name: '极简数字 (2x2)', w: 2, h: 2 },
        { id: 'analog', name: '机械表盘 (2x2)', w: 2, h: 2 },
        { id: 'wide', name: '流光数字 (4x2)', w: 4, h: 2 }
    ],
    weather: [
        { id: 'default', name: '默认视图 (2x2)', w: 2, h: 2 },
        { id: 'banner', name: '横幅视图 (2x1)', w: 2, h: 1 },
        { id: 'forecast', name: '详细预报 (3x2)', w: 3, h: 2 }
    ]
};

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
        resizeItem,
        updateItemData
    } = useLayoutStore();

    const [visible, setVisible] = useState(false);
    const [position, setPosition] = useState({ x: 0, y: 0 });
    const menuRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const handleContextMenu = (e: MouseEvent) => {
            const target = e.target as HTMLElement;

            // Don't show custom context menu in these cases:
            const isInput = target.tagName === 'INPUT' || target.tagName === 'TEXTAREA';
            const isInDialog = target.closest('[role="dialog"]') ||
                target.closest('.fixed.inset-0') ||
                target.closest('[data-no-context-menu]');

            if (isInput || isInDialog) {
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

    // Helper to calculate grid position
    const calculateGridPos = (clientX: number, clientY: number): { x: number, y: number } => {
        const layoutEl = document.querySelector('.layout');
        if (!layoutEl) return { x: 0, y: 0 };

        const rect = layoutEl.getBoundingClientRect();
        const gridWidth = rect.width;
        const gridLeft = rect.left;
        const gridTop = rect.top;

        const cols = 12;
        const margin = 20;
        const rowHeight = 70;
        const colWidth = (gridWidth - (cols + 1) * margin) / cols;

        const relativeX = clientX - gridLeft;
        const relativeY = clientY - gridTop;

        let x = Math.floor((relativeX - margin / 2) / (colWidth + margin));
        let y = Math.floor((relativeY - margin / 2) / (rowHeight + margin));

        x = Math.max(0, Math.min(x, cols - 1));
        y = Math.max(0, y);

        return { x, y };
    };

    const handleAddWidget = (type: string, w: number, h: number, minW: number, minH: number) => {
        const id = `${type}-${Date.now()}`;
        const { x, y } = calculateGridPos(position.x, position.y);
        addItem({ i: id, x, y, w, h, minW, minH, type });
        setVisible(false);
    };

    const handleAddShortcutMenuItem = () => {
        const { x, y } = calculateGridPos(position.x, position.y);
        setPendingAddPosition({ x, y });
        toggleAddShortcut();
        setVisible(false);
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
            toggleAddShortcut();
        }
        setVisible(false);
    };

    const handleChangeVariant = (variantId: string, w: number, h: number) => {
        if (targetItem) {
            updateItemData(targetItem.i, { variant: variantId });
            resizeItem(targetItem.i, w, h);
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

    // Removed 'group' class to prevent potential hover conflicts
    const itemClass = "w-[calc(100%-8px)] mx-1 px-3 py-2 text-left flex items-center gap-3 text-zinc-700 dark:text-zinc-200 text-sm transition-all rounded-md hover:bg-indigo-500 hover:text-white";
    const deleteItemClass = "w-[calc(100%-8px)] mx-1 px-3 py-2 text-left flex items-center gap-3 text-red-500 text-sm transition-all rounded-md hover:bg-red-500 hover:text-white";

    // ----------------------------------------------------------------
    // Render: Widget Context Menu
    // ----------------------------------------------------------------
    if (targetItem) {
        const variants = WIDGET_VARIANTS[targetItem.type as keyof typeof WIDGET_VARIANTS];

        return (
            <div
                ref={menuRef}
                className="fixed z-[9999] w-48 bg-white/90 dark:bg-zinc-900/90 backdrop-blur-xl border border-black/5 dark:border-white/10 rounded-xl shadow-2xl py-1.5 animate-in fade-in zoom-in-95 duration-100 origin-top-left"
                style={{ top: position.y, left: position.x }}
            >
                {targetItem.type === 'shortcut' && (
                    <>
                        <button onClick={handleOpen} className={itemClass + " group"}>
                            <ExternalLink size={16} className="text-zinc-400 dark:text-zinc-500 group-hover:text-white/80" />
                            <span>打开</span>
                        </button>
                        <button onClick={handleEdit} className={itemClass + " group"}>
                            <Edit2 size={16} className="text-zinc-400 dark:text-zinc-500 group-hover:text-white/80" />
                            <span>编辑</span>
                        </button>
                        <div className="my-1.5 h-px bg-zinc-200 dark:bg-white/10 mx-2" />
                    </>
                )}

                {/* Appearance Submenu for Clock & Weather */}
                {variants && (
                    <>
                        <div className="relative group/submenu w-full">
                            <button className={itemClass + " justify-between group"}>
                                <div className="flex items-center gap-3">
                                    <LayoutTemplate size={16} className="text-zinc-400 dark:text-zinc-500 group-hover:text-white/80" />
                                    <span>更改外观</span>
                                </div>
                                <ChevronRight size={14} className="opacity-50" />
                            </button>
                            
                            {/* Submenu List */}
                            <div className="absolute left-full top-[-6px] pl-2 w-52 hidden group-hover/submenu:block animate-in fade-in slide-in-from-left-2 duration-100">
                                <div className="bg-white/90 dark:bg-zinc-900/90 backdrop-blur-xl border border-black/5 dark:border-white/10 rounded-xl shadow-xl py-1.5">
                                    {variants.map((v) => (
                                        <button
                                            key={v.id}
                                            onClick={() => handleChangeVariant(v.id, v.w, v.h)}
                                            className={itemClass + " gap-2"}
                                        >
                                            {/* Dot indicator if active */}
                                            <span className={targetItem.data?.variant === v.id || (!targetItem.data?.variant && v.id === 'default') ? "opacity-100" : "opacity-0"}>•</span>
                                            <span>{v.name}</span>
                                        </button>
                                    ))}
                                </div>
                            </div>
                        </div>
                        <div className="my-1.5 h-px bg-zinc-200 dark:bg-white/10 mx-2" />
                    </>
                )}

                <button onClick={handleDelete} className={deleteItemClass + " group"}>
                    <Trash2 size={16} className="group-hover:text-white/80" />
                    <span>删除</span>
                </button>
            </div>
        );
    }

    // ----------------------------------------------------------------
    // Render: Global Context Menu
    // ----------------------------------------------------------------
    return (
        <div
            ref={menuRef}
            className="fixed z-[9999] w-56 bg-white/90 dark:bg-zinc-900/90 backdrop-blur-xl border border-black/5 dark:border-white/10 rounded-xl shadow-2xl py-1.5 animate-in fade-in zoom-in-95 duration-100 origin-top-left"
            style={{ top: position.y, left: position.x }}
        >
            <button
                onClick={handleAddShortcutMenuItem}
                className={itemClass + " group"}
            >
                <Globe size={16} className="text-zinc-400 dark:text-zinc-500 group-hover:text-white/80" />
                <span>添加网页快捷方式</span>
            </button>

            <div className="relative group/submenu w-full">
                <button className={itemClass + " justify-between group"}>
                    <div className="flex items-center gap-3">
                        <Plus size={16} className="text-zinc-400 dark:text-zinc-500 group-hover:text-white/80" />
                        <span>添加组件</span>
                    </div>
                    <ChevronRight size={14} className="opacity-50" />
                </button>

                {/* Submenu */}
                <div className="absolute left-full top-[-6px] pl-2 w-52 hidden group-hover/submenu:block animate-in fade-in slide-in-from-left-2 duration-100">
                    <div className="bg-white/90 dark:bg-zinc-900/90 backdrop-blur-xl border border-black/5 dark:border-white/10 rounded-xl shadow-xl py-1.5">
                        <button
                            onClick={() => handleAddWidget('clock', 2, 2, 2, 2)}
                            className={itemClass + " group"}
                        >
                            <Clock size={16} className="text-blue-500 group-hover:text-white/80" />
                            <span>时钟</span>
                        </button>
                        <button
                            onClick={() => handleAddWidget('search', 4, 1, 4, 1)}
                            className={itemClass + " group"}
                        >
                            <Search size={16} className="text-purple-500 group-hover:text-white/80" />
                            <span>搜索栏</span>
                        </button>
                        <button
                            onClick={() => handleAddWidget('weather', 2, 2, 2, 2)}
                            className={itemClass + " group"}
                        >
                            <Cloud size={16} className="text-orange-500 group-hover:text-white/80" />
                            <span>天气</span>
                        </button>
                    </div>
                </div>
            </div>

            <div className="my-1.5 h-px bg-zinc-200 dark:bg-white/10 mx-2" />

            {/* Wallpaper Controls */}
            {(wallpaper.mode === 'bing' || wallpaper.mode === 'unsplash') && (
                <>
                    <button
                        onClick={() => {
                            if (wallpaper.mode === 'bing') prevBingWallpaper();
                            if (wallpaper.mode === 'unsplash') prevUnsplashWallpaper();
                        }}
                        className={itemClass + " group"}
                    >
                        <ChevronLeft size={16} className="text-zinc-400 dark:text-zinc-500 group-hover:text-white/80" />
                        <span>上一张壁纸</span>
                    </button>
                    <button
                        onClick={() => {
                            if (wallpaper.mode === 'bing') nextBingWallpaper();
                            if (wallpaper.mode === 'unsplash') nextUnsplashWallpaper();
                        }}
                        className={itemClass + " group"}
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
                className={itemClass + " group"}
            >
                <Settings size={16} className="text-zinc-400 dark:text-zinc-500 group-hover:text-white/80" />
                <span>设置</span>
            </button>
        </div>
    );
}