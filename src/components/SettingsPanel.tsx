import { useEffect, useRef, useState } from 'react';
import { Keyboard, X } from 'lucide-react';
import { useLayoutStore } from '../store/layoutStore';
import { SETTINGS_TAB_EVENT, SETTINGS_TAB_KEY, type SettingsTab } from './settings/navigation';
import { SegmentedControl } from './settings/ui/SegmentedControl';
import { StatusRow, statusActionClass } from './settings/ui/StatusRow';
import { WallpaperTab } from './settings/WallpaperTab';
import { AppearanceTab } from './settings/AppearanceTab';
import { WidgetsTab } from './settings/WidgetsTab';
import { SearchTab } from './settings/SearchTab';
import { DataTab } from './settings/DataTab';
import { Z_INDEX } from '../utils/overlayGuard';
import { useDismissibleLayer } from '../hooks/useDismissibleLayer';
import { useDialogFocusTrap } from '../hooks/useDialogFocusTrap';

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
  const setShortcutHelpOpen = useLayoutStore((state) => state.setShortcutHelpOpen);
  const [tab, setTab] = useState<SettingsTab>(readTab);
  const drawerRef = useRef<HTMLDivElement>(null);

  useDialogFocusTrap(drawerRef, isSettingsOpen);

  useEffect(() => {
    const onTab = (event: Event) => {
      const detail = (event as CustomEvent<SettingsTab>).detail;
      if (TABS.some((item) => item.id === detail)) setTab(detail);
    };
    window.addEventListener(SETTINGS_TAB_EVENT, onTab);
    return () => window.removeEventListener(SETTINGS_TAB_EVENT, onTab);
  }, []);

  useDismissibleLayer({
    open: isSettingsOpen,
    layer: 'settings-panel',
    onDismiss: () => {
      if (useLayoutStore.getState().isSettingsOpen) {
        toggleSettings();
      }
    },
    dismissOnOutsideClick: false,
  });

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
      style={{ zIndex: Z_INDEX.drawer }}
      className="fixed inset-0 flex justify-end bg-black/20 backdrop-blur-sm"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) toggleSettings();
      }}
    >
      <div
        ref={drawerRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-drawer-title"
        tabIndex={-1}
        data-testid="settings-drawer"
        data-overlay-surface
        className="flex h-full w-[440px] flex-col border-l border-[var(--glass-border)] bg-[var(--glass-bg-elevated)] p-6 shadow-[0_24px_64px_-16px_rgba(0,0,0,.25)] backdrop-blur-[length:var(--glass-blur)] focus:outline-none"
      >
        <div className="mb-5 flex items-center justify-between">
          <h2 id="settings-drawer-title" className="text-xl font-bold text-zinc-800 dark:text-white">
            设置
          </h2>
          <button
            type="button"
            aria-label="关闭设置"
            onClick={toggleSettings}
            className="rounded-full p-2 transition-colors hover:bg-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--accent)] dark:hover:bg-zinc-800"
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
          panelIdPrefix="settings-panel"
          ariaLabel="设置分栏"
          itemRole="tab"
          size="tab"
        />

        {/* DESIGN §7.0: the scroll area spans the full drawer width (padding 24px on the left; 16px + an 8px fixed scrollbar gutter on the right), so the clip edge is the drawer edge and borders or focus rings at the content edge are never cut off */}
        <div
          id={`settings-panel-${tab}`}
          role="tabpanel"
          aria-labelledby={`settings-tab-${tab}`}
          className="-mx-6 flex-1 overflow-y-auto pl-6 pr-4 [scrollbar-gutter:stable]"
          data-testid={`settings-panel-${tab}`}
        >
          {tab === 'wallpaper' && <WallpaperTab />}
          {tab === 'appearance' && <AppearanceTab />}
          {tab === 'widgets' && <WidgetsTab />}
          {tab === 'search' && <SearchTab />}
          {tab === 'data' && <DataTab />}
        </div>

        <div className="mt-4 border-t border-zinc-200/70 pt-4 dark:border-white/10">
          <StatusRow
            testId="settings-footer-row"
            className="text-zinc-400"
            action={
              <button
                type="button"
                data-testid="settings-shortcut-help-trigger"
                onClick={() => {
                  toggleSettings();
                  setShortcutHelpOpen(true);
                }}
                className={`${statusActionClass} bg-zinc-100 text-zinc-700 hover:bg-zinc-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700`}
              >
                <Keyboard size={12} aria-hidden="true" />
                <span>快捷键指南</span>
              </button>
            }
          >
            Shining Tab v
            {typeof chrome !== 'undefined' && chrome.runtime?.getManifest
              ? chrome.runtime.getManifest().version
              : 'dev'}
          </StatusRow>
        </div>
      </div>
    </div>
  );
}
