import { X, Monitor, Palette, Upload, Cloud } from 'lucide-react';
import { useLayoutStore, AVAILABLE_PRESETS, type GeneralConfig } from '../store/layoutStore';
import { saveImage } from '../utils/imageStorage';
import clsx from 'clsx';
import { useRef } from 'react';

export function SettingsPanel() {
    const {
        isSettingsOpen,
        toggleSettings,
        wallpaper,
        setWallpaperMode,
        setPreset,
        notifyLocalWallpaperChanged,
        general,
        setGeneralConfig
    } = useLayoutStore();
    const fileInputRef = useRef<HTMLInputElement>(null);

    const handleLocalUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (file) {
            try {
                // Save blob to IDB
                await saveImage('local-wallpaper', file);
                notifyLocalWallpaperChanged();
            } catch (err) {
                console.error("Failed to save local image", err);
            }
        }
    };

    if (!isSettingsOpen) return null;

    return (
        <div className="fixed inset-0 z-[999] bg-black/20 backdrop-blur-sm flex justify-end">
            <div className="w-[400px] h-full bg-white dark:bg-zinc-900 shadow-2xl p-6 flex flex-col animate-in slide-in-from-right duration-300">
                <div className="flex items-center justify-between mb-8">
                    <h2 className="text-xl font-bold text-zinc-800 dark:text-white">设置</h2>
                    <button
                        onClick={toggleSettings}
                        className="p-2 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-full transition-colors"
                    >
                        <X size={20} className="text-zinc-500" />
                    </button>
                </div>

                <div className="flex-1 overflow-y-auto space-y-8 pr-4">

                     {/* General Settings */}
                     <section className="space-y-4">
                        <h3 className="text-sm font-semibold text-zinc-500 uppercase tracking-wider">通用</h3>

                        <div className="flex items-center justify-between">
                            <label className="text-sm text-zinc-700 dark:text-zinc-300">链接打开方式</label>
                            <select
                                value={general.openInNewTab ? 'new' : 'current'}
                                onChange={(e) => setGeneralConfig({ openInNewTab: e.target.value === 'new' })}
                                className="text-sm bg-zinc-100 dark:bg-zinc-800 border-none rounded-lg px-3 py-1.5 text-zinc-700 dark:text-zinc-200 focus:ring-2 focus:ring-indigo-500"
                            >
                                <option value="new">新标签页</option>
                                <option value="current">当前页</option>
                            </select>
                        </div>

                        <div className="flex items-center justify-between">
                            <label className="text-sm text-zinc-700 dark:text-zinc-300">默认搜索引擎</label>
                            <select
                                value={general.searchEngine}
                                onChange={(e) => setGeneralConfig({ searchEngine: e.target.value as GeneralConfig['searchEngine'] })}
                                className="text-sm bg-zinc-100 dark:bg-zinc-800 border-none rounded-lg px-3 py-1.5 text-zinc-700 dark:text-zinc-200 focus:ring-2 focus:ring-indigo-500"
                            >
                                <option value="google">Google</option>
                                <option value="bing">Bing</option>
                                <option value="baidu">Baidu</option>
                                <option value="duckduckgo">DuckDuckGo</option>
                            </select>
                        </div>
                    </section>

                    <div className="h-px bg-zinc-200 dark:bg-white/10" />

                    {/* Background Section */}
                    <section>
                        <h3 className="text-sm font-semibold text-zinc-500 mb-4 uppercase tracking-wider">背景风格</h3>

                        {/* Mode Switcher Grid - 2x2 */}
                        <div className="grid grid-cols-2 gap-2 p-1 bg-zinc-100 dark:bg-zinc-800 rounded-lg mb-6">
                            <button
                                onClick={() => setWallpaperMode('preset')}
                                className={clsx(
                                    "flex items-center justify-center gap-2 py-3 rounded-md text-xs font-medium transition-all",
                                    wallpaper.mode === 'preset'
                                        ? "bg-white dark:bg-zinc-700 text-indigo-600 dark:text-white shadow-sm"
                                        : "text-zinc-500 hover:text-zinc-700 dark:hover:text-zinc-300"
                                )}
                            >
                                <Palette size={14} />
                                <span>纯色/渐变</span>
                            </button>
                            <button
                                onClick={() => setWallpaperMode('bing')}
                                className={clsx(
                                    "flex items-center justify-center gap-2 py-3 rounded-md text-xs font-medium transition-all",
                                    wallpaper.mode === 'bing'
                                        ? "bg-white dark:bg-zinc-700 text-indigo-600 dark:text-white shadow-sm"
                                        : "text-zinc-500 hover:text-zinc-700 dark:hover:text-zinc-300"
                                )}
                            >
                                <Monitor size={14} />
                                <span>Bing 壁纸</span>
                            </button>
                            <button
                                onClick={() => setWallpaperMode('unsplash')}
                                className={clsx(
                                    "flex items-center justify-center gap-2 py-3 rounded-md text-xs font-medium transition-all",
                                    wallpaper.mode === 'unsplash'
                                        ? "bg-white dark:bg-zinc-700 text-indigo-600 dark:text-white shadow-sm"
                                        : "text-zinc-500 hover:text-zinc-700 dark:hover:text-zinc-300"
                                )}
                            >
                                <Cloud size={14} />
                                <span>Unsplash</span>
                            </button>
                            <button
                                onClick={() => setWallpaperMode('local')}
                                className={clsx(
                                    "flex items-center justify-center gap-2 py-3 rounded-md text-xs font-medium transition-all",
                                    wallpaper.mode === 'local'
                                        ? "bg-white dark:bg-zinc-700 text-indigo-600 dark:text-white shadow-sm"
                                        : "text-zinc-500 hover:text-zinc-700 dark:hover:text-zinc-300"
                                )}
                            >
                                <Upload size={14} />
                                <span>本地上传</span>
                            </button>
                        </div>

                        {/* Preset Selection */}
                        {wallpaper.mode === 'preset' && (
                            <div className="grid grid-cols-2 gap-3 animate-in fade-in slide-in-from-top-2 duration-200 p-1">
                                {AVAILABLE_PRESETS.map((wp) => (
                                    <button
                                        key={wp.id}
                                        onClick={() => setPreset(wp.id)}
                                        className={clsx(
                                            "relative h-24 rounded-xl overflow-hidden border-2 transition-all",
                                            wallpaper.presetId === wp.id
                                                ? "border-indigo-500 scale-[1.02] shadow-md"
                                                : "border-transparent hover:scale-[1.02] hover:shadow-sm"
                                        )}
                                    >
                                        {wp.id === 'mesh-light' && <div className="absolute inset-0 bg-gradient-to-br from-indigo-100 to-pink-100" />}
                                        {wp.id === 'mesh-dark' && <div className="absolute inset-0 bg-zinc-900" />}
                                        {wp.id.includes('gradient-blue') && <div className="absolute inset-0 bg-gradient-to-br from-cyan-500 to-blue-600" />}
                                        {wp.id.includes('gradient-purple') && <div className="absolute inset-0 bg-gradient-to-br from-purple-500 to-indigo-600" />}
                                        {wp.id === 'solid-gray' && <div className="absolute inset-0 bg-zinc-100" />}

                                        <span className={clsx(
                                            "absolute bottom-2 left-2 text-xs font-medium px-2 py-1 rounded-full backdrop-blur-md",
                                            wp.isDark ? "bg-white/20 text-white" : "bg-black/5 text-zinc-700"
                                        )}>
                                            {wp.name}
                                        </span>
                                    </button>
                                ))}
                            </div>
                        )}

                        {/* Bing Info */}
                        {wallpaper.mode === 'bing' && (
                            <div className="p-4 bg-indigo-50 dark:bg-indigo-900/20 border border-indigo-100 dark:border-indigo-500/20 rounded-xl animate-in fade-in slide-in-from-top-2 duration-200">
                                <div className="flex items-center gap-3 mb-2">
                                    <div className="p-2 bg-indigo-100 dark:bg-indigo-500/30 rounded-full text-indigo-600 dark:text-indigo-300">
                                        <Monitor size={18} />
                                    </div>
                                    <div>
                                        <h4 className="text-sm font-bold text-indigo-900 dark:text-indigo-200">每日一图已启用</h4>
                                        <p className="text-xs text-indigo-700 dark:text-indigo-300/80">每天自动更新 Bing 高清壁纸</p>
                                    </div>
                                </div>
                                <p className="text-xs text-indigo-600/70 dark:text-indigo-400 mt-2">
                                    提示：右键点击桌面空白处可切换查看最近 7 天的历史壁纸。
                                </p>
                            </div>
                        )}

                        {/* Unsplash Selection - Random Button Only */}
                        {wallpaper.mode === 'unsplash' && (
                            <div className="p-4 bg-indigo-50 dark:bg-indigo-900/20 border border-indigo-100 dark:border-indigo-500/20 rounded-xl animate-in fade-in slide-in-from-top-2 duration-200">
                                <div className="flex items-center gap-3 mb-2">
                                    <div className="p-2 bg-indigo-100 dark:bg-indigo-500/30 rounded-full text-indigo-600 dark:text-indigo-300">
                                        <Cloud size={18} />
                                    </div>
                                    <div>
                                        <h4 className="text-sm font-bold text-indigo-900 dark:text-indigo-200">Unsplash 精选</h4>
                                        <p className="text-xs text-indigo-700 dark:text-indigo-300/80">精选高清摄影壁纸</p>
                                    </div>
                                </div>

                                <p className="text-xs text-indigo-600/70 dark:text-indigo-400 mt-2 mb-4">
                                    提示：右键点击桌面空白处，选择“下一张壁纸”或“上一张壁纸”进行切换。
                                </p>
                            </div>
                        )}

                        {/* Local Upload Controls */}
                        {wallpaper.mode === 'local' && (
                            <div className="animate-in fade-in slide-in-from-top-2 duration-200 p-1">
                                <div
                                    onClick={() => fileInputRef.current?.click()}
                                    className="w-full h-32 border-2 border-dashed border-zinc-300 dark:border-zinc-700 rounded-xl flex flex-col items-center justify-center gap-2 text-zinc-500 hover:bg-zinc-50 dark:hover:bg-zinc-800/50 hover:border-indigo-400 transition-all cursor-pointer group"
                                >
                                    <div className="p-3 bg-zinc-100 dark:bg-zinc-800 rounded-full group-hover:scale-110 transition-transform">
                                        <Upload size={24} className="text-zinc-400" />
                                    </div>
                                    <span className="text-xs font-medium">点击上传本地图片</span>
                                </div>
                                <input
                                    ref={fileInputRef}
                                    type="file"
                                    accept="image/*"
                                    className="hidden"
                                    onChange={handleLocalUpload}
                                />
                                <p className="text-xs text-zinc-400 mt-3 px-1">
                                    图片将保存在本地浏览器数据库中，不会上传到服务器。建议使用 1920x1080 以上分辨率。
                                </p>
                            </div>
                        )}

                    </section>

                </div>

                <div className="mt-6 pt-6 border-t border-zinc-200 dark:border-white/10 text-center">
                    <p className="text-xs text-zinc-400">Shining Tab v0.1.1</p>
                </div>

            </div>
        </div>
    );
}
