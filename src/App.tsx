import { Settings, Check, Edit2, Plus } from 'lucide-react';
import { useState } from 'react';
import { GridWrapper } from './layout/GridWrapper';
import { useLayoutStore } from './store/layoutStore';
import { SettingsPanel } from './components/SettingsPanel';
import { AddWidgetMenu } from './components/AddWidgetMenu';
import { ContextMenu } from './components/ContextMenu';
import { AddShortcutModal } from './components/AddShortcutModal';
import clsx from 'clsx';

function App() {
  const { isEditMode, toggleEditMode, toggleSettings, wallpaper } = useLayoutStore();
  const [isAddMenuOpen, setIsAddMenuOpen] = useState(false);

  // Render background based on wallpaper config
  const renderBackground = () => {
    if (wallpaper.type === 'preset') {
        switch (wallpaper.value) {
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

  const isDarkBg = wallpaper.value === 'mesh-dark' || wallpaper.value.includes('gradient') || wallpaper.value === 'solid-dark';

  return (
    <div className={clsx(
        "min-h-screen overflow-x-hidden relative selection:bg-indigo-500/20 font-sans transition-colors duration-500",
        isDarkBg ? "dark text-zinc-100" : "text-zinc-800"
    )}>
      {renderBackground()}

      <SettingsPanel />
      <AddShortcutModal />
      <ContextMenu />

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
          
          {/* Action Buttons Group */}
          <div className="flex items-center gap-2 bg-white/10 backdrop-blur-md p-1 rounded-full border border-white/20 shadow-sm">
            {/* Edit Mode Toggle */}
            <button
              onClick={toggleEditMode}
              className={clsx(
                "p-2.5 rounded-full transition-all active:scale-95",
                isEditMode 
                  ? "bg-white text-indigo-600 shadow-sm" 
                  : "hover:bg-white/20 text-zinc-600 dark:text-zinc-300"
              )}
              title={isEditMode ? "Done" : "Edit Layout"}
            >
              {isEditMode ? <Check size={18} strokeWidth={3} /> : <Edit2 size={18} />}
            </button>

            {/* Settings Button */}
            <button 
              onClick={toggleSettings}
              className="p-2.5 rounded-full hover:bg-white/20 text-zinc-600 dark:text-zinc-300 transition-all active:scale-95"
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
