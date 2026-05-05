import { X, Monitor, Palette, Upload, Cloud } from 'lucide-react';
import { useRef } from 'react';
import clsx from 'clsx';
import { useLayoutStore, AVAILABLE_PRESETS } from '../store/layoutStore';
import { saveImage } from '../utils/imageStorage';
import {
  SEARCH_ENGINE_OPTIONS,
  isSearchEngineId,
  isValidCustomSearchTemplate,
} from '../utils/searchEngine';

export function SettingsPanel() {
  const {
    isSettingsOpen,
    toggleSettings,
    wallpaper,
    setWallpaperMode,
    setPreset,
    notifyLocalWallpaperChanged,
    general,
    setGeneralConfig,
  } = useLayoutStore();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const customTemplateValid = isValidCustomSearchTemplate(general.customSearchTemplate);

  const handleLocalUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      try {
        await saveImage('local-wallpaper', file);
        notifyLocalWallpaperChanged();
      } catch (error) {
        console.error('Failed to save local image', error);
      }
    }
  };

  const handleSearchEngineChange = (event: React.ChangeEvent<HTMLSelectElement>) => {
    const { value } = event.target;
    if (isSearchEngineId(value)) {
      setGeneralConfig({ searchEngine: value });
    }
  };

  if (!isSettingsOpen) return null;

  return (
    <div className="fixed inset-0 z-[999] flex justify-end bg-black/20 backdrop-blur-sm">
      <div className="flex h-full w-[400px] flex-col bg-white p-6 shadow-2xl animate-in slide-in-from-right duration-300 dark:bg-zinc-900">
        <div className="mb-8 flex items-center justify-between">
          <h2 className="text-xl font-bold text-zinc-800 dark:text-white">设置</h2>
          <button
            onClick={toggleSettings}
            className="rounded-full p-2 transition-colors hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            <X size={20} className="text-zinc-500" />
          </button>
        </div>

        <div className="flex-1 space-y-8 overflow-y-auto pr-4">
          <section className="space-y-4">
            <h3 className="text-sm font-semibold uppercase tracking-wider text-zinc-500">通用</h3>

            <div className="flex items-center justify-between gap-3">
              <label className="text-sm text-zinc-700 dark:text-zinc-300">链接打开方式</label>
              <select
                value={general.openInNewTab ? 'new' : 'current'}
                onChange={(event) =>
                  setGeneralConfig({ openInNewTab: event.target.value === 'new' })
                }
                className="rounded-lg border-none bg-zinc-100 px-3 py-1.5 text-sm text-zinc-700 focus:ring-2 focus:ring-indigo-500 dark:bg-zinc-800 dark:text-zinc-200"
              >
                <option value="new">新标签页</option>
                <option value="current">当前页</option>
              </select>
            </div>

            <div className="space-y-3 rounded-2xl border border-zinc-200/70 bg-zinc-50/80 p-4 dark:border-white/10 dark:bg-zinc-950/40">
              <div className="flex items-center justify-between gap-3">
                <label className="text-sm text-zinc-700 dark:text-zinc-300">默认搜索引擎</label>
                <select
                  value={general.searchEngine}
                  onChange={handleSearchEngineChange}
                  className="rounded-lg border-none bg-white px-3 py-1.5 text-sm text-zinc-700 focus:ring-2 focus:ring-indigo-500 dark:bg-zinc-800 dark:text-zinc-200"
                >
                  {SEARCH_ENGINE_OPTIONS.map((option) => (
                    <option key={option.id} value={option.id}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>

              {general.searchEngine === 'custom' && (
                <div className="space-y-2 animate-in fade-in slide-in-from-top-2 duration-200">
                  <label className="block text-sm text-zinc-700 dark:text-zinc-300">
                    自定义搜索 URL
                  </label>
                  <input
                    type="text"
                    value={general.customSearchTemplate}
                    onChange={(event) =>
                      setGeneralConfig({ customSearchTemplate: event.target.value })
                    }
                    placeholder="https://example.com/search?q=%s"
                    className="w-full rounded-xl border border-transparent bg-white px-4 py-2.5 text-sm text-zinc-800 outline-none transition-all focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:bg-zinc-800 dark:text-zinc-100"
                  />
                  <p
                    className={clsx(
                      'text-xs',
                      customTemplateValid || !general.customSearchTemplate.trim()
                        ? 'text-zinc-500 dark:text-zinc-400'
                        : 'text-amber-600 dark:text-amber-300',
                    )}
                  >
                    使用 <code>%s</code> 作为关键词占位符，例如
                    {' '}
                    <code>https://www.google.com/search?q=%s</code>
                  </p>
                </div>
              )}
            </div>
          </section>

          <div className="h-px bg-zinc-200 dark:bg-white/10" />

          <section>
            <h3 className="mb-4 text-sm font-semibold uppercase tracking-wider text-zinc-500">
              背景风格
            </h3>

            <div className="mb-6 grid grid-cols-2 gap-2 rounded-lg bg-zinc-100 p-1 dark:bg-zinc-800">
              <button
                onClick={() => setWallpaperMode('preset')}
                className={clsx(
                  'flex items-center justify-center gap-2 rounded-md py-3 text-xs font-medium transition-all',
                  wallpaper.mode === 'preset'
                    ? 'bg-white text-indigo-600 shadow-sm dark:bg-zinc-700 dark:text-white'
                    : 'text-zinc-500 hover:text-zinc-700 dark:hover:text-zinc-300',
                )}
              >
                <Palette size={14} />
                <span>纯色/渐变</span>
              </button>
              <button
                onClick={() => setWallpaperMode('bing')}
                className={clsx(
                  'flex items-center justify-center gap-2 rounded-md py-3 text-xs font-medium transition-all',
                  wallpaper.mode === 'bing'
                    ? 'bg-white text-indigo-600 shadow-sm dark:bg-zinc-700 dark:text-white'
                    : 'text-zinc-500 hover:text-zinc-700 dark:hover:text-zinc-300',
                )}
              >
                <Monitor size={14} />
                <span>Bing 壁纸</span>
              </button>
              <button
                onClick={() => setWallpaperMode('unsplash')}
                className={clsx(
                  'flex items-center justify-center gap-2 rounded-md py-3 text-xs font-medium transition-all',
                  wallpaper.mode === 'unsplash'
                    ? 'bg-white text-indigo-600 shadow-sm dark:bg-zinc-700 dark:text-white'
                    : 'text-zinc-500 hover:text-zinc-700 dark:hover:text-zinc-300',
                )}
              >
                <Cloud size={14} />
                <span>Unsplash</span>
              </button>
              <button
                onClick={() => setWallpaperMode('local')}
                className={clsx(
                  'flex items-center justify-center gap-2 rounded-md py-3 text-xs font-medium transition-all',
                  wallpaper.mode === 'local'
                    ? 'bg-white text-indigo-600 shadow-sm dark:bg-zinc-700 dark:text-white'
                    : 'text-zinc-500 hover:text-zinc-700 dark:hover:text-zinc-300',
                )}
              >
                <Upload size={14} />
                <span>本地上传</span>
              </button>
            </div>

            {wallpaper.mode === 'preset' && (
              <div className="grid grid-cols-2 gap-3 animate-in fade-in slide-in-from-top-2 duration-200 p-1">
                {AVAILABLE_PRESETS.map((wallpaperDefinition) => (
                  <button
                    key={wallpaperDefinition.id}
                    onClick={() => setPreset(wallpaperDefinition.id)}
                    className={clsx(
                      'relative h-24 overflow-hidden rounded-xl border-2 transition-all',
                      wallpaper.presetId === wallpaperDefinition.id
                        ? 'scale-[1.02] border-indigo-500 shadow-md'
                        : 'border-transparent hover:scale-[1.02] hover:shadow-sm',
                    )}
                  >
                    {wallpaperDefinition.id === 'mesh-light' && (
                      <div className="absolute inset-0 bg-gradient-to-br from-indigo-100 to-pink-100" />
                    )}
                    {wallpaperDefinition.id === 'mesh-dark' && (
                      <div className="absolute inset-0 bg-zinc-900" />
                    )}
                    {wallpaperDefinition.id.includes('gradient-blue') && (
                      <div className="absolute inset-0 bg-gradient-to-br from-cyan-500 to-blue-600" />
                    )}
                    {wallpaperDefinition.id.includes('gradient-purple') && (
                      <div className="absolute inset-0 bg-gradient-to-br from-purple-500 to-indigo-600" />
                    )}
                    {wallpaperDefinition.id === 'solid-gray' && (
                      <div className="absolute inset-0 bg-zinc-100" />
                    )}

                    <span
                      className={clsx(
                        'absolute bottom-2 left-2 rounded-full px-2 py-1 text-xs font-medium backdrop-blur-md',
                        wallpaperDefinition.isDark
                          ? 'bg-white/20 text-white'
                          : 'bg-black/5 text-zinc-700',
                      )}
                    >
                      {wallpaperDefinition.name}
                    </span>
                  </button>
                ))}
              </div>
            )}

            {wallpaper.mode === 'bing' && (
              <div className="animate-in fade-in slide-in-from-top-2 duration-200 rounded-xl border border-indigo-100 bg-indigo-50 p-4 dark:border-indigo-500/20 dark:bg-indigo-900/20">
                <div className="mb-2 flex items-center gap-3">
                  <div className="rounded-full bg-indigo-100 p-2 text-indigo-600 dark:bg-indigo-500/30 dark:text-indigo-300">
                    <Monitor size={18} />
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-indigo-900 dark:text-indigo-200">
                      每日一图已启用
                    </h4>
                    <p className="text-xs text-indigo-700 dark:text-indigo-300/80">
                      每天自动更新 Bing 高清壁纸
                    </p>
                  </div>
                </div>
                <p className="mt-2 text-xs text-indigo-600/70 dark:text-indigo-400">
                  提示：右键点击桌面空白处可切换查看最近 7 天的历史壁纸。
                </p>
              </div>
            )}

            {wallpaper.mode === 'unsplash' && (
              <div className="animate-in fade-in slide-in-from-top-2 duration-200 rounded-xl border border-indigo-100 bg-indigo-50 p-4 dark:border-indigo-500/20 dark:bg-indigo-900/20">
                <div className="mb-2 flex items-center gap-3">
                  <div className="rounded-full bg-indigo-100 p-2 text-indigo-600 dark:bg-indigo-500/30 dark:text-indigo-300">
                    <Cloud size={18} />
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-indigo-900 dark:text-indigo-200">
                      Unsplash 精选
                    </h4>
                    <p className="text-xs text-indigo-700 dark:text-indigo-300/80">
                      精选高清摄影壁纸
                    </p>
                  </div>
                </div>

                <p className="mb-4 mt-2 text-xs text-indigo-600/70 dark:text-indigo-400">
                  提示：右键点击桌面空白处，选择“下一张壁纸”或“上一张壁纸”进行切换。
                </p>
              </div>
            )}

            {wallpaper.mode === 'local' && (
              <div className="animate-in fade-in slide-in-from-top-2 duration-200 p-1">
                <div
                  onClick={() => fileInputRef.current?.click()}
                  className="group flex h-32 w-full cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-zinc-300 text-zinc-500 transition-all hover:border-indigo-400 hover:bg-zinc-50 dark:border-zinc-700 dark:hover:bg-zinc-800/50"
                >
                  <div className="rounded-full bg-zinc-100 p-3 transition-transform group-hover:scale-110 dark:bg-zinc-800">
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
                <p className="mt-3 px-1 text-xs text-zinc-400">
                  图片将保存在本地浏览器数据库中，不会上传到服务器。建议使用 1920x1080 以上分辨率。
                </p>
              </div>
            )}
          </section>
        </div>

        <div className="mt-6 border-t border-zinc-200 pt-6 text-center dark:border-white/10">
          <p className="text-xs text-zinc-400">Shining Tab v0.1.1</p>
        </div>
      </div>
    </div>
  );
}
