import { useLayoutStore } from '../store/layoutStore';

export type ProductivityTab = 'todo' | 'notes' | 'pomodoro';

export const PRODUCTIVITY_TAB_KEY = 'shining_productivity_tab';
export const PRODUCTIVITY_TAB_EVENT = 'shining-productivity-tab';

export function openProductivityTab(tab: ProductivityTab, noteId?: string) {
  if (tab === 'notes' && typeof noteId === 'string' && noteId.trim().length > 0) {
    useLayoutStore.getState().setActiveNoteId(noteId.trim());
  }
  try {
    localStorage.setItem(PRODUCTIVITY_TAB_KEY, tab);
  } catch {
    // Ignore storage failures.
  }
  window.dispatchEvent(new CustomEvent<ProductivityTab>(PRODUCTIVITY_TAB_EVENT, { detail: tab }));
  useLayoutStore.getState().setProductivityOpen(true);
}
