import { X, Check, Search, ExternalLink } from 'lucide-react';
import { useLayoutStore } from '../store/layoutStore';
import clsx from 'clsx';

const WALLPAPER_PRESETS = [
  { id: 'mesh-light', name: '棉花糖', class: 'bg-[#f0f4f8]' },
  { id: 'mesh-dark', name: '午夜', class: 'bg-[#0f172a]' },
  { id: 'gradient-blue', name: '深海', class: 'bg-gradient-to-br from-cyan-500 to-blue-500' },
  { id: 'gradient-purple', name: '星云', class: 'bg-gradient-to-br from-purple-500 to-indigo-500' },
  { id: 'solid-gray', name: '极简灰', class: 'bg-zinc-100' },
];

const SEARCH_ENGINES = [
  { id: 'google', name: 'Google' },
  { id: 'bing', name: 'Bing' },
  { id: 'baidu', name: '百度' },
  { id: 'duckduckgo', name: 'DuckDuckGo' },
];

export function SettingsPanel() {
  const { isSettingsOpen, toggleSettings, wallpaper, setWallpaper, general, setGeneralConfig } = useLayoutStore();

  if (!isSettingsOpen) return null;

  return (
    <div className="fixed inset-0 z-[100] flex justify-end">
      {/* Backdrop */}
      <div 
        className="absolute inset-0 bg-black/20 backdrop-blur-[2px] transition-opacity"
        onClick={toggleSettings}
      />
      
      {/* Sidebar Panel */}
      <div className="relative w-full max-w-md h-full bg-white/90 backdrop-blur-xl border-l border-white/50 shadow-2xl p-8 transform transition-transform duration-300 overflow-y-auto">
        <div className="flex items-center justify-between mb-10">
          <h2 className="text-3xl font-light tracking-tight text-zinc-800">设置</h2>
          <button 
            onClick={toggleSettings}
            className="p-2 rounded-full hover:bg-black/5 text-zinc-400 hover:text-zinc-800 transition-colors"
          >
            <X size={24} />
          </button>
        </div>

        <div className="space-y-10">
          {/* Appearance Section */}
          <section>
            <h3 className="text-xs font-bold text-zinc-400 uppercase tracking-widest mb-6">外观</h3>
            <div className="grid grid-cols-3 gap-4">
               {WALLPAPER_PRESETS.map((preset) => (
                 <button
                   key={preset.id}
                   onClick={() => setWallpaper({ type: 'preset', value: preset.id })}
                   className={clsx(
                     "relative aspect-square rounded-2xl overflow-hidden shadow-sm border-2 transition-all hover:scale-105",
                     wallpaper.value === preset.id ? "border-indigo-500 ring-2 ring-indigo-500/20" : "border-transparent hover:border-zinc-200"
                   )}
                 >
                   <div className={`w-full h-full ${preset.class}`}></div>
                   {wallpaper.value === preset.id && (
                     <div className="absolute inset-0 flex items-center justify-center bg-black/10">
                       <Check className="text-white drop-shadow-md" size={20} />
                     </div>
                   )}
                   <span className="absolute bottom-2 left-2 text-[10px] font-medium text-black/50 mix-blend-overlay">{preset.name}</span>
                 </button>
               ))}
            </div>
          </section>
          
          {/* General Section */}
          <section>
            <h3 className="text-xs font-bold text-zinc-400 uppercase tracking-widest mb-6">通用</h3>
            
            <div className="space-y-4">
                {/* Search Engine */}
                <div className="p-4 rounded-2xl bg-zinc-50 border border-zinc-100">
                    <div className="flex items-center gap-2 mb-3 text-zinc-600">
                        <Search size={16} />
                        <span className="text-sm font-medium">默认搜索引擎</span>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                        {SEARCH_ENGINES.map(engine => (
                            <button
                                key={engine.id}
                                onClick={() => setGeneralConfig({ searchEngine: engine.id as any })}
                                className={clsx(
                                    "px-3 py-2 text-xs font-medium rounded-lg transition-all border",
                                    general.searchEngine === engine.id
                                        ? "bg-white border-indigo-500 text-indigo-600 shadow-sm"
                                        : "bg-transparent border-transparent text-zinc-500 hover:bg-zinc-200/50"
                                )}
                            >
                                {engine.name}
                            </button>
                        ))}
                    </div>
                </div>

                {/* Link Behavior */}
                <div className="p-4 rounded-2xl bg-zinc-50 border border-zinc-100 flex items-center justify-between">
                    <div className="flex items-center gap-2 text-zinc-600">
                        <ExternalLink size={16} />
                        <span className="text-sm font-medium">新标签页打开链接</span>
                    </div>
                    <button 
                        onClick={() => setGeneralConfig({ openInNewTab: !general.openInNewTab })}
                        className={clsx(
                            "w-12 h-6 rounded-full transition-colors relative",
                            general.openInNewTab ? "bg-indigo-500" : "bg-zinc-300"
                        )}
                    >
                        <div className={clsx(
                            "absolute top-1 w-4 h-4 bg-white rounded-full shadow transition-transform",
                            general.openInNewTab ? "left-7" : "left-1"
                        )} />
                    </button>
                </div>
            </div>
          </section>

          {/* Data Section */}
          <section>
            <h3 className="text-xs font-bold text-zinc-400 uppercase tracking-widest mb-6">数据 & 隐私</h3>
             <div className="p-6 rounded-3xl bg-zinc-50 border border-zinc-100 space-y-4">
                <p className="text-sm text-zinc-500 leading-relaxed">
                  Nexus Tab 极其重视您的隐私。所有配置、壁纸和快捷方式数据均**仅存储在您的本地设备**上，绝不上传云端。
                </p>
                <div className="flex gap-3 pt-2">
                  <button className="px-4 py-2 bg-zinc-200 hover:bg-zinc-300 text-zinc-700 text-xs font-medium rounded-xl transition-colors">
                    导出数据 (JSON)
                  </button>
                  <button className="px-4 py-2 bg-zinc-200 hover:bg-zinc-300 text-zinc-700 text-xs font-medium rounded-xl transition-colors">
                    导入数据
                  </button>
                </div>
             </div>
          </section>
          
          <div className="pt-10 border-t border-zinc-100 text-center">
             <span className="text-xs text-zinc-300 font-medium">Nexus Tab v0.1.0</span>
          </div>
        </div>
      </div>
    </div>
  );
}
