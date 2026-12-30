import { create } from 'zustand';
import { persist, createJSONStorage, type StateStorage } from 'zustand/middleware';
import storage, {
  LAYOUT_STORAGE_KEY,
  hasPendingWrites,
  subscribeStorageChange,
} from '../utils/storage';
import {
  DEFAULT_APPEARANCE,
  DEFAULT_GENERAL_CONFIG,
  DEFAULT_ITEM_SIZES,
  DEFAULT_NOTE_ID,
  DEFAULT_POMODORO_SETTINGS,
  DEFAULT_PRODUCTIVITY_STATE,
  DEFAULT_WALLPAPER_SETTINGS,
  DEFAULT_WIDGET_SETTINGS,
  MAX_NOTE_TITLE_LENGTH,
  NOTE_TINTS,
  PERSIST_VERSION,
  createDefaultNoteItem,
  migrateLayoutState,
  normalizePageMeta,
  sanitizePageIcon,
  sanitizePageName,
  type AppearanceSettings,
  type CountdownEvent,
  type GeneralConfig,
  type NoteItem,
  type NoteTint,
  type PageIcon,
  type PageMeta,
  type PomodoroPhase,
  type ProductivityState,
  type ShortcutLaunchHistory,
  type ShortcutLaunchRecord,
  type TodoItem,
  type WallpaperSettings,
  type WidgetSettings,
} from './migrations';
import {
  completePomodoroPhase,
  getPhaseDurationMs,
  pausePomodoro,
  reconcilePomodoro,
  resetPomodoro,
  startPomodoro,
  switchPomodoroPhase as switchPomodoroPhaseState,
  syncPomodoroAlarm,
} from '../widgets/pomodoro/pomodoroTimer';
import { toggleChecklistLine } from '../widgets/notes/markdownChecklist';
import {
  DEFAULT_HABIT_ICON,
  formatLocalDateKey,
  isValidDateKey,
  pruneOldCheckIns,
} from '../widgets/habit/habitUtils';
import {
  findNearestFree,
  obstaclesFor,
  placeNewItem,
  resizeItem as resizeItemInPages,
  togglePinned as togglePinnedInPages,
} from '../layout/placement';
import { toast } from './toastStore';
import {
  MAX_SHORTCUT_LAUNCH_HISTORY,
  pruneAndCapLaunchHistory,
  recordLaunchInHistory,
} from '../utils/shortcutFrecency';
import {
  getWorkspaceTemplate,
  type WorkspaceTemplateId,
} from '../data/workspaceTemplates';

export {
  DEFAULT_APPEARANCE,
  DEFAULT_GENERAL_CONFIG,
  DEFAULT_POMODORO_SETTINGS,
  DEFAULT_PRODUCTIVITY_STATE,
  DEFAULT_WALLPAPER_SETTINGS,
  DEFAULT_WIDGET_SETTINGS,
  MAX_SHORTCUT_LAUNCH_HISTORY,
};
export type {
  NoteItem,
  NoteTint,
  PageIcon,
  ShortcutLaunchHistory,
  ShortcutLaunchRecord,
  PageMeta,
  PomodoroPhase,
  WallpaperSettings,
};

export type ShortcutIconMode = 'auto' | 'letter' | 'text' | 'emoji' | 'manual';

/** Settings that select a library; changing any of them cancels "固定这张" (DESIGN §13.6). */
const GALLERY_KEYS = [
  'source',
  'bingMarket',
  'unsplashTopic',
  'unsplashCustom',
  'unsplashOrder',
  'wallhavenTopic',
  'wallhavenCustom',
  'wallhavenRange',
] as const satisfies readonly (keyof WallpaperSettings)[];

export interface FolderShortcutItem {
  id: string;
  title?: string;
  url?: string;
  iconUrl?: string;
  base64Icon?: string;
  iconMode?: ShortcutIconMode;
  iconText?: string;
  iconBgColor?: string;
  iconEmoji?: string;
}

export interface LayoutItemData {
  variant?: string;
  noteId?: string;
  title?: string;
  url?: string;
  iconUrl?: string;
  base64Icon?: string;
  iconMode?: ShortcutIconMode;
  iconText?: string;
  iconBgColor?: string;
  iconEmoji?: string;
  items?: FolderShortcutItem[];
  countdownEvents?: CountdownEvent[];
  [key: string]: unknown;
}

export type WidgetType =
  | 'clock'
  | 'world-clock'
  | 'search'
  | 'weather'
  | 'calendar'
  | 'countdown'
  | 'time-progress'
  | 'todo'
  | 'note'
  | 'pomodoro'
  | 'habit'
  | 'shortcut'
  | 'folder'
  | string;

export interface LayoutItem {
  i: string;
  x: number;
  y: number;
  w: number;
  h: number;
  minW?: number;
  minH?: number;
  type: WidgetType;
  data?: LayoutItemData;
  pinned?: boolean;
}

interface FolderShortcutDragState {
  folderId: string;
  shortcutId: string;
}

export type ContextMenuTarget =
  | {
      type: 'layout-item';
      itemId: string;
    }
  | {
      type: 'folder-shortcut';
      folderId: string;
      shortcutId: string;
    };

export type ShortcutMoveSource = ContextMenuTarget;

interface FolderShortcutEditTarget {
  folderId: string;
  shortcutId: string;
}

export interface CountdownEditorTarget {
  widgetId: string;
  eventId?: string;
}

interface LayoutState {
  pages: LayoutItem[][];
  pageMeta: PageMeta[];
  currentPage: number;

  isEditMode: boolean;
  isZenMode: boolean;
  isSettingsOpen: boolean;
  isProductivityOpen: boolean;
  isAddShortcutOpen: boolean;
  isDeletePageDialogOpen: boolean;
  isCommandPaletteOpen: boolean;
  isShortcutHelpOpen: boolean;
  contextMenuTarget: ContextMenuTarget | null;
  editingWidgetId: string | null;
  editingFolderShortcut: FolderShortcutEditTarget | null;
  editingCountdownTarget: CountdownEditorTarget | null;
  pendingAddPosition: { x: number; y: number } | null;
  pendingShortcutData: { url: string; title: string } | null;
  pendingShortcutFolderId: string | null;
  pendingFolderRenameId: string | null;
  openFolderId: string | null;
  draggingFolderShortcut: FolderShortcutDragState | null;

  wallpaper: WallpaperSettings;
  appearance: AppearanceSettings;
  widgets: WidgetSettings;
  productivity: ProductivityState;
  shortcutLaunchHistory: ShortcutLaunchHistory;

  general: GeneralConfig;

  updateLayout: (newLayout: LayoutItem[]) => void;
  setEditMode: (isEditMode: boolean) => void;
  toggleEditMode: () => void;
  setZenMode: (enabled: boolean) => void;
  toggleZenMode: () => void;
  toggleSettings: () => void;
  toggleProductivity: () => void;
  setProductivityOpen: (isOpen: boolean) => void;
  toggleAddShortcut: () => void;
  setCommandPaletteOpen: (isOpen: boolean) => void;
  toggleCommandPalette: () => void;
  setShortcutHelpOpen: (isOpen: boolean) => void;
  toggleShortcutHelp: () => void;
  setContextMenuTarget: (target: ContextMenuTarget | null) => void;
  setEditingWidgetId: (id: string | null) => void;
  setEditingFolderShortcut: (target: FolderShortcutEditTarget | null) => void;
  setEditingCountdownTarget: (target: CountdownEditorTarget | null) => void;
  setPendingAddPosition: (pos: { x: number; y: number } | null) => void;
  setPendingShortcutData: (data: { url: string; title: string } | null) => void;
  setPendingShortcutFolderId: (folderId: string | null) => void;
  setPendingFolderRenameId: (id: string | null) => void;
  setOpenFolderId: (id: string | null) => void;
  setDraggingFolderShortcut: (dragState: FolderShortcutDragState | null) => void;
  addItem: (item: LayoutItem, targetPageIndex?: number) => boolean;
  addShortcutToFolder: (folderId: string, shortcut: FolderShortcutItem) => boolean;
  editItem: (id: string, data: Partial<LayoutItemData>) => void;
  updateFolderShortcut: (
    folderId: string,
    shortcutId: string,
    data: Partial<FolderShortcutItem>,
  ) => void;
  changeVariant: (id: string, variant: string, w: number, h: number) => void;
  removeItem: (id: string) => void;
  removeShortcutFromFolder: (folderId: string, shortcutId: string) => void;
  mergeItemsIntoFolder: (sourceId: string, targetId: string) => void;
  extractShortcutFromFolder: (
    folderId: string,
    shortcutId: string,
    desiredPosition?: { x: number; y: number },
  ) => void;
  moveShortcutToPage: (source: ShortcutMoveSource, targetPageIndex: number) => boolean;
  moveShortcutToFolder: (source: ShortcutMoveSource, targetFolderId: string) => boolean;

  setCurrentPage: (page: number) => void;
  addPage: () => void;
  addPageFromTemplate: (templateId: WorkspaceTemplateId) => boolean;
  reorderPage: (fromIndex: number, toIndex: number) => boolean;
  removePage: (pageIndex: number) => void;
  updatePageMeta: (pageIndex: number, patch: { name?: string; icon?: PageIcon | null }) => void;
  toggleDeletePageDialog: () => void;
  togglePinned: (itemId: string) => void;
  getVisibleLayout: () => LayoutItem[];
  hasNonPinnedItems: (pageIndex: number) => boolean;

  setWallpaperSettings: (config: Partial<WallpaperSettings>) => void;
  setAppearance: (config: Partial<AppearanceSettings>) => void;
  setWidgetSettings: (config: {
    clock?: Partial<WidgetSettings['clock']>;
    worldClock?: Partial<WidgetSettings['worldClock']>;
    weather?: Partial<WidgetSettings['weather']>;
    search?: Partial<WidgetSettings['search']>;
    calendar?: Partial<WidgetSettings['calendar']>;
    pomodoro?: Partial<WidgetSettings['pomodoro']>;
    showFocusGlance?: boolean;
  }) => void;

  setDailyFocus: (text: string) => void;
  toggleDailyFocusCompleted: () => void;
  addTodo: (text: string) => void;
  updateTodoText: (id: string, text: string) => void;
  reorderTodo: (id: string, direction: 'up' | 'down') => void;
  toggleTodo: (id: string) => void;
  removeTodo: (id: string) => void;
  clearCompletedTodos: () => void;
  promoteTodoToFocus: (
    id: string,
    options?: { startPomodoro?: boolean; nowMs?: number },
  ) => void;
  addHabit: (name: string, icon?: string) => void;
  toggleHabitCheckIn: (id: string, dateKey?: string) => void;
  renameHabit: (id: string, name: string, icon?: string) => void;
  removeHabit: (id: string) => void;
  setNotes: (notes: string) => void;
  appendNote: (text: string) => void;
  createNote: (options?: { title?: string; content?: string; tint?: NoteTint }) => string;
  updateNote: (
    id: string,
    patch: Partial<Pick<NoteItem, 'title' | 'content' | 'tint'>>,
  ) => void;
  deleteNote: (id: string) => void;
  setActiveNoteId: (id: string) => void;
  toggleNoteCheckbox: (lineIndex: number, noteId?: string) => void;
  recordShortcutLaunch: (shortcutId: string, nowMs?: number) => void;
  startPomodoroTimer: (nowMs?: number) => void;
  pausePomodoroTimer: (nowMs?: number) => void;
  resetPomodoroTimer: (nowMs?: number) => void;
  switchPomodoroPhase: (phase: PomodoroPhase, nowMs?: number) => void;
  skipPomodoroPhase: (nowMs?: number) => PomodoroPhase;
  setPomodoroFocusLabel: (label: string) => void;
  reconcilePomodoroTimer: (nowMs?: number) => PomodoroPhase | null;

  hasHydrated: boolean;
  setHydrated: (state: boolean) => void;
  setGeneralConfig: (config: Partial<GeneralConfig>) => void;
}

export const MAX_PAGES = 5;

let templateItemSeq = 0;

function ensureNoteItems(productivity: ProductivityState): NoteItem[] {
  const items = Array.isArray(productivity.noteItems) ? productivity.noteItems : [];
  if (items.length === 0) {
    return [createDefaultNoteItem(typeof productivity.notes === 'string' ? productivity.notes : '', 0)];
  }
  const legacyNotes = typeof productivity.notes === 'string' ? productivity.notes : '';
  if (legacyNotes.length > 0) {
    const defaultIndex = items.findIndex((item) => item.id === DEFAULT_NOTE_ID);
    if (defaultIndex !== -1 && items[defaultIndex].content === '') {
      return items.map((item, idx) =>
        idx === defaultIndex ? { ...item, content: legacyNotes } : item,
      );
    }
  }
  return items;
}

function getPrimaryNote(noteItems: NoteItem[]): NoteItem {
  return noteItems.find((item) => item.id === DEFAULT_NOTE_ID) ?? noteItems[0];
}

function getFolderItems(item: LayoutItem): FolderShortcutItem[] {
  return Array.isArray(item.data?.items) ? item.data.items : [];
}

function createFolderShortcutItem(item: LayoutItem): FolderShortcutItem | null {
  if (item.type !== 'shortcut') return null;

  return {
    id: item.i,
    title: item.data?.title,
    url: item.data?.url,
    iconUrl: item.data?.iconUrl,
    base64Icon: item.data?.base64Icon,
    iconMode: item.data?.iconMode,
    iconText: item.data?.iconText,
    iconBgColor: item.data?.iconBgColor,
    iconEmoji: item.data?.iconEmoji,
  };
}

function createShortcutLayoutItem(
  shortcut: FolderShortcutItem,
  position: { x: number; y: number },
  pinned?: boolean,
): LayoutItem {
  return {
    i: shortcut.id,
    x: position.x,
    y: position.y,
    w: 1,
    h: 1,
    minW: 1,
    minH: 1,
    type: 'shortcut',
    pinned,
    data: {
      title: shortcut.title,
      url: shortcut.url,
      iconUrl: shortcut.iconUrl,
      base64Icon: shortcut.base64Icon,
      iconMode: shortcut.iconMode,
      iconText: shortcut.iconText,
      iconBgColor: shortcut.iconBgColor,
      iconEmoji: shortcut.iconEmoji,
    },
  };
}

function buildAutoFolderTitle(pageItems: LayoutItem[]): string {
  const baseTitle = '文件夹';
  const existingTitles = new Set(
    pageItems
      .filter((item) => item.type === 'folder')
      .map((item) => item.data?.title?.trim())
      .filter((title): title is string => Boolean(title)),
  );

  if (!existingTitles.has(baseTitle)) {
    return baseTitle;
  }

  let index = 2;
  while (existingTitles.has(`${baseTitle} ${index}`)) {
    index += 1;
  }

  return `${baseTitle} ${index}`;
}

function findItemLocation(pages: LayoutItem[][], itemId: string) {
  for (let pageIndex = 0; pageIndex < pages.length; pageIndex += 1) {
    const itemIndex = pages[pageIndex].findIndex((item) => item.i === itemId);
    if (itemIndex !== -1) {
      return {
        pageIndex,
        itemIndex,
        item: pages[pageIndex][itemIndex],
      };
    }
  }

  return null;
}

function cloneLayoutItem(item: LayoutItem): LayoutItem {
  return {
    ...item,
    data: item.data
      ? {
          ...item.data,
          items: Array.isArray(item.data.items)
            ? item.data.items.map((shortcut) => ({ ...shortcut }))
            : item.data.items,
          countdownEvents: Array.isArray(item.data.countdownEvents)
            ? item.data.countdownEvents.map((event) => ({ ...event }))
            : item.data.countdownEvents,
        }
      : undefined,
  };
}

function getItemLabel(item: LayoutItem): string {
  const title = item.data?.title?.trim();
  if (title) return title;
  switch (item.type) {
    case 'clock':
      return '时钟';
    case 'world-clock':
      return '世界时钟';
    case 'search':
      return '搜索栏';
    case 'weather':
      return '天气';
    case 'calendar':
      return '日历';
    case 'countdown':
      return '倒数日';
    case 'time-progress':
      return '时间进度';
    case 'todo':
      return '待办清单';
    case 'note':
      return '便签';
    case 'pomodoro':
      return '番茄钟';
    case 'habit':
      return '习惯打卡';
    case 'folder':
      return '文件夹';
    case 'shortcut':
      return '快捷方式';
    default:
      return '组件';
  }
}

/** v0.3.1 default page on the 16-column grid (DESIGN §10.1). */
const DEFAULT_PAGE: LayoutItem[] = [
  { i: 'clock', x: 2, y: 0, w: 2, h: 2, type: 'clock', pinned: true },
  {
    i: 'search',
    x: 5,
    y: 0,
    w: 8,
    h: 1,
    type: 'search',
    pinned: true,
    data: { variant: 'default' },
  },
  { i: 'weather', x: 14, y: 0, w: 2, h: 2, type: 'weather', pinned: true },
];

const partializeLayoutState = (state: LayoutState) => ({
  pages: state.pages,
  pageMeta: state.pageMeta,
  isZenMode: state.isZenMode,
  wallpaper: state.wallpaper,
  appearance: state.appearance,
  widgets: state.widgets,
  productivity: state.productivity,
  shortcutLaunchHistory: state.shortcutLaunchHistory,
  general: state.general,
});

function collectShortcutIds(pages: readonly (readonly LayoutItem[])[]): Set<string> {
  const ids = new Set<string>();
  for (const page of pages) {
    for (const item of page) {
      if (item.type === 'shortcut') {
        ids.add(item.i);
      } else if (item.type === 'folder') {
        for (const child of getFolderItems(item)) {
          ids.add(child.id);
        }
      }
    }
  }
  return ids;
}

function removeHistoryIds(
  history: ShortcutLaunchHistory,
  idsToRemove: readonly string[],
): { nextHistory: ShortcutLaunchHistory; removed: ShortcutLaunchHistory } {
  if (idsToRemove.length === 0) {
    return { nextHistory: history, removed: {} };
  }
  let changed = false;
  const removed: ShortcutLaunchHistory = {};
  for (const id of idsToRemove) {
    if (Object.prototype.hasOwnProperty.call(history, id)) {
      removed[id] = history[id];
      changed = true;
    }
  }
  if (!changed) {
    return { nextHistory: history, removed };
  }
  const removeSet = new Set(idsToRemove);
  const nextHistory: ShortcutLaunchHistory = {};
  for (const [id, record] of Object.entries(history)) {
    if (!removeSet.has(id)) {
      nextHistory[id] = record;
    }
  }
  return { nextHistory, removed };
}

/**
 * Snapshot of the canonical serialized persisted slice from the most recent rehydration.
 * Skips redundant writes when non-persisted fields (e.g. `currentPage` or UI flags) change
 * even if the stored blob still carried legacy keys such as `currentPage`.
 */
let lastRehydratedJson: string | null = null;
let lastRawFromStorage: string | null = null;

const rawMatchesCanonicalIgnoringCurrentPage = (
  raw: string | null,
  canonicalJson: string,
): boolean => {
  if (raw === null) return false;
  if (raw === canonicalJson) return true;
  try {
    const parsed = JSON.parse(raw) as { state?: Record<string, unknown>; version?: unknown } | null;
    if (
      !parsed ||
      parsed.version !== PERSIST_VERSION ||
      !parsed.state ||
      typeof parsed.state !== 'object' ||
      !('currentPage' in parsed.state)
    ) {
      return false;
    }
    const { currentPage: _ignored, ...restState } = parsed.state;
    void _ignored;
    return JSON.stringify({ ...parsed, state: restState }) === canonicalJson;
  } catch {
    return false;
  }
};

const layoutStorage: StateStorage = {
  getItem: async (name) => {
    const raw = await storage.getItem(name);
    lastRawFromStorage = typeof raw === 'string' ? raw : null;
    return raw;
  },
  setItem: (name, value) => {
    if (lastRehydratedJson !== null && value === lastRehydratedJson) {
      return;
    }
    lastRehydratedJson = null;
    return storage.setItem(name, value);
  },
  removeItem: (name) => {
    lastRehydratedJson = null;
    lastRawFromStorage = null;
    return storage.removeItem(name);
  },
};

const UNSAFE_MERGE_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export const mergePersistedLayoutState = (persisted: unknown, current: LayoutState): LayoutState => {
  const migrated = migrateLayoutState(persisted, PERSIST_VERSION);
  const currentRecord = current as unknown as Record<string, unknown>;
  const mergedRecord: Record<string, unknown> = { ...currentRecord };

  for (const [key, value] of Object.entries(migrated)) {
    if (UNSAFE_MERGE_KEYS.has(key)) continue;
    if (value === undefined) continue;
    if (typeof currentRecord[key] === 'function') continue;
    mergedRecord[key] = value;
  }

  const nextPages = Array.isArray(mergedRecord.pages)
    ? (mergedRecord.pages as LayoutItem[][])
    : current.pages;
  mergedRecord.pageMeta = normalizePageMeta(
    migrated.pageMeta ?? current.pageMeta,
    nextPages.length,
  );
  const maxPageIndex = Math.max(0, nextPages.length - 1);
  mergedRecord.currentPage = Math.min(Math.max(0, current.currentPage), maxPageIndex);

  return mergedRecord as unknown as LayoutState;
};

export const useLayoutStore = create<LayoutState>()(
  persist(
    (set, get) => ({
      pages: [DEFAULT_PAGE],
      pageMeta: [{ name: '' }],
      currentPage: 0,
      isEditMode: false,
      isZenMode: false,
      isSettingsOpen: false,
      isProductivityOpen: false,
      isAddShortcutOpen: false,
      isDeletePageDialogOpen: false,
      isCommandPaletteOpen: false,
      isShortcutHelpOpen: false,
      contextMenuTarget: null,
      editingWidgetId: null,
      editingFolderShortcut: null,
      editingCountdownTarget: null,
      pendingAddPosition: null,
      pendingShortcutData: null,
      pendingShortcutFolderId: null,
      pendingFolderRenameId: null,
      openFolderId: null,
      draggingFolderShortcut: null,

      wallpaper: { ...DEFAULT_WALLPAPER_SETTINGS },
      appearance: { ...DEFAULT_APPEARANCE },
      widgets: {
        clock: { ...DEFAULT_WIDGET_SETTINGS.clock },
        worldClock: {
          cities: DEFAULT_WIDGET_SETTINGS.worldClock.cities.map((city) => ({ ...city })),
        },
        weather: { ...DEFAULT_WIDGET_SETTINGS.weather },
        search: { ...DEFAULT_WIDGET_SETTINGS.search },
        calendar: { ...DEFAULT_WIDGET_SETTINGS.calendar },
        pomodoro: { ...DEFAULT_WIDGET_SETTINGS.pomodoro },
        showFocusGlance: DEFAULT_WIDGET_SETTINGS.showFocusGlance,
      },
      productivity: {
        ...DEFAULT_PRODUCTIVITY_STATE,
        todos: [],
        noteItems: DEFAULT_PRODUCTIVITY_STATE.noteItems.map((item) => ({ ...item })),
        pomodoro: { ...DEFAULT_PRODUCTIVITY_STATE.pomodoro },
      },
      shortcutLaunchHistory: {},
      hasHydrated: false,

      general: DEFAULT_GENERAL_CONFIG,

      getVisibleLayout: () => {
        const { pages, currentPage } = get();
        const pinnedItems = pages[0]?.filter((item) => item.pinned) || [];
        const currentPageItems = (pages[currentPage] || []).filter((item) => !item.pinned);
        return [...pinnedItems, ...currentPageItems];
      },

      hasNonPinnedItems: (pageIndex: number) => {
        const { pages } = get();
        if (pageIndex < 0 || pageIndex >= pages.length) return false;
        return pages[pageIndex].some((item) => !item.pinned);
      },

      updateLayout: (newLayout) => {
        const { pages, currentPage } = get();
        const newPages = [...pages];
        const pinnedItems = newLayout.filter((item) => item.pinned);
        const nonPinnedItems = newLayout.filter((item) => !item.pinned);

        if (currentPage === 0) {
          newPages[0] = newLayout;
        } else {
          newPages[0] = newPages[0].map((item) => {
            if (item.pinned) {
              const updated = pinnedItems.find((pinnedItem) => pinnedItem.i === item.i);
              return updated || item;
            }
            return item;
          });
          newPages[currentPage] = nonPinnedItems;
        }

        set({ pages: newPages });
      },

      setEditMode: (isEditMode) =>
        set((state) =>
          isEditMode ? { isEditMode: true, isZenMode: false } : { isEditMode: false, isZenMode: state.isZenMode },
        ),
      toggleEditMode: () =>
        set((state) =>
          state.isEditMode ? { isEditMode: false } : { isEditMode: true, isZenMode: false },
        ),
      setZenMode: (enabled) =>
        set(() =>
          enabled
            ? {
                isZenMode: true,
                isEditMode: false,
                contextMenuTarget: null,
                openFolderId: null,
                editingCountdownTarget: null,
              }
            : { isZenMode: false },
        ),
      toggleZenMode: () =>
        set((state) =>
          state.isZenMode
            ? { isZenMode: false }
            : {
                isZenMode: true,
                isEditMode: false,
                contextMenuTarget: null,
                openFolderId: null,
                editingCountdownTarget: null,
              },
        ),
      toggleSettings: () =>
        set((state) =>
          state.isSettingsOpen
            ? { isSettingsOpen: false }
            : { isSettingsOpen: true, isProductivityOpen: false },
        ),
      toggleProductivity: () =>
        set((state) =>
          state.isProductivityOpen
            ? { isProductivityOpen: false }
            : { isProductivityOpen: true, isSettingsOpen: false },
        ),
      setProductivityOpen: (isOpen) =>
        set(() =>
          isOpen
            ? { isProductivityOpen: true, isSettingsOpen: false }
            : { isProductivityOpen: false },
        ),
      toggleAddShortcut: () => set((state) => ({ isAddShortcutOpen: !state.isAddShortcutOpen })),
      setCommandPaletteOpen: (isOpen) =>
        set((state) =>
          isOpen
            ? {
                isCommandPaletteOpen: true,
                isShortcutHelpOpen: false,
                openFolderId: null,
                contextMenuTarget: null,
              }
            : {
                isCommandPaletteOpen: false,
                openFolderId: state.openFolderId,
                contextMenuTarget: state.contextMenuTarget,
              },
        ),
      toggleCommandPalette: () =>
        set((state) =>
          state.isCommandPaletteOpen
            ? { isCommandPaletteOpen: false }
            : {
                isCommandPaletteOpen: true,
                isShortcutHelpOpen: false,
                openFolderId: null,
                contextMenuTarget: null,
              },
        ),
      setShortcutHelpOpen: (isOpen) =>
        set((state) =>
          isOpen
            ? {
                isShortcutHelpOpen: true,
                isCommandPaletteOpen: false,
                openFolderId: null,
                contextMenuTarget: null,
              }
            : {
                isShortcutHelpOpen: false,
                openFolderId: state.openFolderId,
                contextMenuTarget: state.contextMenuTarget,
              },
        ),
      toggleShortcutHelp: () =>
        set((state) =>
          state.isShortcutHelpOpen
            ? { isShortcutHelpOpen: false }
            : {
                isShortcutHelpOpen: true,
                isCommandPaletteOpen: false,
                openFolderId: null,
                contextMenuTarget: null,
              },
        ),
      toggleDeletePageDialog: () => set((state) => ({ isDeletePageDialogOpen: !state.isDeletePageDialogOpen })),
      setContextMenuTarget: (target) => set({ contextMenuTarget: target }),
      setEditingWidgetId: (id) => set({ editingWidgetId: id }),
      setEditingFolderShortcut: (target) => set({ editingFolderShortcut: target }),
      setEditingCountdownTarget: (target) => set({ editingCountdownTarget: target }),
      setPendingAddPosition: (pos) => set({ pendingAddPosition: pos }),
      setPendingShortcutData: (data) => set({ pendingShortcutData: data }),
      setPendingShortcutFolderId: (folderId) => set({ pendingShortcutFolderId: folderId }),
      setPendingFolderRenameId: (id) => set({ pendingFolderRenameId: id }),
      setOpenFolderId: (id) =>
        set((state) => ({
          openFolderId: id,
          pendingFolderRenameId:
            id && state.pendingFolderRenameId === id ? state.pendingFolderRenameId : null,
        })),
      setDraggingFolderShortcut: (dragState) => set({ draggingFolderShortcut: dragState }),

      addItem: (item, targetPageIndex) => {
        const { pages, currentPage } = get();
        const pageIndex = targetPageIndex ?? currentPage;
        if (pageIndex < 0 || pageIndex >= pages.length) {
          return false;
        }
        const desired =
          Number.isFinite(item.x) && Number.isFinite(item.y)
            ? { x: item.x, y: item.y }
            : undefined;
        const position = placeNewItem(pages, pageIndex, item.w, item.h, desired);

        if (!position) {
          toast(
            targetPageIndex !== undefined && targetPageIndex !== currentPage
              ? '目标页面空间不足'
              : '当前页已满，请新建页面',
            { tone: 'error' },
          );
          return false;
        }

        const newPages = pages.map((page) => [...page]);
        newPages[pageIndex] = [
          ...(newPages[pageIndex] ?? []),
          { ...item, ...position, pinned: false },
        ];
        set({ pages: newPages });
        return true;
      },

      addShortcutToFolder: (folderId, shortcut) => {
        const { pages } = get();
        const folderLocation = findItemLocation(pages, folderId);
        if (!folderLocation || folderLocation.item.type !== 'folder') {
          return false;
        }

        const nextPages = pages.map((page, pageIndex) =>
          pageIndex !== folderLocation.pageIndex
            ? page
            : page.map((item) =>
                item.i === folderId
                  ? {
                      ...item,
                      data: {
                        ...item.data,
                        items: [...getFolderItems(item), { ...shortcut }],
                      },
                    }
                  : item,
              ),
        );
        set({ pages: nextPages });
        return true;
      },

      editItem: (id, data) => {
        const { pages } = get();
        const newPages = pages.map((page) =>
          page.map((item) =>
            item.i === id ? { ...item, data: { ...item.data, ...data } } : item,
          ),
        );
        set({ pages: newPages });
      },

      updateFolderShortcut: (folderId, shortcutId, data) => {
        set((state) => {
          const folderLocation = findItemLocation(state.pages, folderId);
          if (!folderLocation || folderLocation.item.type !== 'folder') {
            return {};
          }

          const folderItems = getFolderItems(folderLocation.item);
          if (!folderItems.some((item) => item.id === shortcutId)) {
            return {};
          }

          const nextPages = state.pages.map((page, pageIndex) =>
            pageIndex !== folderLocation.pageIndex
              ? page
              : page.map((item) =>
                  item.i === folderId
                    ? {
                        ...item,
                        data: {
                          ...item.data,
                          items: folderItems.map((folderShortcut) =>
                            folderShortcut.id === shortcutId
                              ? { ...folderShortcut, ...data }
                              : folderShortcut,
                          ),
                        },
                      }
                    : item,
                ),
          );

          return { pages: nextPages };
        });
      },

      changeVariant: (id, variant, w, h) => {
        const { pages, currentPage } = get();
        const result = resizeItemInPages(pages, id, w, h, currentPage);

        if (!result.ok) {
          toast('当前页空间不足，无法切换为该样式', { tone: 'error' });
          return;
        }

        set({
          pages: result.pages.map((page) =>
            page.map((item) =>
              item.i === id ? { ...item, data: { ...item.data, variant } } : item,
            ),
          ),
        });
      },

      removeItem: (id) => {
        const { pages, shortcutLaunchHistory } = get();
        const location = findItemLocation(pages, id);
        if (!location) return;

        const snapshot = cloneLayoutItem(location.item);
        const sourcePageIndex = location.pageIndex;
        const newPages = pages.map((page) => page.filter((item) => item.i !== id));
        const deletedShortcutIds =
          snapshot.type === 'shortcut'
            ? [snapshot.i]
            : snapshot.type === 'folder'
              ? getFolderItems(snapshot).map((child) => child.id)
              : [];
        const { nextHistory, removed: removedHistory } = removeHistoryIds(
          shortcutLaunchHistory,
          deletedShortcutIds,
        );
        set((state) => ({
          pages: newPages,
          shortcutLaunchHistory: nextHistory,
          openFolderId: state.openFolderId === id ? null : state.openFolderId,
          pendingFolderRenameId:
            state.pendingFolderRenameId === id ? null : state.pendingFolderRenameId,
          pendingShortcutFolderId:
            state.pendingShortcutFolderId === id ? null : state.pendingShortcutFolderId,
          contextMenuTarget:
            state.contextMenuTarget?.type === 'layout-item' && state.contextMenuTarget.itemId === id
              ? null
              : state.contextMenuTarget,
          editingWidgetId: state.editingWidgetId === id ? null : state.editingWidgetId,
          editingCountdownTarget:
            state.editingCountdownTarget?.widgetId === id ? null : state.editingCountdownTarget,
          draggingFolderShortcut:
            state.draggingFolderShortcut?.folderId === id ? null : state.draggingFolderShortcut,
        }));

        toast(`已删除「${getItemLabel(snapshot)}」`, {
          actionLabel: '撤销',
          onAction: () => {
            const { pages: currentPages, shortcutLaunchHistory: currentHistory } = get();
            if (currentPages.length === 0) return;
            if (findItemLocation(currentPages, snapshot.i)) return;

            const restoredHistory =
              Object.keys(removedHistory).length > 0
                ? pruneAndCapLaunchHistory(
                    { ...removedHistory, ...currentHistory },
                    undefined,
                    MAX_SHORTCUT_LAUNCH_HISTORY,
                  )
                : currentHistory;

            const targetPageIndex = Math.min(Math.max(0, sourcePageIndex), currentPages.length - 1);
            const desired = { x: snapshot.x, y: snapshot.y };

            if (snapshot.pinned) {
              const obstacles = obstaclesFor(currentPages, { i: snapshot.i, pinned: true }, 0);
              const pinnedPos = findNearestFree(obstacles, snapshot.w, snapshot.h, desired);

              if (pinnedPos) {
                const nextPages = currentPages.map((page) => [...page]);
                nextPages[0] = [
                  ...(nextPages[0] ?? []),
                  { ...cloneLayoutItem(snapshot), ...pinnedPos, pinned: true },
                ];
                set({ pages: nextPages, shortcutLaunchHistory: restoredHistory });
                return;
              }
            }

            const position = placeNewItem(
              currentPages,
              targetPageIndex,
              snapshot.w,
              snapshot.h,
              desired,
            );

            if (!position) {
              toast('当前页已满，无法撤销删除', { tone: 'error' });
              return;
            }

            const nextPages = currentPages.map((page) => [...page]);
            nextPages[targetPageIndex] = [
              ...(nextPages[targetPageIndex] ?? []),
              { ...cloneLayoutItem(snapshot), ...position, pinned: false },
            ];
            set({ pages: nextPages, shortcutLaunchHistory: restoredHistory });
          },
        });
      },

      removeShortcutFromFolder: (folderId, shortcutId) => {
        set((state) => {
          const folderLocation = findItemLocation(state.pages, folderId);
          if (!folderLocation || folderLocation.item.type !== 'folder') {
            return {};
          }

          const folderItem = folderLocation.item;
          const folderItems = getFolderItems(folderItem);
          const remainingShortcuts = folderItems.filter((item) => item.id !== shortcutId);

          if (remainingShortcuts.length === folderItems.length) {
            return {};
          }

          const pageIndex = folderLocation.pageIndex;
          const nextPages = [...state.pages];
          const pageWithoutFolder = nextPages[pageIndex].filter((item) => item.i !== folderId);
          const { nextHistory } = removeHistoryIds(state.shortcutLaunchHistory, [shortcutId]);
          const nextState: Partial<LayoutState> = {
            shortcutLaunchHistory: nextHistory,
            contextMenuTarget:
              state.contextMenuTarget?.type === 'folder-shortcut' &&
              state.contextMenuTarget.folderId === folderId &&
              state.contextMenuTarget.shortcutId === shortcutId
                ? null
                : state.contextMenuTarget,
            editingFolderShortcut:
              state.editingFolderShortcut?.folderId === folderId &&
              state.editingFolderShortcut.shortcutId === shortcutId
                ? null
                : state.editingFolderShortcut,
            draggingFolderShortcut:
              state.draggingFolderShortcut?.folderId === folderId &&
              state.draggingFolderShortcut.shortcutId === shortcutId
                ? null
                : state.draggingFolderShortcut,
          };

          if (remainingShortcuts.length === 0) {
            nextPages[pageIndex] = pageWithoutFolder;
            nextState.pages = nextPages;
            nextState.openFolderId = state.openFolderId === folderId ? null : state.openFolderId;
            return nextState;
          }

          if (remainingShortcuts.length === 1) {
            nextPages[pageIndex] = [
              ...pageWithoutFolder,
              createShortcutLayoutItem(
                remainingShortcuts[0],
                { x: folderItem.x, y: folderItem.y },
                folderItem.pinned,
              ),
            ];
            nextState.pages = nextPages;
            nextState.openFolderId = state.openFolderId === folderId ? null : state.openFolderId;
            return nextState;
          }

          nextPages[pageIndex] = [
            ...pageWithoutFolder,
            {
              ...folderItem,
              data: {
                ...folderItem.data,
                items: remainingShortcuts,
              },
            },
          ];

          nextState.pages = nextPages;
          return nextState;
        });
      },

      mergeItemsIntoFolder: (sourceId, targetId) => {
        set((state) => {
          if (sourceId === targetId) {
            return {};
          }

          const sourceLocation = findItemLocation(state.pages, sourceId);
          const targetLocation = findItemLocation(state.pages, targetId);

          if (!sourceLocation || !targetLocation) {
            return {};
          }

          const sourceItem = sourceLocation.item;
          const targetItem = targetLocation.item;

          if (sourceItem.type !== 'shortcut') {
            return {};
          }

          if (!['shortcut', 'folder'].includes(targetItem.type)) {
            return {};
          }

          if (
            sourceLocation.pageIndex !== targetLocation.pageIndex ||
            Boolean(sourceItem.pinned) !== Boolean(targetItem.pinned)
          ) {
            return {};
          }

          const sourceShortcut = createFolderShortcutItem(sourceItem);
          if (!sourceShortcut) {
            return {};
          }

          const pageIndex = sourceLocation.pageIndex;
          const currentPage = [...state.pages[pageIndex]];
          const newPages = [...state.pages];

          if (targetItem.type === 'shortcut') {
            const targetShortcut = createFolderShortcutItem(targetItem);
            if (!targetShortcut) {
              return {};
            }

            const folderId = `folder-${Date.now()}`;
            const nextPage = currentPage.filter(
              (item) => item.i !== sourceId && item.i !== targetId,
            );
            const folderItem: LayoutItem = {
              i: folderId,
              x: targetItem.x,
              y: targetItem.y,
              w: 1,
              h: 1,
              minW: 1,
              minH: 1,
              type: 'folder',
              pinned: targetItem.pinned,
              data: {
                title: buildAutoFolderTitle(currentPage),
                items: [targetShortcut, sourceShortcut],
              },
            };

            newPages[pageIndex] = [...nextPage, folderItem];

            return {
              pages: newPages,
              openFolderId:
                state.openFolderId === sourceId || state.openFolderId === targetId
                  ? folderId
                  : state.openFolderId,
            };
          }

          const targetFolderItems = getFolderItems(targetItem);
          const mergedPage = currentPage
            .filter((item) => item.i !== sourceId)
            .map((item) =>
              item.i === targetId
                ? {
                    ...item,
                    data: {
                      ...item.data,
                      items: [...targetFolderItems, sourceShortcut],
                    },
                  }
                : item,
            );

          newPages[pageIndex] = mergedPage;
          return { pages: newPages };
        });
      },

      extractShortcutFromFolder: (folderId, shortcutId, desiredPosition) => {
        const { pages } = get();
        const folderLocation = findItemLocation(pages, folderId);
        if (!folderLocation || folderLocation.item.type !== 'folder') return;

        const folderItem = folderLocation.item;
        const folderItems = getFolderItems(folderItem);
        const extractedShortcut = folderItems.find((item) => item.id === shortcutId);
        if (!extractedShortcut) return;

        const remainingShortcuts = folderItems.filter((item) => item.id !== shortcutId);
        const pageIndex = folderLocation.pageIndex;
        const pagesWithoutFolder = pages.map((page, index) =>
          index === pageIndex ? page.filter((item) => item.i !== folderId) : [...page],
        );
        const candidatePages = pagesWithoutFolder.map((page, index) => {
          if (index !== pageIndex) return page;
          if (remainingShortcuts.length === 1) {
            return [
              ...page,
              createShortcutLayoutItem(
                remainingShortcuts[0],
                { x: folderItem.x, y: folderItem.y },
                folderItem.pinned,
              ),
            ];
          }
          if (remainingShortcuts.length > 1) {
            return [
              ...page,
              { ...folderItem, data: { ...folderItem.data, items: remainingShortcuts } },
            ];
          }
          return page;
        });

        const desired = desiredPosition ?? { x: folderItem.x, y: folderItem.y };
        const position = folderItem.pinned
          ? findNearestFree(
              obstaclesFor(candidatePages, { i: extractedShortcut.id, pinned: true }, pageIndex),
              1,
              1,
              desired,
            )
          : placeNewItem(candidatePages, pageIndex, 1, 1, desired);

        if (!position) {
          toast('这里放不下', { tone: 'error' });
          return;
        }

        const nextPages = candidatePages.map((page, index) =>
          index === pageIndex
            ? [...page, createShortcutLayoutItem(extractedShortcut, position, folderItem.pinned)]
            : page,
        );
        const nextState: Partial<LayoutState> = {
          pages: nextPages,
          draggingFolderShortcut: null,
        };
        if (remainingShortcuts.length <= 1) nextState.openFolderId = null;
        set(nextState);
      },

      moveShortcutToPage: (source, targetPageIndex) => {
        const { pages } = get();
        if (targetPageIndex < 0 || targetPageIndex >= pages.length) {
          return false;
        }

        if (source.type === 'layout-item') {
          const sourceLocation = findItemLocation(pages, source.itemId);
          if (!sourceLocation || sourceLocation.item.type !== 'shortcut') {
            return false;
          }

          const sourceItem = sourceLocation.item;
          if (sourceLocation.pageIndex === targetPageIndex && !sourceItem.pinned) {
            return true;
          }

          const candidatePages = pages.map((page, index) =>
            index === sourceLocation.pageIndex
              ? page.filter((item) => item.i !== source.itemId)
              : [...page],
          );

          const position = placeNewItem(candidatePages, targetPageIndex, sourceItem.w, sourceItem.h);
          if (!position) {
            toast('目标页面空间不足', { tone: 'error' });
            return false;
          }

          const movedItem: LayoutItem = {
            ...cloneLayoutItem(sourceItem),
            x: position.x,
            y: position.y,
            pinned: false,
          };
          candidatePages[targetPageIndex] = [...candidatePages[targetPageIndex], movedItem];

          set((state) => ({
            pages: candidatePages,
            contextMenuTarget:
              state.contextMenuTarget?.type === 'layout-item' &&
              state.contextMenuTarget.itemId === source.itemId
                ? null
                : state.contextMenuTarget,
          }));
          return true;
        }

        const folderLocation = findItemLocation(pages, source.folderId);
        if (!folderLocation || folderLocation.item.type !== 'folder') {
          return false;
        }

        const folderItem = folderLocation.item;
        const folderItems = getFolderItems(folderItem);
        const movingShortcut = folderItems.find((item) => item.id === source.shortcutId);
        if (!movingShortcut) {
          return false;
        }

        const remainingShortcuts = folderItems.filter((item) => item.id !== source.shortcutId);
        const sourcePageIndex = folderLocation.pageIndex;
        const candidatePages = pages.map((page, index) => {
          if (index !== sourcePageIndex) return [...page];
          const withoutFolder = page.filter((item) => item.i !== source.folderId);
          if (remainingShortcuts.length === 1) {
            return [
              ...withoutFolder,
              createShortcutLayoutItem(
                remainingShortcuts[0],
                { x: folderItem.x, y: folderItem.y },
                folderItem.pinned,
              ),
            ];
          }
          if (remainingShortcuts.length > 1) {
            return [
              ...withoutFolder,
              {
                ...folderItem,
                data: {
                  ...folderItem.data,
                  items: remainingShortcuts,
                },
              },
            ];
          }
          return withoutFolder;
        });

        const desired =
          targetPageIndex === sourcePageIndex ? { x: folderItem.x, y: folderItem.y } : undefined;
        const position = placeNewItem(candidatePages, targetPageIndex, 1, 1, desired);
        if (!position) {
          toast('目标页面空间不足', { tone: 'error' });
          return false;
        }

        candidatePages[targetPageIndex] = [
          ...candidatePages[targetPageIndex],
          createShortcutLayoutItem(movingShortcut, position, false),
        ];

        set((state) => ({
          pages: candidatePages,
          openFolderId:
            remainingShortcuts.length <= 1 && state.openFolderId === source.folderId
              ? null
              : state.openFolderId,
          contextMenuTarget:
            state.contextMenuTarget?.type === 'folder-shortcut' &&
            state.contextMenuTarget.folderId === source.folderId &&
            state.contextMenuTarget.shortcutId === source.shortcutId
              ? null
              : state.contextMenuTarget,
          editingFolderShortcut:
            state.editingFolderShortcut?.folderId === source.folderId &&
            state.editingFolderShortcut.shortcutId === source.shortcutId
              ? null
              : state.editingFolderShortcut,
          draggingFolderShortcut:
            state.draggingFolderShortcut?.folderId === source.folderId &&
            state.draggingFolderShortcut.shortcutId === source.shortcutId
              ? null
              : state.draggingFolderShortcut,
        }));
        return true;
      },

      moveShortcutToFolder: (source, targetFolderId) => {
        const { pages } = get();
        const targetLocation = findItemLocation(pages, targetFolderId);
        if (!targetLocation || targetLocation.item.type !== 'folder') {
          return false;
        }

        if (source.type === 'layout-item') {
          const sourceLocation = findItemLocation(pages, source.itemId);
          if (!sourceLocation || sourceLocation.item.type !== 'shortcut') {
            return false;
          }

          const movingShortcut = createFolderShortcutItem(sourceLocation.item);
          if (!movingShortcut) {
            return false;
          }

          const nextPages = pages.map((page) => [...page]);
          nextPages[sourceLocation.pageIndex] = nextPages[sourceLocation.pageIndex].filter(
            (item) => item.i !== source.itemId,
          );
          nextPages[targetLocation.pageIndex] = nextPages[targetLocation.pageIndex].map((item) =>
            item.i === targetFolderId
              ? {
                  ...item,
                  data: {
                    ...item.data,
                    items: [...getFolderItems(item), movingShortcut],
                  },
                }
              : item,
          );

          set((state) => ({
            pages: nextPages,
            contextMenuTarget:
              state.contextMenuTarget?.type === 'layout-item' &&
              state.contextMenuTarget.itemId === source.itemId
                ? null
                : state.contextMenuTarget,
          }));
          return true;
        }

        if (source.folderId === targetFolderId) {
          return true;
        }

        const sourceFolderLocation = findItemLocation(pages, source.folderId);
        if (!sourceFolderLocation || sourceFolderLocation.item.type !== 'folder') {
          return false;
        }

        const sourceFolder = sourceFolderLocation.item;
        const sourceItems = getFolderItems(sourceFolder);
        const movingShortcut = sourceItems.find((item) => item.id === source.shortcutId);
        if (!movingShortcut) {
          return false;
        }

        const remainingShortcuts = sourceItems.filter((item) => item.id !== source.shortcutId);
        const nextPages = pages.map((page) => [...page]);

        const sourcePageWithoutFolder = nextPages[sourceFolderLocation.pageIndex].filter(
          (item) => item.i !== source.folderId,
        );
        if (remainingShortcuts.length === 1) {
          nextPages[sourceFolderLocation.pageIndex] = [
            ...sourcePageWithoutFolder,
            createShortcutLayoutItem(
              remainingShortcuts[0],
              { x: sourceFolder.x, y: sourceFolder.y },
              sourceFolder.pinned,
            ),
          ];
        } else if (remainingShortcuts.length > 1) {
          nextPages[sourceFolderLocation.pageIndex] = [
            ...sourcePageWithoutFolder,
            {
              ...sourceFolder,
              data: {
                ...sourceFolder.data,
                items: remainingShortcuts,
              },
            },
          ];
        } else {
          nextPages[sourceFolderLocation.pageIndex] = sourcePageWithoutFolder;
        }

        nextPages[targetLocation.pageIndex] = nextPages[targetLocation.pageIndex].map((item) =>
          item.i === targetFolderId
            ? {
                ...item,
                data: {
                  ...item.data,
                  items: [...getFolderItems(item), { ...movingShortcut }],
                },
              }
            : item,
        );

        set((state) => ({
          pages: nextPages,
          openFolderId:
            remainingShortcuts.length <= 1 && state.openFolderId === source.folderId
              ? null
              : state.openFolderId,
          contextMenuTarget:
            state.contextMenuTarget?.type === 'folder-shortcut' &&
            state.contextMenuTarget.folderId === source.folderId &&
            state.contextMenuTarget.shortcutId === source.shortcutId
              ? null
              : state.contextMenuTarget,
          editingFolderShortcut:
            state.editingFolderShortcut?.folderId === source.folderId &&
            state.editingFolderShortcut.shortcutId === source.shortcutId
              ? null
              : state.editingFolderShortcut,
          draggingFolderShortcut:
            state.draggingFolderShortcut?.folderId === source.folderId &&
            state.draggingFolderShortcut.shortcutId === source.shortcutId
              ? null
              : state.draggingFolderShortcut,
        }));
        return true;
      },

      setCurrentPage: (page) => {
        const { pages } = get();
        if (page >= 0 && page < pages.length) {
          set({ currentPage: page });
        }
      },

      addPage: () => {
        const { pages, pageMeta } = get();
        if (pages.length >= MAX_PAGES) return;
        const newPages = [...pages, []];
        const newPageMeta = [...normalizePageMeta(pageMeta, pages.length), { name: '' }];
        set({ pages: newPages, pageMeta: newPageMeta, currentPage: newPages.length - 1 });
      },

      addPageFromTemplate: (templateId) => {
        const { pages, pageMeta } = get();
        if (pages.length >= MAX_PAGES) return false;

        const template = getWorkspaceTemplate(templateId);
        if (!template) return false;

        const workingPages: LayoutItem[][] = [...pages.map((page) => [...page]), []];
        const newPageIndex = workingPages.length - 1;
        const stamp = Date.now();

        template.items.forEach((spec, index) => {
          const fallbackSize = DEFAULT_ITEM_SIZES[spec.type] ?? { w: 1, h: 1 };
          const w = spec.w || fallbackSize.w;
          const h = spec.h || fallbackSize.h;
          const pos = placeNewItem(workingPages, newPageIndex, w, h, spec.desiredPosition);
          if (!pos) return;

          templateItemSeq += 1;
          const item: LayoutItem = {
            i: `tpl-${template.id}-${spec.type}-${index}-${stamp}-${templateItemSeq}`,
            x: pos.x,
            y: pos.y,
            w,
            h,
            type: spec.type,
            pinned: false,
            ...(spec.data ? { data: { ...spec.data } } : {}),
          };
          workingPages[newPageIndex].push(item);
        });

        const sanitizedName = sanitizePageName(template.pageMeta.name);
        const sanitizedIcon = template.pageMeta.icon
          ? sanitizePageIcon(template.pageMeta.icon)
          : undefined;
        const nextMeta: PageMeta = sanitizedIcon
          ? { name: sanitizedName, icon: sanitizedIcon }
          : { name: sanitizedName };
        const newPageMeta = [...normalizePageMeta(pageMeta, pages.length), nextMeta];

        set({
          pages: workingPages,
          pageMeta: newPageMeta,
          currentPage: newPageIndex,
        });
        return true;
      },

      reorderPage: (fromIndex, toIndex) => {
        const { pages, pageMeta, currentPage } = get();
        if (
          !Number.isInteger(fromIndex) ||
          !Number.isInteger(toIndex) ||
          fromIndex < 0 ||
          fromIndex >= pages.length ||
          toIndex < 0 ||
          toIndex >= pages.length ||
          fromIndex === toIndex
        ) {
          return false;
        }

        const pinnedItems = (pages[0] ?? []).filter((item) => item.pinned);
        const nonPinnedPages = pages.map((page) => page.filter((item) => !item.pinned));
        const [movedPage] = nonPinnedPages.splice(fromIndex, 1);
        nonPinnedPages.splice(toIndex, 0, movedPage);
        nonPinnedPages[0] = [...pinnedItems, ...nonPinnedPages[0]];

        const normalizedMeta = normalizePageMeta(pageMeta, pages.length);
        const [movedMeta] = normalizedMeta.splice(fromIndex, 1);
        normalizedMeta.splice(toIndex, 0, movedMeta);

        let nextCurrentPage = currentPage;
        if (currentPage === fromIndex) {
          nextCurrentPage = toIndex;
        } else if (fromIndex < toIndex && currentPage > fromIndex && currentPage <= toIndex) {
          nextCurrentPage = currentPage - 1;
        } else if (fromIndex > toIndex && currentPage >= toIndex && currentPage < fromIndex) {
          nextCurrentPage = currentPage + 1;
        }

        set({
          pages: nonPinnedPages,
          pageMeta: normalizedMeta,
          currentPage: nextCurrentPage,
        });
        return true;
      },

      removePage: (pageIndex) => {
        const { pages, pageMeta, currentPage, shortcutLaunchHistory } = get();
        if (pages.length <= 1 || pageIndex === 0 || pageIndex < 0 || pageIndex >= pages.length) return;

        const newPages = pages.filter((_, index) => index !== pageIndex);
        const newPageMeta = normalizePageMeta(pageMeta, pages.length).filter(
          (_, index) => index !== pageIndex,
        );
        const newCurrentPage = currentPage >= newPages.length ? newPages.length - 1 : currentPage;
        const survivingShortcutIds = collectShortcutIds(newPages);
        const nextHistory = pruneAndCapLaunchHistory(
          shortcutLaunchHistory,
          survivingShortcutIds,
          MAX_SHORTCUT_LAUNCH_HISTORY,
        );
        set({
          pages: newPages,
          pageMeta: newPageMeta,
          currentPage: newCurrentPage,
          shortcutLaunchHistory: nextHistory,
          isDeletePageDialogOpen: false,
        });
      },

      updatePageMeta: (pageIndex, patch) => {
        const { pages, pageMeta } = get();
        if (pageIndex < 0 || pageIndex >= pages.length) return;

        const normalized = normalizePageMeta(pageMeta, pages.length);
        const existing = normalized[pageIndex] ?? { name: '' };
        const nextName =
          Object.prototype.hasOwnProperty.call(patch, 'name')
            ? sanitizePageName(patch.name)
            : existing.name;
        const nextIcon = Object.prototype.hasOwnProperty.call(patch, 'icon')
          ? patch.icon === null || patch.icon === undefined
            ? undefined
            : sanitizePageIcon(patch.icon)
          : existing.icon;

        const nextEntry: PageMeta = nextIcon ? { name: nextName, icon: nextIcon } : { name: nextName };
        const nextPageMeta = normalized.map((entry, index) => (index === pageIndex ? nextEntry : entry));
        set({ pageMeta: nextPageMeta });
      },

      togglePinned: (itemId) => {
        const { pages, currentPage } = get();
        const result = togglePinnedInPages(pages, itemId, currentPage);

        if (!result.ok) {
          toast('其它页面在此位置有内容，无法固定', { tone: 'error' });
          return;
        }

        set({ pages: result.pages });
      },

      setWallpaperSettings: (config) =>
        set((state) => {
          // Changing the library (source or content/sort) resumes auto rotation (DESIGN §13.6).
          const galleryChanged = GALLERY_KEYS.some(
            (key) =>
              Object.prototype.hasOwnProperty.call(config, key) && config[key] !== state.wallpaper[key],
          );
          return {
            wallpaper: { ...state.wallpaper, ...config, ...(galleryChanged ? { paused: false } : {}) },
          };
        }),
      setAppearance: (config) => set((state) => ({ appearance: { ...state.appearance, ...config } })),
      setWidgetSettings: (config) =>
        set((state) => {
          const nextPomodoroSettings = config.pomodoro
            ? { ...state.widgets.pomodoro, ...config.pomodoro }
            : state.widgets.pomodoro;
          const nextProductivity =
            config.pomodoro && state.productivity.pomodoro.status === 'idle'
              ? {
                  ...state.productivity,
                  pomodoro: {
                    ...state.productivity.pomodoro,
                    remainingMs: getPhaseDurationMs(
                      state.productivity.pomodoro.phase,
                      nextPomodoroSettings,
                    ),
                  },
                }
              : state.productivity;

          return {
            widgets: {
              clock: config.clock ? { ...state.widgets.clock, ...config.clock } : state.widgets.clock,
              worldClock: config.worldClock
                ? { ...state.widgets.worldClock, ...config.worldClock }
                : state.widgets.worldClock,
              weather: config.weather
                ? { ...state.widgets.weather, ...config.weather }
                : state.widgets.weather,
              search: config.search
                ? { ...state.widgets.search, ...config.search }
                : state.widgets.search,
              calendar: config.calendar
                ? { ...state.widgets.calendar, ...config.calendar }
                : state.widgets.calendar,
              pomodoro: nextPomodoroSettings,
              showFocusGlance:
                typeof config.showFocusGlance === 'boolean'
                  ? config.showFocusGlance
                  : state.widgets.showFocusGlance,
            },
            productivity: nextProductivity,
          };
        }),

      setDailyFocus: (text) =>
        set((state) => ({
          productivity: {
            ...state.productivity,
            dailyFocus: text,
            dailyFocusCompleted: text.trim().length === 0 ? false : state.productivity.dailyFocusCompleted,
          },
        })),

      toggleDailyFocusCompleted: () =>
        set((state) => {
          if (state.productivity.dailyFocus.trim().length === 0) return {};
          return {
            productivity: {
              ...state.productivity,
              dailyFocusCompleted: !state.productivity.dailyFocusCompleted,
            },
          };
        }),

      addTodo: (text) => {
        const trimmed = text.trim();
        if (!trimmed) return;
        const id =
          typeof crypto !== 'undefined' && 'randomUUID' in crypto
            ? `todo-${crypto.randomUUID()}`
            : `todo-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        set((state) => ({
          productivity: {
            ...state.productivity,
            todos: [
              ...state.productivity.todos,
              { id, text: trimmed, completed: false, createdAt: Date.now() },
            ],
          },
        }));
      },

      updateTodoText: (id, text) => {
        const trimmed = text.trim();
        if (!trimmed) return;
        set((state) => {
          const index = state.productivity.todos.findIndex((item) => item.id === id);
          if (index === -1 || state.productivity.todos[index].text === trimmed) return {};
          return {
            productivity: {
              ...state.productivity,
              todos: state.productivity.todos.map((item) =>
                item.id === id ? { ...item, text: trimmed } : item,
              ),
            },
          };
        });
      },

      reorderTodo: (id, direction) =>
        set((state) => {
          const todos = state.productivity.todos;
          const index = todos.findIndex((item) => item.id === id);
          if (index === -1) return {};
          const targetIndex = direction === 'up' ? index - 1 : index + 1;
          if (targetIndex < 0 || targetIndex >= todos.length) return {};
          const nextTodos = [...todos];
          const [moved] = nextTodos.splice(index, 1);
          nextTodos.splice(targetIndex, 0, moved);
          return {
            productivity: {
              ...state.productivity,
              todos: nextTodos,
            },
          };
        }),

      toggleTodo: (id) =>
        set((state) => ({
          productivity: {
            ...state.productivity,
            todos: state.productivity.todos.map((item) =>
              item.id === id ? { ...item, completed: !item.completed } : item,
            ),
          },
        })),

      removeTodo: (id) => {
        const { productivity } = get();
        const index = productivity.todos.findIndex((item) => item.id === id);
        if (index === -1) return;
        const snapshot: TodoItem = { ...productivity.todos[index] };

        set((state) => ({
          productivity: {
            ...state.productivity,
            todos: state.productivity.todos.filter((item) => item.id !== id),
          },
        }));

        toast(`已删除「${snapshot.text}」`, {
          actionLabel: '撤销',
          onAction: () => {
            set((state) => {
              if (state.productivity.todos.some((item) => item.id === snapshot.id)) {
                return {};
              }
              const nextTodos = [...state.productivity.todos];
              const insertAt = Math.min(Math.max(0, index), nextTodos.length);
              nextTodos.splice(insertAt, 0, { ...snapshot });
              return {
                productivity: {
                  ...state.productivity,
                  todos: nextTodos,
                },
              };
            });
          },
        });
      },

      clearCompletedTodos: () => {
        const { productivity } = get();
        const removed: Array<{ item: TodoItem; index: number }> = [];
        productivity.todos.forEach((item, index) => {
          if (item.completed) {
            removed.push({ item: { ...item }, index });
          }
        });
        if (removed.length === 0) return;

        set((state) => ({
          productivity: {
            ...state.productivity,
            todos: state.productivity.todos.filter((item) => !item.completed),
          },
        }));

        toast(`已清理 ${removed.length} 条已完成待办`, {
          actionLabel: '撤销',
          onAction: () => {
            set((state) => {
              const nextTodos = [...state.productivity.todos];
              const existingIds = new Set(nextTodos.map((item) => item.id));
              for (const { item, index } of removed) {
                if (existingIds.has(item.id)) continue;
                const insertAt = Math.min(Math.max(0, index), nextTodos.length);
                nextTodos.splice(insertAt, 0, { ...item });
                existingIds.add(item.id);
              }
              return {
                productivity: {
                  ...state.productivity,
                  todos: nextTodos,
                },
              };
            });
          },
        });
      },

      promoteTodoToFocus: (id, options) => {
        const { productivity, widgets } = get();
        const target = productivity.todos.find((item) => item.id === id);
        if (!target) return;
        const trimmed = target.text.trim();
        if (!trimmed) return;

        if (options?.startPomodoro) {
          const nowMs = options.nowMs ?? Date.now();
          const switched = switchPomodoroPhaseState(
            { ...productivity.pomodoro, focusLabel: trimmed },
            'focus',
            widgets.pomodoro,
            nowMs,
          );
          const started = startPomodoro(switched, widgets.pomodoro, nowMs);
          syncPomodoroAlarm(started.endAt);
          set((state) => ({
            productivity: {
              ...state.productivity,
              dailyFocus: trimmed,
              dailyFocusCompleted: false,
              pomodoro: started,
            },
          }));
          return;
        }

        set((state) => ({
          productivity: {
            ...state.productivity,
            dailyFocus: trimmed,
            dailyFocusCompleted: false,
          },
        }));
      },

      addHabit: (name, icon) => {
        const trimmed = name.trim();
        if (!trimmed) return;
        const trimmedIcon = typeof icon === 'string' ? icon.trim() : '';
        const resolvedIcon =
          trimmedIcon.length > 0
            ? Array.from(trimmedIcon).slice(0, 4).join('')
            : DEFAULT_HABIT_ICON;
        const id =
          typeof crypto !== 'undefined' && 'randomUUID' in crypto
            ? `habit-${crypto.randomUUID()}`
            : `habit-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        set((state) => ({
          productivity: {
            ...state.productivity,
            habits: [
              ...state.productivity.habits,
              {
                id,
                name: trimmed,
                icon: resolvedIcon,
                checkIns: [],
                createdAt: Date.now(),
              },
            ],
          },
        }));
      },

      toggleHabitCheckIn: (id, dateKey) => {
        const now = new Date();
        const targetKey = (dateKey ?? formatLocalDateKey(now)).trim();
        if (!isValidDateKey(targetKey)) return;
        set((state) => ({
          productivity: {
            ...state.productivity,
            habits: state.productivity.habits.map((item) => {
              if (item.id !== id) return item;
              const exists = item.checkIns.includes(targetKey);
              const nextCheckIns = exists
                ? item.checkIns.filter((entry) => entry !== targetKey)
                : [...item.checkIns, targetKey];
              return {
                ...item,
                checkIns: pruneOldCheckIns(nextCheckIns, now),
              };
            }),
          },
        }));
      },

      renameHabit: (id, name, icon) => {
        const trimmed = name.trim();
        if (!trimmed) return;
        const trimmedIcon = typeof icon === 'string' ? icon.trim() : '';
        set((state) => ({
          productivity: {
            ...state.productivity,
            habits: state.productivity.habits.map((item) => {
              if (item.id !== id) return item;
              return {
                ...item,
                name: trimmed,
                icon:
                  trimmedIcon.length > 0
                    ? Array.from(trimmedIcon).slice(0, 4).join('')
                    : item.icon,
              };
            }),
          },
        }));
      },

      removeHabit: (id) =>
        set((state) => ({
          productivity: {
            ...state.productivity,
            habits: state.productivity.habits.filter((item) => item.id !== id),
          },
        })),

      setNotes: (notes) =>
        set((state) => {
          const baseItems = ensureNoteItems(state.productivity);
          const primaryId = getPrimaryNote(baseItems).id;
          const nowMs = Date.now();
          const nextNoteItems = baseItems.map((item) =>
            item.id === primaryId ? { ...item, content: notes, updatedAt: nowMs } : item,
          );
          return {
            productivity: {
              ...state.productivity,
              notes,
              noteItems: nextNoteItems,
            },
          };
        }),

      appendNote: (text) => {
        const trimmed = text.trim();
        if (!trimmed) return;
        set((state) => {
          const baseItems = ensureNoteItems(state.productivity);
          const primary = getPrimaryNote(baseItems);
          const existing = primary.content;
          const nextNotes =
            existing.length === 0
              ? trimmed
              : existing.endsWith('\n')
                ? `${existing}${trimmed}`
                : `${existing}\n${trimmed}`;
          const nowMs = Date.now();
          const nextNoteItems = baseItems.map((item) =>
            item.id === primary.id ? { ...item, content: nextNotes, updatedAt: nowMs } : item,
          );
          return {
            productivity: {
              ...state.productivity,
              notes: nextNotes,
              noteItems: nextNoteItems,
            },
          };
        });
      },

      createNote: (options) => {
        const id =
          typeof crypto !== 'undefined' && 'randomUUID' in crypto
            ? `note-${crypto.randomUUID()}`
            : `note-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        const nowMs = Date.now();
        const tint: NoteTint =
          options?.tint && NOTE_TINTS.includes(options.tint) ? options.tint : 'default';
        const content = typeof options?.content === 'string' ? options.content : '';
        const explicitTitle =
          typeof options?.title === 'string'
            ? options.title.trim().slice(0, MAX_NOTE_TITLE_LENGTH)
            : '';

        set((state) => {
          const baseItems = ensureNoteItems(state.productivity);
          let title = explicitTitle;
          if (!title) {
            const usedTitles = new Set(baseItems.map((item) => item.title));
            let seq = Math.max(2, baseItems.length + 1);
            while (usedTitles.has(`便签 ${seq}`)) {
              seq += 1;
            }
            title = `便签 ${seq}`;
          }
          const nextItem: NoteItem = {
            id,
            title,
            content,
            tint,
            updatedAt: nowMs,
          };
          const nextNoteItems = [...baseItems, nextItem];
          return {
            productivity: {
              ...state.productivity,
              notes: getPrimaryNote(nextNoteItems).content,
              noteItems: nextNoteItems,
              activeNoteId: id,
            },
          };
        });

        return id;
      },

      updateNote: (id, patch) =>
        set((state) => {
          const baseItems = ensureNoteItems(state.productivity);
          const index = baseItems.findIndex((item) => item.id === id);
          if (index === -1) return {};
          const current = baseItems[index];
          const nextTitle =
            typeof patch.title === 'string'
              ? patch.title.slice(0, MAX_NOTE_TITLE_LENGTH)
              : current.title;
          const nextContent =
            typeof patch.content === 'string' ? patch.content : current.content;
          const nextTint: NoteTint =
            patch.tint && NOTE_TINTS.includes(patch.tint) ? patch.tint : current.tint;
          if (
            nextTitle === current.title &&
            nextContent === current.content &&
            nextTint === current.tint
          ) {
            return {};
          }
          const nowMs = Date.now();
          const nextNoteItems = baseItems.map((item) =>
            item.id === id
              ? {
                  ...item,
                  title: nextTitle,
                  content: nextContent,
                  tint: nextTint,
                  updatedAt: nowMs,
                }
              : item,
          );
          return {
            productivity: {
              ...state.productivity,
              notes: getPrimaryNote(nextNoteItems).content,
              noteItems: nextNoteItems,
            },
          };
        }),

      deleteNote: (id) => {
        const { productivity } = get();
        const baseItems = ensureNoteItems(productivity);
        if (baseItems.length <= 1) return;
        const index = baseItems.findIndex((item) => item.id === id);
        if (index === -1) return;
        const snapshot: NoteItem = { ...baseItems[index] };
        const nextNoteItems = baseItems.filter((item) => item.id !== id);
        const nextActiveNoteId =
          productivity.activeNoteId === id
            ? nextNoteItems[Math.min(index, nextNoteItems.length - 1)].id
            : productivity.activeNoteId;

        set((state) => ({
          productivity: {
            ...state.productivity,
            notes: getPrimaryNote(nextNoteItems).content,
            noteItems: nextNoteItems,
            activeNoteId: nextActiveNoteId,
          },
        }));

        const displayTitle = snapshot.title.trim() || '未命名便签';
        toast(`已删除便签「${displayTitle}」`, {
          actionLabel: '撤销',
          onAction: () => {
            set((state) => {
              const currentItems = ensureNoteItems(state.productivity);
              if (currentItems.some((item) => item.id === snapshot.id)) {
                return {};
              }
              const restored = [...currentItems];
              const insertAt = Math.min(Math.max(0, index), restored.length);
              restored.splice(insertAt, 0, { ...snapshot });
              return {
                productivity: {
                  ...state.productivity,
                  notes: getPrimaryNote(restored).content,
                  noteItems: restored,
                  activeNoteId: snapshot.id,
                },
              };
            });
          },
        });
      },

      setActiveNoteId: (id) =>
        set((state) => {
          const baseItems = ensureNoteItems(state.productivity);
          if (!baseItems.some((item) => item.id === id)) return {};
          if (state.productivity.activeNoteId === id) return {};
          return {
            productivity: {
              ...state.productivity,
              noteItems: baseItems,
              activeNoteId: id,
            },
          };
        }),

      toggleNoteCheckbox: (lineIndex, noteId) =>
        set((state) => {
          const baseItems = ensureNoteItems(state.productivity);
          const target =
            typeof noteId === 'string' && noteId.trim().length > 0
              ? baseItems.find((item) => item.id === noteId.trim())
              : getPrimaryNote(baseItems);
          if (!target) return {};
          const nextContent = toggleChecklistLine(target.content, lineIndex);
          if (nextContent === target.content) return {};
          const nowMs = Date.now();
          const nextNoteItems = baseItems.map((item) =>
            item.id === target.id
              ? { ...item, content: nextContent, updatedAt: nowMs }
              : item,
          );
          return {
            productivity: {
              ...state.productivity,
              notes: getPrimaryNote(nextNoteItems).content,
              noteItems: nextNoteItems,
            },
          };
        }),

      recordShortcutLaunch: (shortcutId, nowMs = Date.now()) => {
        const id = shortcutId.trim();
        if (!id) return;
        set((state) => ({
          shortcutLaunchHistory: recordLaunchInHistory(
            state.shortcutLaunchHistory,
            id,
            nowMs,
            MAX_SHORTCUT_LAUNCH_HISTORY,
          ),
        }));
      },

      startPomodoroTimer: (nowMs = Date.now()) => {
        const { productivity, widgets } = get();
        const started = startPomodoro(productivity.pomodoro, widgets.pomodoro, nowMs);
        const trimmedDailyFocus = productivity.dailyFocus.trim();
        const next =
          started.phase === 'focus' &&
          started.focusLabel.trim().length === 0 &&
          trimmedDailyFocus.length > 0
            ? { ...started, focusLabel: trimmedDailyFocus }
            : started;
        syncPomodoroAlarm(next.endAt);
        set({ productivity: { ...productivity, pomodoro: next } });
      },

      pausePomodoroTimer: (nowMs = Date.now()) => {
        const { productivity } = get();
        const next = pausePomodoro(productivity.pomodoro, nowMs);
        syncPomodoroAlarm(null);
        set({ productivity: { ...productivity, pomodoro: next } });
      },

      resetPomodoroTimer: (nowMs = Date.now()) => {
        const { productivity, widgets } = get();
        const next = resetPomodoro(productivity.pomodoro, widgets.pomodoro, nowMs);
        syncPomodoroAlarm(null);
        set({ productivity: { ...productivity, pomodoro: next } });
      },

      switchPomodoroPhase: (phase, nowMs = Date.now()) => {
        const { productivity, widgets } = get();
        const next = switchPomodoroPhaseState(productivity.pomodoro, phase, widgets.pomodoro, nowMs);
        syncPomodoroAlarm(null);
        set({ productivity: { ...productivity, pomodoro: next } });
      },

      skipPomodoroPhase: (nowMs = Date.now()) => {
        const { productivity, widgets } = get();
        const { next, completedPhase } = completePomodoroPhase(
          productivity.pomodoro,
          widgets.pomodoro,
          nowMs,
        );
        syncPomodoroAlarm(null);
        set({ productivity: { ...productivity, pomodoro: next } });
        return completedPhase;
      },

      setPomodoroFocusLabel: (focusLabel) =>
        set((state) => ({
          productivity: {
            ...state.productivity,
            pomodoro: { ...state.productivity.pomodoro, focusLabel },
          },
        })),

      reconcilePomodoroTimer: (nowMs = Date.now()) => {
        const { productivity, widgets } = get();
        const { state: next, completedPhase } = reconcilePomodoro(
          productivity.pomodoro,
          widgets.pomodoro,
          nowMs,
        );
        if (completedPhase !== null) {
          syncPomodoroAlarm(null);
          set({ productivity: { ...productivity, pomodoro: next } });
        } else if (next !== productivity.pomodoro) {
          set({ productivity: { ...productivity, pomodoro: next } });
        }
        return completedPhase;
      },

      setHydrated: (hasHydrated) => set({ hasHydrated }),
      setGeneralConfig: (config) =>
        set((state) => ({ general: { ...state.general, ...config } })),
    }),
    {
      name: LAYOUT_STORAGE_KEY,
      storage: createJSONStorage(() => layoutStorage),
      partialize: partializeLayoutState,
      onRehydrateStorage: () => (state, error) => {
        if (error) {
          console.warn('[layoutStore] failed to rehydrate storage', error);
          const target = state ?? useLayoutStore.getState();
          lastRehydratedJson = JSON.stringify({
            state: partializeLayoutState(target),
            version: PERSIST_VERSION,
          });
          if (!target.hasHydrated) {
            target.setHydrated(true);
          }
          return;
        }
        if (!state) {
          const target = useLayoutStore.getState();
          if (!target.hasHydrated) {
            target.setHydrated(true);
          }
          return;
        }
        const canonicalJson = JSON.stringify({
          state: partializeLayoutState(state),
          version: PERSIST_VERSION,
        });
        if (!state.hasHydrated) {
          lastRehydratedJson = rawMatchesCanonicalIgnoringCurrentPage(
            lastRawFromStorage,
            canonicalJson,
          )
            ? canonicalJson
            : null;
          state.setHydrated(true);
        } else {
          lastRehydratedJson = canonicalJson;
        }
      },
      migrate: migrateLayoutState,
      // Normalize on every load (not only on version upgrades): a partial or hand-edited v4 state
      // (e.g. restored from a backup) must never reach components with missing fields.
      // Keep `currentPage` tab-local and clamp it when another tab reduces the page count.
      merge: mergePersistedLayoutState,
      version: PERSIST_VERSION,
    },
  ),
);

subscribeStorageChange(LAYOUT_STORAGE_KEY, () => {
  if (hasPendingWrites(LAYOUT_STORAGE_KEY)) return;
  void useLayoutStore.persist.rehydrate();
});
