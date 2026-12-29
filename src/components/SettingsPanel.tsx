import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { useLayoutStore } from '../store/layoutStore';
import { SETTINGS_TAB_EVENT, SETTINGS_TAB_KEY, type SettingsTab } from './settings/navigation';
import { SegmentedControl } from './settings/ui/SegmentedControl';
import { WallpaperTab } from './settings/WallpaperTab';
import { AppearanceTab } from './settings/AppearanceTab';
import { WidgetsTab } from './settings/WidgetsTab';
import { SearchTab } from './settings/SearchTab';
import { DataTab } from './settings/DataTab';

const TABS: { id: SettingsTab; name: string }[] = [
  { id: 'wallpaper', name: '壁纸' },
  { id: 'appearance', name: '外观' },
  { id: 'widgets', name: '组件' },
  { id: 'search', name: '搜索' },
  { id: 'data', name: '数据' },
];

const readTab = (): SettingsTab => {
  try {
    const value = localStorage.getItem(SETTINGS_TAB_KEY);
    if (value && TABS.some((item) => item.id === value)) {
      return value as SettingsTab;
    }
  } catch {
    // Fall back to the default tab.
  }
  return 'wallpaper';
};

export function SettingsPanel() {
  const isSettingsOpen = useLayoutStore((state) => state.isSettingsOpen);
  const toggleSettings = useLayoutStore((state) => state.toggleSettings);
  const [tab, setTab] = useState<SettingsTab>(readTab);

  useEffect(() => {
    const onTab = (event: Event) => {
      const detail = (event as CustomEvent<SettingsTab>).detail;
      if (TABS.some((item) => item.id === detail)) setTab(detail);
    };
    window.addEventListener(SETTINGS_TAB_EVENT, onTab);
    return () => window.removeEventListener(SETTINGS_TAB_EVENT, onTab);
  }, []);

  useEffect(() => {
    if (!isSettingsOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') toggleSettings();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isSettingsOpen, toggleSettings]);

  const selectTab = (next: SettingsTab) => {
    setTab(next);
    try {
      localStorage.setItem(SETTINGS_TAB_KEY, next);
    } catch {
      // Ignore storage failures.
    }
  };

  if (!isSettingsOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[999] flex justify-end bg-black/20 backdrop-blur-sm"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) toggleSettings();
      }}
    >
      <div
        data-testid="settings-drawer"
        className="flex h-full w-[440px] flex-col border-l border-white/60 bg-white/85 p-6 shadow-[0_24px_64px_-16px_rgba(0,0,0,.25)] backdrop-blur-2xl dark:border-white/10 dark:bg-zinc-900/80"
      >
        <div className="mb-5 flex items-center justify-between">
          <h2 className="text-xl font-bold text-zinc-800 dark:text-white">设置</h2>
          <button
            type="button"
            onClick={toggleSettings}
            className="rounded-full p-2 transition-colors hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            <X size={20} className="text-zinc-500" />
          </button>
        </div>

        <SegmentedControl
          className="mb-5"
          value={tab}
          options={TABS}
          onChange={selectTab}
          testIdPrefix="settings-tab"
          ariaLabel="设置分栏"
          itemRole="tab"
          size="tab"
        />

        {/* DESIGN §7.0: the scroll area spans the full drawer width (padding 24px on the left; 16px + an 8px fixed scrollbar gutter on the right), so the clip edge is the drawer edge and borders or focus rings at the content edge are never cut off */}
        <div
          className="-mx-6 flex-1 overflow-y-auto pl-6 pr-4 [scrollbar-gutter:stable]"
          data-testid={`settings-panel-${tab}`}
        >
          {tab === 'wallpaper' && <WallpaperTab />}
          {tab === 'appearance' && <AppearanceTab />}
          {tab === 'widgets' && <WidgetsTab />}
          {tab === 'search' && <SearchTab />}
          {tab === 'data' && <DataTab />}
        </div>

        <div className="mt-4 border-t border-zinc-200/70 pt-4 text-center dark:border-white/10">
          <p className="text-xs text-zinc-400">
            Shining Tab v
            {typeof chrome !== 'undefined' && chrome.runtime?.getManifest
              ? chrome.runtime.getManifest().version
              : 'dev'}
          </p>
        </div>
      </div>
    </div>
  );
}
