import { create } from 'zustand';
import { persist, createJSONStorage, type StateStorage } from 'zustand/middleware';
import storage, { hasPendingWrites, subscribeStorageChange } from '../utils/storage';
import {
  DEFAULT_APPEARANCE,
  DEFAULT_GENERAL_CONFIG,
  DEFAULT_POMODORO_SETTINGS,
  DEFAULT_PRODUCTIVITY_STATE,
  DEFAULT_WALLPAPER_SETTINGS,
  DEFAULT_WIDGET_SETTINGS,
  PERSIST_VERSION,
  migrateLayoutState,
  normalizePageMeta,
  sanitizePageIcon,
  sanitizePageName,
  type AccentColorId,
  type AppearanceSettings,
  type CustomSearchEngine,
  type GeneralConfig,
  type PageIcon,
  type PageMeta,
  type PageSwitcherPosition,
  type PomodoroPhase,
  type PomodoroSettings,
  type PomodoroState,
  type ProductivityState,
  type ThemePresetId,
  type TodoItem,
  type WallpaperSettings,
  type WidgetRadiusId,
  type WidgetSettings,
  type WorkspaceIconId,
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
  findNearestFree,
  obstaclesFor,
  placeNewItem,
  resizeItem as resizeItemInPages,
  togglePinned as togglePinnedInPages,
} from '../layout/placement';
import { toast } from './toastStore';

export {
  DEFAULT_APPEARANCE,
  DEFAULT_GENERAL_CONFIG,
  DEFAULT_POMODORO_SETTINGS,
  DEFAULT_PRODUCTIVITY_STATE,
  DEFAULT_WALLPAPER_SETTINGS,
  DEFAULT_WIDGET_SETTINGS,
};
export type {
  AccentColorId,
  AppearanceSettings,
  CustomSearchEngine,
  GeneralConfig,
  PageIcon,
  PageMeta,
  PageSwitcherPosition,
  PomodoroPhase,
  PomodoroSettings,
  PomodoroState,
  ProductivityState,
  ThemePresetId,
  TodoItem,
  WallpaperSettings,
  WidgetRadiusId,
  WidgetSettings,
  WorkspaceIconId,
};

export type ShortcutIconMode = 'auto' | 'letter' | 'manual';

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
}

export interface LayoutItemData {
  variant?: string;
  title?: string;
  url?: string;
  iconUrl?: string;
  base64Icon?: string;
  iconMode?: ShortcutIconMode;
  items?: FolderShortcutItem[];
  [key: string]: unknown;
}

export type WidgetType = 'clock' | 'search' | 'weather' | 'shortcut' | 'folder' | string;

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

interface FolderShortcutEditTarget {
  folderId: string;
  shortcutId: string;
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
  contextMenuTarget: ContextMenuTarget | null;
  editingWidgetId: string | null;
  editingFolderShortcut: FolderShortcutEditTarget | null;
  pendingAddPosition: { x: number; y: number } | null;
  pendingShortcutData: { url: string; title: string } | null;
  openFolderId: string | null;
  draggingFolderShortcut: FolderShortcutDragState | null;

  wallpaper: WallpaperSettings;
  appearance: AppearanceSettings;
  widgets: WidgetSettings;
  productivity: ProductivityState;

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
  setContextMenuTarget: (target: ContextMenuTarget | null) => void;
  setEditingWidgetId: (id: string | null) => void;
  setEditingFolderShortcut: (target: FolderShortcutEditTarget | null) => void;
  setPendingAddPosition: (pos: { x: number; y: number } | null) => void;
  setPendingShortcutData: (data: { url: string; title: string } | null) => void;
  setOpenFolderId: (id: string | null) => void;
  setDraggingFolderShortcut: (dragState: FolderShortcutDragState | null) => void;
  addItem: (item: LayoutItem) => boolean;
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

  setCurrentPage: (page: number) => void;
  addPage: () => void;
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
    weather?: Partial<WidgetSettings['weather']>;
    search?: Partial<WidgetSettings['search']>;
    pomodoro?: Partial<WidgetSettings['pomodoro']>;
    showFocusGlance?: boolean;
  }) => void;

  setDailyFocus: (text: string) => void;
  toggleDailyFocusCompleted: () => void;
  addTodo: (text: string) => void;
  toggleTodo: (id: string) => void;
  removeTodo: (id: string) => void;
  clearCompletedTodos: () => void;
  setNotes: (notes: string) => void;
  toggleNoteCheckbox: (lineIndex: number) => void;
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
    case 'search':
      return '搜索栏';
    case 'weather':
      return '天气';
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

export const LAYOUT_STORAGE_KEY = 'shining-layout-storage';

const partializeLayoutState = (state: LayoutState) => ({
  pages: state.pages,
  pageMeta: state.pageMeta,
  isZenMode: state.isZenMode,
  wallpaper: state.wallpaper,
  appearance: state.appearance,
  widgets: state.widgets,
  productivity: state.productivity,
  general: state.general,
});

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
      contextMenuTarget: null,
      editingWidgetId: null,
      editingFolderShortcut: null,
      pendingAddPosition: null,
      pendingShortcutData: null,
      openFolderId: null,
      draggingFolderShortcut: null,

      wallpaper: { ...DEFAULT_WALLPAPER_SETTINGS },
      appearance: { ...DEFAULT_APPEARANCE },
      widgets: {
        clock: { ...DEFAULT_WIDGET_SETTINGS.clock },
        weather: { ...DEFAULT_WIDGET_SETTINGS.weather },
        search: { ...DEFAULT_WIDGET_SETTINGS.search },
        pomodoro: { ...DEFAULT_WIDGET_SETTINGS.pomodoro },
        showFocusGlance: DEFAULT_WIDGET_SETTINGS.showFocusGlance,
      },
      productivity: {
        ...DEFAULT_PRODUCTIVITY_STATE,
        todos: [],
        pomodoro: { ...DEFAULT_PRODUCTIVITY_STATE.pomodoro },
      },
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
                openFolderId: null,
                contextMenuTarget: null,
              },
        ),
      toggleDeletePageDialog: () => set((state) => ({ isDeletePageDialogOpen: !state.isDeletePageDialogOpen })),
      setContextMenuTarget: (target) => set({ contextMenuTarget: target }),
      setEditingWidgetId: (id) => set({ editingWidgetId: id }),
      setEditingFolderShortcut: (target) => set({ editingFolderShortcut: target }),
      setPendingAddPosition: (pos) => set({ pendingAddPosition: pos }),
      setPendingShortcutData: (data) => set({ pendingShortcutData: data }),
      setOpenFolderId: (id) => set({ openFolderId: id }),
      setDraggingFolderShortcut: (dragState) => set({ draggingFolderShortcut: dragState }),

      addItem: (item) => {
        const { pages, currentPage } = get();
        const desired =
          Number.isFinite(item.x) && Number.isFinite(item.y)
            ? { x: item.x, y: item.y }
            : undefined;
        const position = placeNewItem(pages, currentPage, item.w, item.h, desired);

        if (!position) {
          toast('当前页已满，请新建页面', { tone: 'error' });
          return false;
        }

        const newPages = pages.map((page) => [...page]);
        newPages[currentPage] = [
          ...(newPages[currentPage] ?? []),
          { ...item, ...position, pinned: false },
        ];
        set({ pages: newPages });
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
        const { pages } = get();
        const location = findItemLocation(pages, id);
        if (!location) return;

        const snapshot = cloneLayoutItem(location.item);
        const sourcePageIndex = location.pageIndex;
        const newPages = pages.map((page) => page.filter((item) => item.i !== id));
        set((state) => ({
          pages: newPages,
          openFolderId: state.openFolderId === id ? null : state.openFolderId,
          contextMenuTarget:
            state.contextMenuTarget?.type === 'layout-item' && state.contextMenuTarget.itemId === id
              ? null
              : state.contextMenuTarget,
          editingWidgetId: state.editingWidgetId === id ? null : state.editingWidgetId,
          draggingFolderShortcut:
            state.draggingFolderShortcut?.folderId === id ? null : state.draggingFolderShortcut,
        }));

        toast(`已删除「${getItemLabel(snapshot)}」`, {
          actionLabel: '撤销',
          onAction: () => {
            const { pages: currentPages } = get();
            if (currentPages.length === 0) return;
            if (findItemLocation(currentPages, snapshot.i)) return;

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
                set({ pages: nextPages });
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
            set({ pages: nextPages });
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
          const nextState: Partial<LayoutState> = {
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

      removePage: (pageIndex) => {
        const { pages, pageMeta, currentPage } = get();
        if (pages.length <= 1 || pageIndex === 0 || pageIndex < 0 || pageIndex >= pages.length) return;

        const newPages = pages.filter((_, index) => index !== pageIndex);
        const newPageMeta = normalizePageMeta(pageMeta, pages.length).filter(
          (_, index) => index !== pageIndex,
        );
        const newCurrentPage = currentPage >= newPages.length ? newPages.length - 1 : currentPage;
        set({
          pages: newPages,
          pageMeta: newPageMeta,
          currentPage: newCurrentPage,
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
              weather: config.weather
                ? { ...state.widgets.weather, ...config.weather }
                : state.widgets.weather,
              search: config.search
                ? { ...state.widgets.search, ...config.search }
                : state.widgets.search,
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

      toggleTodo: (id) =>
        set((state) => ({
          productivity: {
            ...state.productivity,
            todos: state.productivity.todos.map((item) =>
              item.id === id ? { ...item, completed: !item.completed } : item,
            ),
          },
        })),

      removeTodo: (id) =>
        set((state) => ({
          productivity: {
            ...state.productivity,
            todos: state.productivity.todos.filter((item) => item.id !== id),
          },
        })),

      clearCompletedTodos: () =>
        set((state) => ({
          productivity: {
            ...state.productivity,
            todos: state.productivity.todos.filter((item) => !item.completed),
          },
        })),

      setNotes: (notes) =>
        set((state) => ({
          productivity: { ...state.productivity, notes },
        })),

      toggleNoteCheckbox: (lineIndex) =>
        set((state) => ({
          productivity: {
            ...state.productivity,
            notes: toggleChecklistLine(state.productivity.notes, lineIndex),
          },
        })),

      startPomodoroTimer: (nowMs = Date.now()) => {
        const { productivity, widgets } = get();
        const next = startPomodoro(productivity.pomodoro, widgets.pomodoro, nowMs);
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
      onRehydrateStorage: () => (state) => {
        if (!state) return;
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
      merge: (persisted, current) => {
        const migrated = migrateLayoutState(persisted, PERSIST_VERSION) as Partial<LayoutState>;
        const nextPages = Array.isArray(migrated.pages) ? migrated.pages : current.pages;
        const nextPageMeta = normalizePageMeta(
          migrated.pageMeta ?? current.pageMeta,
          nextPages.length,
        );
        const maxPageIndex = Math.max(0, nextPages.length - 1);
        return {
          ...current,
          ...migrated,
          pageMeta: nextPageMeta,
          currentPage: Math.min(Math.max(0, current.currentPage), maxPageIndex),
        };
      },
      version: PERSIST_VERSION,
    },
  ),
);

subscribeStorageChange(LAYOUT_STORAGE_KEY, () => {
  if (hasPendingWrites(LAYOUT_STORAGE_KEY)) return;
  void useLayoutStore.persist.rehydrate();
});
