import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import storage from '../utils/storage';
import { UNSPLASH_IMAGES } from '../config/wallpapers';
import {
  DEFAULT_CUSTOM_SEARCH_TEMPLATE,
  isSearchEngineId,
  type SearchEngineId,
} from '../utils/searchEngine';

export type ShortcutIconMode = 'auto' | 'letter' | 'manual';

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

export interface WallpaperConfig {
  mode: 'preset' | 'bing' | 'unsplash' | 'local';
  presetId?: string;
  bingIndex?: number;
  unsplashId?: string;
  localTimestamp?: number;
}

export interface WallpaperDefinition {
  id: string;
  name: string;
  type: 'preset';
  value: string;
  isDark: boolean;
}

export const AVAILABLE_PRESETS: WallpaperDefinition[] = [
  { id: 'mesh-light', name: '棉花糖', type: 'preset', value: 'mesh-light', isDark: false },
  { id: 'mesh-dark', name: '午夜', type: 'preset', value: 'mesh-dark', isDark: true },
  { id: 'gradient-blue', name: '深海', type: 'preset', value: 'gradient-blue', isDark: true },
  { id: 'gradient-purple', name: '星云', type: 'preset', value: 'gradient-purple', isDark: true },
  { id: 'solid-gray', name: '极简灰', type: 'preset', value: 'solid-gray', isDark: false },
];

export interface GeneralConfig {
  searchEngine: SearchEngineId;
  customSearchTemplate: string;
  openInNewTab: boolean;
}

interface BingImageItem {
  startdate: string;
  fullUrl: string;
  base64: string;
  copyright: string;
}

interface UnsplashCacheItem {
  id: string;
  base64: string;
}

interface BingApiImage {
  startdate: string;
  url: string;
  copyright: string;
}

interface BingApiResponse {
  images: BingApiImage[];
}

interface PersistedLayoutState {
  layout?: LayoutItem[];
  pages?: LayoutItem[][];
  currentPage?: number;
  general?: Partial<GeneralConfig> & { searchEngine?: string };
  wallpaper?: WallpaperConfig;
  bingCache?: BingImageItem[];
  unsplashCache?: UnsplashCacheItem[];
  unsplashHistory?: string[];
  [key: string]: unknown;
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
  currentPage: number;

  isEditMode: boolean;
  isSettingsOpen: boolean;
  isAddShortcutOpen: boolean;
  isDeletePageDialogOpen: boolean;
  contextMenuTarget: ContextMenuTarget | null;
  editingWidgetId: string | null;
  editingFolderShortcut: FolderShortcutEditTarget | null;
  pendingAddPosition: { x: number; y: number } | null;
  pendingShortcutData: { url: string; title: string } | null;
  openFolderId: string | null;
  draggingFolderShortcut: FolderShortcutDragState | null;

  wallpaper: WallpaperConfig;
  bingCache: BingImageItem[];
  unsplashCache: UnsplashCacheItem[];
  unsplashHistory: string[];

  general: GeneralConfig;

  updateLayout: (newLayout: LayoutItem[]) => void;
  setEditMode: (isEditMode: boolean) => void;
  toggleEditMode: () => void;
  toggleSettings: () => void;
  toggleAddShortcut: () => void;
  setContextMenuTarget: (target: ContextMenuTarget | null) => void;
  setEditingWidgetId: (id: string | null) => void;
  setEditingFolderShortcut: (target: FolderShortcutEditTarget | null) => void;
  setPendingAddPosition: (pos: { x: number; y: number } | null) => void;
  setPendingShortcutData: (data: { url: string; title: string } | null) => void;
  setOpenFolderId: (id: string | null) => void;
  setDraggingFolderShortcut: (dragState: FolderShortcutDragState | null) => void;
  addItem: (item: LayoutItem) => void;
  editItem: (id: string, data: Partial<LayoutItemData>) => void;
  updateFolderShortcut: (
    folderId: string,
    shortcutId: string,
    data: Partial<FolderShortcutItem>,
  ) => void;
  resizeItem: (id: string, w: number, h: number) => void;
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
  toggleDeletePageDialog: () => void;
  togglePinned: (itemId: string) => void;
  getVisibleLayout: () => LayoutItem[];
  hasNonPinnedItems: (pageIndex: number) => boolean;

  setWallpaperMode: (mode: 'preset' | 'bing' | 'unsplash' | 'local') => void;
  setPreset: (id: string) => void;
  fetchBingWallpaper: () => Promise<void>;
  nextBingWallpaper: () => void;
  prevBingWallpaper: () => void;
  setUnsplashId: (id: string) => void;
  cacheUnsplashImage: (id: string) => Promise<void>;
  getCachedUnsplashBase64: (id: string) => string | null;
  nextUnsplashWallpaper: () => void;
  prevUnsplashWallpaper: () => void;
  notifyLocalWallpaperChanged: () => void;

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

// Helper to check collision
export const collides = (newRect: LayoutItem, existing: LayoutItem[]) => {
  for (const item of existing) {
    if (item.i === newRect.i) continue;
    if (
      newRect.x < item.x + item.w &&
      newRect.x + newRect.w > item.x &&
      newRect.y < item.y + item.h &&
      newRect.y + newRect.h > item.y
    ) {
      return true;
    }
  }
  return false;
};

// Helper to find first open slot
export const findFirstAvailablePosition = (
  layout: LayoutItem[],
  w: number,
  h: number,
  cols: number = 12,
): { x: number; y: number } => {
  let y = 0;
  while (true) {
    for (let x = 0; x <= cols - w; x += 1) {
      const candidate = { i: 'temp', x, y, w, h, type: 'temp' } as LayoutItem;
      if (!collides(candidate, layout)) {
        return { x, y };
      }
    }
    y += 1;
    if (y > 100) return { x: 0, y: 0 };
  }
};

function resolveAvailablePosition(
  layout: LayoutItem[],
  desiredPosition: { x: number; y: number },
  w: number,
  h: number,
): { x: number; y: number } {
  const candidate = {
    i: 'candidate',
    x: desiredPosition.x,
    y: desiredPosition.y,
    w,
    h,
    type: 'candidate',
  } as LayoutItem;

  if (!collides(candidate, layout)) {
    return desiredPosition;
  }

  return findFirstAvailablePosition(layout, w, h);
}

function stripTransientUiState(state: PersistedLayoutState) {
  return {
    ...state,
    isEditMode: false,
    isSettingsOpen: false,
    isAddShortcutOpen: false,
    isDeletePageDialogOpen: false,
    contextMenuTarget: null,
    editingWidgetId: null,
    editingFolderShortcut: null,
    pendingAddPosition: null,
    pendingShortcutData: null,
    openFolderId: null,
    draggingFolderShortcut: null,
    hasHydrated: false,
  };
}

// Helper to find position after the last widget (rightmost on bottommost row)
export const findNextPositionAfterLast = (
  layout: LayoutItem[],
  w: number,
  h: number,
  cols: number = 12,
): { x: number; y: number } | null => {
  if (layout.length === 0) {
    return { x: 0, y: 0 };
  }

  const maxY = Math.max(...layout.map((item) => item.y));
  const bottomRowItems = layout.filter((item) => item.y === maxY);
  const rightmost = bottomRowItems.reduce((max, item) =>
    item.x + item.w > max.x + max.w ? item : max,
  );
  const newX = rightmost.x + rightmost.w;

  if (newX + w <= cols) {
    const candidate = { i: 'temp', x: newX, y: maxY, w, h, type: 'temp' } as LayoutItem;
    if (!collides(candidate, layout)) {
      return { x: newX, y: maxY };
    }
  }

  const nextY = maxY + Math.max(...bottomRowItems.map((item) => item.h));
  const candidate = { i: 'temp', x: 0, y: nextY, w, h, type: 'temp' } as LayoutItem;
  if (!collides(candidate, layout)) {
    return { x: 0, y: nextY };
  }

  return null;
};

const DEFAULT_PAGE: LayoutItem[] = [
  { i: 'clock', x: 0, y: 0, w: 2, h: 2, type: 'clock', pinned: true },
  { i: 'search', x: 3, y: 0, w: 6, h: 1, type: 'search', pinned: true },
  { i: 'weather', x: 10, y: 0, w: 2, h: 2, type: 'weather', pinned: true },
];

const DEFAULT_GENERAL_CONFIG: GeneralConfig = {
  searchEngine: 'google',
  customSearchTemplate: DEFAULT_CUSTOM_SEARCH_TEMPLATE,
  openInNewTab: true,
};

export const useLayoutStore = create<LayoutState>()(
  persist(
    (set, get) => ({
      pages: [DEFAULT_PAGE],
      currentPage: 0,
      isEditMode: false,
      isSettingsOpen: false,
      isAddShortcutOpen: false,
      isDeletePageDialogOpen: false,
      contextMenuTarget: null,
      editingWidgetId: null,
      editingFolderShortcut: null,
      pendingAddPosition: null,
      pendingShortcutData: null,
      openFolderId: null,
      draggingFolderShortcut: null,

      wallpaper: {
        mode: 'preset',
        presetId: 'mesh-light',
        bingIndex: 0,
        unsplashId: 'nature-1',
      },
      bingCache: [],
      unsplashCache: [],
      unsplashHistory: [],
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

      setEditMode: (isEditMode) => set({ isEditMode }),
      toggleEditMode: () => set((state) => ({ isEditMode: !state.isEditMode })),
      toggleSettings: () => set((state) => ({ isSettingsOpen: !state.isSettingsOpen })),
      toggleAddShortcut: () => set((state) => ({ isAddShortcutOpen: !state.isAddShortcutOpen })),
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
        const visibleLayout = get().getVisibleLayout();
        const newItem =
          item.x === Infinity || item.y === Infinity
            ? (() => {
                const { x, y } = findFirstAvailablePosition(visibleLayout, item.w, item.h);
                return { ...item, x, y, pinned: false };
              })()
            : { ...item, pinned: false };

        const newPages = [...pages];
        newPages[currentPage] = [...(newPages[currentPage] || []), newItem];
        set({ pages: newPages });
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

      resizeItem: (id, w, h) => {
        const { pages } = get();
        const newPages = pages.map((page) =>
          page.map((item) => (item.i === id ? { ...item, w, h } : item)),
        );
        set({ pages: newPages });
      },

      removeItem: (id) => {
        const { pages } = get();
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
        set((state) => {
          const folderLocation = findItemLocation(state.pages, folderId);
          if (!folderLocation || folderLocation.item.type !== 'folder') {
            return {};
          }

          const folderItem = folderLocation.item;
          const folderItems = getFolderItems(folderItem);
          const extractedShortcut = folderItems.find((item) => item.id === shortcutId);

          if (!extractedShortcut) {
            return {};
          }

          const remainingShortcuts = folderItems.filter((item) => item.id !== shortcutId);
          const pageIndex = folderLocation.pageIndex;
          const newPages = [...state.pages];
          const pageWithoutFolder = newPages[pageIndex].filter((item) => item.i !== folderId);
          const preferredPosition = desiredPosition ?? { x: folderItem.x, y: folderItem.y };

          if (remainingShortcuts.length === 0) {
            const extractedPosition = resolveAvailablePosition(pageWithoutFolder, preferredPosition, 1, 1);
            newPages[pageIndex] = [
              ...pageWithoutFolder,
              createShortcutLayoutItem(extractedShortcut, extractedPosition, folderItem.pinned),
            ];

            return {
              pages: newPages,
              openFolderId: null,
              draggingFolderShortcut: null,
            };
          }

          if (remainingShortcuts.length === 1) {
            const remainingShortcutItem = createShortcutLayoutItem(
              remainingShortcuts[0],
              { x: folderItem.x, y: folderItem.y },
              folderItem.pinned,
            );
            const pageWithRemainingShortcut = [...pageWithoutFolder, remainingShortcutItem];
            const extractedPosition = resolveAvailablePosition(
              pageWithRemainingShortcut,
              preferredPosition,
              1,
              1,
            );

            newPages[pageIndex] = [
              ...pageWithRemainingShortcut,
              createShortcutLayoutItem(extractedShortcut, extractedPosition, folderItem.pinned),
            ];

            return {
              pages: newPages,
              openFolderId: null,
              draggingFolderShortcut: null,
            };
          }

          const updatedFolder: LayoutItem = {
            ...folderItem,
            data: {
              ...folderItem.data,
              items: remainingShortcuts,
            },
          };
          const pageWithUpdatedFolder = [...pageWithoutFolder, updatedFolder];
          const extractedPosition = resolveAvailablePosition(
            pageWithUpdatedFolder,
            preferredPosition,
            1,
            1,
          );

          newPages[pageIndex] = [
            ...pageWithUpdatedFolder,
            createShortcutLayoutItem(extractedShortcut, extractedPosition, folderItem.pinned),
          ];

          return {
            pages: newPages,
            draggingFolderShortcut: null,
          };
        });
      },

      setCurrentPage: (page) => {
        const { pages } = get();
        if (page >= 0 && page < pages.length) {
          set({ currentPage: page });
        }
      },

      addPage: () => {
        const { pages } = get();
        if (pages.length >= MAX_PAGES) return;
        const newPages = [...pages, []];
        set({ pages: newPages, currentPage: newPages.length - 1 });
      },

      removePage: (pageIndex) => {
        const { pages, currentPage } = get();
        if (pages.length <= 1 || pageIndex === 0) return;

        const newPages = pages.filter((_, index) => index !== pageIndex);
        const newCurrentPage = currentPage >= newPages.length ? newPages.length - 1 : currentPage;
        set({ pages: newPages, currentPage: newCurrentPage, isDeletePageDialogOpen: false });
      },

      togglePinned: (itemId) => {
        const { pages, currentPage } = get();
        const newPages = [...pages];

        let foundItem: LayoutItem | null = null;
        let foundPageIndex = -1;

        for (let index = 0; index < pages.length; index += 1) {
          const item = pages[index].find((pageItem) => pageItem.i === itemId);
          if (item) {
            foundItem = item;
            foundPageIndex = index;
            break;
          }
        }

        if (!foundItem) return;

        const newPinnedState = !foundItem.pinned;

        if (newPinnedState) {
          if (foundPageIndex !== 0) {
            newPages[foundPageIndex] = newPages[foundPageIndex].filter((item) => item.i !== itemId);
          }

          const existsInPage0 = newPages[0].find((item) => item.i === itemId);
          if (existsInPage0) {
            newPages[0] = newPages[0].map((item) =>
              item.i === itemId ? { ...item, pinned: true } : item,
            );
          } else {
            newPages[0] = [...newPages[0], { ...foundItem, pinned: true }];
          }
        } else {
          newPages[0] = newPages[0].map((item) =>
            item.i === itemId ? { ...item, pinned: false } : item,
          );
          if (currentPage !== 0) {
            const itemToMove = newPages[0].find((item) => item.i === itemId);
            if (itemToMove) {
              newPages[0] = newPages[0].filter((item) => item.i !== itemId);
              newPages[currentPage] = [
                ...(newPages[currentPage] || []),
                { ...itemToMove, pinned: false },
              ];
            }
          }
        }

        set({ pages: newPages });
      },

      setWallpaperMode: (mode) => set((state) => ({ wallpaper: { ...state.wallpaper, mode } })),
      setPreset: (id) =>
        set((state) => ({ wallpaper: { ...state.wallpaper, mode: 'preset', presetId: id } })),

      nextBingWallpaper: () =>
        set((state) => {
          const maxIndex = state.bingCache.length - 1;
          if (maxIndex < 0) return {};
          const newIndex = ((state.wallpaper.bingIndex ?? 0) + 1) % (maxIndex + 1);
          return { wallpaper: { ...state.wallpaper, bingIndex: newIndex } };
        }),

      prevBingWallpaper: () =>
        set((state) => {
          const maxIndex = state.bingCache.length - 1;
          if (maxIndex < 0) return {};
          const newIndex = (((state.wallpaper.bingIndex ?? 0) - 1) + (maxIndex + 1)) % (maxIndex + 1);
          return { wallpaper: { ...state.wallpaper, bingIndex: newIndex } };
        }),

      fetchBingWallpaper: async () => {
        const { bingCache } = get();
        const today = new Date().toISOString().split('T')[0];

        if (bingCache.length > 0 && bingCache[0].startdate === today.replace(/-/g, '')) {
          return;
        }

        try {
          const response = await fetch('https://cn.bing.com/HPImageArchive.aspx?format=js&idx=0&n=8');
          const json = (await response.json()) as BingApiResponse;
          const images = json.images;

          const results = await Promise.all(
            images.map(async (image) => {
              const fullUrl = `https://cn.bing.com${image.url}`;
              const existing = bingCache.find((cacheItem) => cacheItem.startdate === image.startdate);

              if (existing && existing.base64) {
                return existing;
              }

              try {
                const imageResponse = await fetch(fullUrl);
                const blob = await imageResponse.blob();
                const base64 = await new Promise<string>((resolve, reject) => {
                  const reader = new FileReader();
                  reader.onloadend = () => resolve(reader.result as string);
                  reader.onerror = reject;
                  reader.readAsDataURL(blob);
                });

                return {
                  startdate: image.startdate,
                  fullUrl,
                  base64,
                  copyright: image.copyright,
                } as BingImageItem;
              } catch (error) {
                console.error('Failed to load image', fullUrl, error);
                return null;
              }
            }),
          );

          const newCache = results.filter((result): result is BingImageItem => result !== null);
          set({ bingCache: newCache });
        } catch (error) {
          console.error('Failed to fetch Bing wallpaper list:', error);
        }
      },

      setUnsplashId: (id) => {
        const state = get();
        const currentId = state.wallpaper.unsplashId;
        let newHistory = state.unsplashHistory;

        if (currentId && currentId !== id) {
          newHistory = [currentId, ...state.unsplashHistory].slice(0, 10);
        }

        set({
          wallpaper: { ...state.wallpaper, unsplashId: id },
          unsplashHistory: newHistory,
        });

        get().cacheUnsplashImage(id);
      },

      cacheUnsplashImage: async (id) => {
        const { unsplashCache } = get();

        if (unsplashCache.find((cacheItem) => cacheItem.id === id)) {
          return;
        }

        const image = UNSPLASH_IMAGES.find((unsplashImage) => unsplashImage.id === id);
        if (!image) return;

        try {
          const imageResponse = await fetch(image.fullUrl);
          const blob = await imageResponse.blob();
          const base64 = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onloadend = () => resolve(reader.result as string);
            reader.onerror = reject;
            reader.readAsDataURL(blob);
          });

          const newCache = [{ id, base64 }, ...unsplashCache].slice(0, 5);
          set({ unsplashCache: newCache });
        } catch (error) {
          console.error('Failed to cache Unsplash image', id, error);
        }
      },

      getCachedUnsplashBase64: (id) => {
        const { unsplashCache } = get();
        const cached = unsplashCache.find((cacheItem) => cacheItem.id === id);
        return cached?.base64 || null;
      },

      nextUnsplashWallpaper: () =>
        set((state) => {
          const currentId = state.wallpaper.unsplashId;
          const currentIndex = UNSPLASH_IMAGES.findIndex((image) => image.id === currentId);
          const nextIndex = (currentIndex + 1) % UNSPLASH_IMAGES.length;
          const nextImage = UNSPLASH_IMAGES[nextIndex];

          let newHistory = state.unsplashHistory;
          if (currentId) {
            newHistory = [currentId, ...state.unsplashHistory].slice(0, 20);
          }

          return {
            wallpaper: { ...state.wallpaper, unsplashId: nextImage.id },
            unsplashHistory: newHistory,
          };
        }),

      prevUnsplashWallpaper: () =>
        set((state) => {
          if (state.unsplashHistory.length === 0) return {};
          const [previousId, ...restHistory] = state.unsplashHistory;
          return {
            wallpaper: { ...state.wallpaper, unsplashId: previousId },
            unsplashHistory: restHistory,
          };
        }),

      notifyLocalWallpaperChanged: () =>
        set((state) => ({
          wallpaper: {
            ...state.wallpaper,
            localTimestamp: Date.now(),
          },
        })),

      setHydrated: (hasHydrated) => set({ hasHydrated }),
      setGeneralConfig: (config) =>
        set((state) => ({ general: { ...state.general, ...config } })),
    }),
    {
      name: 'shining-layout-storage',
      storage: createJSONStorage(() => storage),
      partialize: (state) => ({
        pages: state.pages,
        currentPage: state.currentPage,
        wallpaper: state.wallpaper,
        bingCache: state.bingCache,
        unsplashCache: state.unsplashCache,
        unsplashHistory: state.unsplashHistory,
        general: state.general,
      }),
      onRehydrateStorage: () => (state) => {
        state?.setHydrated(true);
      },
      migrate: (persistedState: unknown, version: number) => {
        const state = (persistedState ?? {}) as PersistedLayoutState;
        const persistedSearchEngine = state.general?.searchEngine;
        const searchEngine =
          typeof persistedSearchEngine === 'string' && isSearchEngineId(persistedSearchEngine)
            ? persistedSearchEngine
            : DEFAULT_GENERAL_CONFIG.searchEngine;
        const general: GeneralConfig = {
          searchEngine,
          customSearchTemplate:
            typeof state.general?.customSearchTemplate === 'string'
              ? state.general.customSearchTemplate
              : DEFAULT_CUSTOM_SEARCH_TEMPLATE,
          openInNewTab:
            typeof state.general?.openInNewTab === 'boolean'
              ? state.general.openInNewTab
              : DEFAULT_GENERAL_CONFIG.openInNewTab,
        };

        if (state.layout && !state.pages) {
          const oldLayout = state.layout;
          const migratedLayout = oldLayout.map((item) => ({
            ...item,
            pinned: ['clock', 'search', 'weather'].includes(item.type),
          }));

          return {
            ...stripTransientUiState(state),
            pages: [migratedLayout],
            currentPage: 0,
            layout: undefined,
            general,
          };
        }

        if (version < 3) {
          return {
            ...stripTransientUiState(state),
            general,
          };
        }

        return {
          ...stripTransientUiState(state),
          general,
        };
      },
      version: 3,
    },
  ),
);
