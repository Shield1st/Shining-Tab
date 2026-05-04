import { useState, useEffect } from 'react';
import { X } from 'lucide-react';
import { useLayoutStore, findNextPositionAfterLast, findFirstAvailablePosition } from '../store/layoutStore';

export function AddShortcutModal() {
    const { isAddShortcutOpen, toggleAddShortcut, addItem, editItem, editingWidgetId, setEditingWidgetId, getVisibleLayout, pendingAddPosition, setPendingAddPosition, pendingShortcutData, setPendingShortcutData } = useLayoutStore();
    const [urlInput, setUrlInput] = useState('');
    const [titleInput, setTitleInput] = useState('');
    const [base64Icon, setBase64Icon] = useState<string>('');
    const [isFetching, setIsFetching] = useState(false);

    const [pendingFetchUrl, setPendingFetchUrl] = useState<string | null>(null);

    useEffect(() => {
        if (isAddShortcutOpen) {
            if (editingWidgetId) {
                // Editing existing shortcut
                const item = getVisibleLayout().find((i) => i.i === editingWidgetId);
                if (item && item.data) {
                    setUrlInput(item.data.url || '');
                    setTitleInput(item.data.title || '');
                    setBase64Icon(item.data.base64Icon || '');
                }
                setPendingFetchUrl(null);
            } else if (pendingShortcutData) {
                // Adding from browser context menu
                setUrlInput(pendingShortcutData.url || '');
                setTitleInput(pendingShortcutData.title || '');
                setBase64Icon('');
                // Set URL to fetch icon
                setPendingFetchUrl(pendingShortcutData.url || null);
            } else {
                // New shortcut from scratch
                setUrlInput('');
                setTitleInput('');
                setBase64Icon('');
                setPendingFetchUrl(null);
            }
        }
    }, [isAddShortcutOpen, editingWidgetId, getVisibleLayout, pendingShortcutData]);

    const handleClose = () => {
        toggleAddShortcut();
        setEditingWidgetId(null);
        setPendingAddPosition(null);
        setPendingShortcutData(null);
        setIsFetching(false);
    };

    const handleAddShortcut = (e: React.FormEvent) => {
        e.preventDefault();
        if (!urlInput) return;

        let finalUrl = urlInput;
        if (!/^https?:\/\//i.test(finalUrl)) {
            finalUrl = 'https://' + finalUrl;
        }

        const title = titleInput || new URL(finalUrl).hostname.replace(/^www\./, '');

        const widgetData = {
            title: title,
            url: finalUrl,
            base64Icon: base64Icon || undefined // Save the cached icon
        };

        if (editingWidgetId) {
            editItem(editingWidgetId, widgetData);
        } else {
            const id = `shortcut-${Date.now()}`;
            const visibleLayout = getVisibleLayout();

            // Determine position
            let position: { x: number; y: number };
            if (pendingAddPosition) {
                // From right-click context menu on page (specific position)
                position = pendingAddPosition;
            } else if (pendingShortcutData) {
                // From browser context menu - place after last widget
                const afterLast = findNextPositionAfterLast(visibleLayout, 1, 1);
                position = afterLast || findFirstAvailablePosition(visibleLayout, 1, 1);
            } else {
                // Default - find first available
                position = findFirstAvailablePosition(visibleLayout, 1, 1);
            }

            addItem({
                i: id,
                x: position.x,
                y: position.y,
                w: 1,
                h: 1,
                minW: 1,
                minH: 1,
                type: 'shortcut',
                data: widgetData,
            });
        }
        handleClose();
    };

    const fetchMetadata = async (url: string) => {
        if (!url) return;

        let targetUrl = url;
        if (!/^https?:\/\//i.test(targetUrl)) {
            targetUrl = 'https://' + targetUrl;
        }

        setIsFetching(true);

        try {
            // 1. Fetch Icon with fallback
            // Try Google's t2 service first, then fallback to direct /favicon.ico
            const googleIconUrl = `https://t2.gstatic.com/faviconV2?client=SOCIAL&type=FAVICON&fallback_opts=TYPE,SIZE,URL&url=${encodeURIComponent(targetUrl)}&size=128`;

            // Helper to try fetching an icon and convert to base64
            const tryFetchIcon = async (iconUrl: string): Promise<string | null> => {
                try {
                    const iconRes = await fetch(iconUrl);
                    if (!iconRes.ok) return null;
                    const blob = await iconRes.blob();
                    // If blob is too small (< 100 bytes), it's likely a failed/default response
                    if (blob.size < 100) return null;

                    return new Promise((resolve) => {
                        const reader = new FileReader();
                        reader.onloadend = () => {
                            if (typeof reader.result === 'string') {
                                resolve(reader.result);
                            } else {
                                resolve(null);
                            }
                        };
                        reader.onerror = () => resolve(null);
                        reader.readAsDataURL(blob);
                    });
                } catch {
                    return null;
                }
            };

            // Try Google first
            let icon = await tryFetchIcon(googleIconUrl);

            // If Google didn't return a good icon, try direct /favicon.ico
            if (!icon) {
                try {
                    const urlObj = new URL(targetUrl);
                    const directFaviconUrl = `${urlObj.origin}/favicon.ico`;
                    icon = await tryFetchIcon(directFaviconUrl);
                } catch {
                    // URL parsing failed, skip direct favicon
                }
            }

            if (icon) {
                setBase64Icon(icon);
            }

            // 2. Fetch Title (Best Effort)
            if (!titleInput) {
                try {
                    // Note: fetching external HTML might fail CORS if not in extension background
                    // But we try anyway.
                    const res = await fetch(targetUrl);
                    const text = await res.text();
                    const doc = new DOMParser().parseFromString(text, 'text/html');
                    if (doc.title) {
                        setTitleInput(doc.title);
                    } else {
                        throw new Error("No title tag");
                    }
                } catch {
                    // Fallback to hostname
                    try {
                        const hostname = new URL(targetUrl).hostname;
                        const parts = hostname.split('.');
                        let name = parts[0];
                        if (name === 'www' && parts.length > 1) name = parts[1];
                        name = name.charAt(0).toUpperCase() + name.slice(1);
                        setTitleInput(name);
                    } catch {
                        return;
                    }
                }
            }

        } finally {
            setIsFetching(false);
        }
    };

    // Auto-fetch icon when pendingFetchUrl is set (from context menu)
    useEffect(() => {
        if (pendingFetchUrl) {
            fetchMetadata(pendingFetchUrl);
            setPendingFetchUrl(null);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [pendingFetchUrl]);

    const handleUrlBlur = () => {
        if (!urlInput) return;
        fetchMetadata(urlInput);
    };

    const getGradientFromTitle = (title: string) => {
        const gradients = [
            'from-blue-400 to-indigo-500',
            'from-emerald-400 to-teal-500',
            'from-orange-400 to-pink-500',
            'from-purple-400 to-indigo-500',
            'from-cyan-400 to-blue-500',
            'from-rose-400 to-red-500',
            'from-amber-400 to-orange-500',
            'from-lime-400 to-green-500',
        ];
        let hash = 0;
        for (let i = 0; i < title.length; i++) {
            hash = title.charCodeAt(i) + ((hash << 5) - hash);
        }
        return gradients[Math.abs(hash) % gradients.length];
    };

    if (!isAddShortcutOpen) return null;

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center">
            <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={handleClose} />

            <div className="relative z-10 w-full max-w-md p-6 bg-white dark:bg-zinc-900 rounded-2xl shadow-2xl border border-white/20 dark:border-zinc-800 animate-in zoom-in-95 duration-200">
                <div className="flex justify-between items-center mb-6">
                    <h3 className="text-lg font-semibold text-zinc-800 dark:text-zinc-100">
                        {editingWidgetId ? '编辑快捷方式' : '添加网页快捷方式'}
                    </h3>
                    <button onClick={handleClose} className="p-1 rounded-full hover:bg-black/5 dark:hover:bg-white/10 text-zinc-500 dark:text-zinc-400 transition-colors">
                        <X size={20} />
                    </button>
                </div>

                <form onSubmit={handleAddShortcut} className="space-y-4">
                    <div>
                        <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">网址链接 (URL)</label>
                        <div className="relative">
                            <input
                                autoFocus
                                type="text"
                                placeholder="例如: bilibili.com"
                                className="w-full px-4 py-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-800 border border-transparent focus:bg-white dark:focus:bg-zinc-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 outline-none text-zinc-800 dark:text-zinc-100 transition-all"
                                value={urlInput}
                                onChange={(e) => setUrlInput(e.target.value)}
                                onBlur={handleUrlBlur}
                            />
                            {isFetching && (
                                <div className="absolute right-3 top-1/2 -translate-y-1/2">
                                    <div className="w-4 h-4 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin" />
                                </div>
                            )}
                        </div>
                    </div>
                    <div className="flex gap-4 items-end">
                        <div className="flex-1">
                            <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">标题 (可选)</label>
                            <input
                                type="text"
                                placeholder="网站标题"
                                className="w-full px-4 py-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-800 border border-transparent focus:bg-white dark:focus:bg-zinc-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 outline-none text-zinc-800 dark:text-zinc-100 transition-all"
                                value={titleInput}
                                onChange={(e) => setTitleInput(e.target.value)}
                            />
                        </div>
                        <div className="shrink-0">
                            {base64Icon ? (
                                <div className="w-11 h-11 rounded-xl bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center border border-zinc-200 dark:border-zinc-700 overflow-hidden">
                                    <img src={base64Icon} alt="Icon" className="w-8 h-8 object-contain" />
                                </div>
                            ) : titleInput ? (
                                <div className={`w-11 h-11 rounded-xl flex items-center justify-center bg-gradient-to-br ${getGradientFromTitle(titleInput)} shadow-sm text-white font-bold text-xl select-none`}>
                                    {titleInput.charAt(0).toUpperCase()}
                                </div>
                            ) : (
                                <div className="w-11 h-11 rounded-xl bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 border-dashed flex items-center justify-center">
                                    <div className="w-4 h-4 bg-zinc-300 dark:bg-zinc-600 rounded-full opacity-50" />
                                </div>
                            )}
                        </div>
                    </div>
                    <button
                        type="submit"
                        disabled={!urlInput}
                        className="w-full py-2.5 mt-2 bg-indigo-600 hover:bg-indigo-500 disabled:bg-zinc-200 dark:disabled:bg-zinc-800 disabled:text-zinc-400 text-white rounded-xl font-medium transition-all shadow-lg shadow-indigo-500/20"
                    >
                        {editingWidgetId ? '保存修改' : '确认添加'}
                    </button>
                </form>
            </div>
        </div>
    );
}
