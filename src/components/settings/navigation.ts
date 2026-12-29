import { useLayoutStore } from '../../store/layoutStore';

export type SettingsTab = 'wallpaper' | 'appearance' | 'widgets' | 'search' | 'data';

export const SETTINGS_TAB_KEY = 'shining_settings_tab';
export const SETTINGS_TAB_EVENT = 'shining-settings-tab';

export function openSettingsTab(tab: SettingsTab) {
  try {
    localStorage.setItem(SETTINGS_TAB_KEY, tab);
  } catch {
    // Ignore storage failures; the drawer still opens on the requested tab.
  }
  window.dispatchEvent(new CustomEvent<SettingsTab>(SETTINGS_TAB_EVENT, { detail: tab }));
  const { isSettingsOpen, toggleSettings } = useLayoutStore.getState();
  if (!isSettingsOpen) toggleSettings();
}
