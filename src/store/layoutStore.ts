import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import storage from '../utils/storage';
import { UNSPLASH_IMAGES } from '../config/wallpapers';

export interface LayoutItemData {
  variant?: string;
  title?: string;
  url?: string;
  base64Icon?: string;
  [key: string]: unknown;
}

export interface LayoutItem {
  i: string;
  x: number;
  y: number;
  w: number;
  h: number;
  minW?: number;
  minH?: number;
  type: string;
  data?: LayoutItemData;
  pinned?: boolean;  // Widget appears on all pages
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
  searchEngine: 'google' | 'bing' | 'baidu' | 'duckduckgo';
  openInNewTab: boolean;
}

interface BingImageItem {
  startdate: string;
  fullUrl: string;
  base64: string;
  copyright: string;
}

interface UnsplashCacheItem {
  id: string;        // unsplash image ID like 'nature-1'
  base64: string;    // base64 encoded image data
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
  [key: string]: unknown;
}

export const MAX_PAGES = 5;

interface LayoutState {
  // Multi-page layout
  pages: LayoutItem[][];
  currentPage: number;

  isEditMode: boolean;
  isSettingsOpen: boolean;
  isAddShortcutOpen: boolean;
  isDeletePageDialogOpen: boolean;
  contextMenuTargetId: string | null;
  editingWidgetId: string | null;
  pendingAddPosition: { x: number; y: number } | null;
  pendingShortcutData: { url: string; title: string } | null;

  // Wallpaper State
  wallpaper: WallpaperConfig;
  bingCache: BingImageItem[];
  unsplashCache: UnsplashCacheItem[];
  unsplashHistory: string[];

  general: GeneralConfig;

  // Layout Actions
  updateLayout: (newLayout: LayoutItem[]) => void;
  toggleEditMode: () => void;
  toggleSettings: () => void;
  toggleAddShortcut: () => void;
  setContextMenuTargetId: (id: string | null) => void;
  setEditingWidgetId: (id: string | null) => void;
  setPendingAddPosition: (pos: { x: number; y: number } | null) => void;
  setPendingShortcutData: (data: { url: string; title: string } | null) => void;
  addItem: (item: LayoutItem) => void;
  editItem: (id: string, data: Partial<LayoutItemData>) => void;
  resizeItem: (id: string, w: number, h: number) => void;
  removeItem: (id: string) => void;

  // Page Actions
  setCurrentPage: (page: number) => void;
  addPage: () => void;
  removePage: (pageIndex: number) => void;
  toggleDeletePageDialog: () => void;
  togglePinned: (itemId: string) => void;
  getVisibleLayout: () => LayoutItem[];
  hasNonPinnedItems: (pageIndex: number) => boolean;

  // Wallpaper Actions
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

  // System Actions
  hasHydrated: boolean;
  setHydrated: (state: boolean) => void;
  setGeneralConfig: (config: Partial<GeneralConfig>) => void;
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
export const findFirstAvailablePosition = (layout: LayoutItem[], w: number, h: number, cols: number = 12): { x: number; y: number } => {
  let y = 0;
  while (true) {
    for (let x = 0; x <= cols - w; x++) {
      const candidate = { i: 'temp', x, y, w, h, type: 'temp' } as LayoutItem;
      if (!collides(candidate, layout)) {
        return { x, y };
      }
    }
    y++;
    if (y > 100) return { x: 0, y: 0 };
  }
};

// Helper to find position after the last widget (rightmost on bottommost row)
export const findNextPositionAfterLast = (layout: LayoutItem[], w: number, h: number, cols: number = 12): { x: number; y: number } | null => {
  if (layout.length === 0) {
    return { x: 0, y: 0 };
  }

  // Find the bottommost row that has widgets
  const maxY = Math.max(...layout.map(item => item.y));

  // Find all widgets on that row
  const bottomRowItems = layout.filter(item => item.y === maxY);

  // Find the rightmost widget on that row
  const rightmost = bottomRowItems.reduce((max, item) =>
    (item.x + item.w) > (max.x + max.w) ? item : max
  );

  // Try to place to the right of the rightmost widget
  const newX = rightmost.x + rightmost.w;

  if (newX + w <= cols) {
    // There's space on the same row
    const candidate = { i: 'temp', x: newX, y: maxY, w, h, type: 'temp' } as LayoutItem;
    if (!collides(candidate, layout)) {
      return { x: newX, y: maxY };
    }
  }

  // No space on current row, try next row
  const nextY = maxY + Math.max(...bottomRowItems.map(item => item.h));
  const candidate = { i: 'temp', x: 0, y: nextY, w, h, type: 'temp' } as LayoutItem;
  if (!collides(candidate, layout)) {
    return { x: 0, y: nextY };
  }

  // Fallback to first available position
  return null;
};

const DEFAULT_PAGE: LayoutItem[] = [
  { i: 'clock', x: 0, y: 0, w: 2, h: 2, type: 'clock', pinned: true },
  { i: 'search', x: 3, y: 0, w: 6, h: 1, type: 'search', pinned: true },
  { i: 'weather', x: 10, y: 0, w: 2, h: 2, type: 'weather', pinned: true },
];

export const useLayoutStore = create<LayoutState>()(
  persist(
    (set, get) => ({
      pages: [DEFAULT_PAGE],
      currentPage: 0,
      isEditMode: false,
      isSettingsOpen: false,
      isAddShortcutOpen: false,
      isDeletePageDialogOpen: false,
      contextMenuTargetId: null,
      editingWidgetId: null,
      pendingAddPosition: null,
      pendingShortcutData: null,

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

      general: { searchEngine: 'google', openInNewTab: true },

      // Get visible layout: pinned items + current page non-pinned items
      getVisibleLayout: () => {
        const { pages, currentPage } = get();
        const pinnedItems = pages[0].filter(item => item.pinned);
        const currentPageItems = (pages[currentPage] || []).filter(item => !item.pinned);
        return [...pinnedItems, ...currentPageItems];
      },

      hasNonPinnedItems: (pageIndex: number) => {
        const { pages } = get();
        if (pageIndex < 0 || pageIndex >= pages.length) return false;
        return pages[pageIndex].some(item => !item.pinned);
      },

      updateLayout: (newLayout) => {
        const { pages, currentPage } = get();
        const newPages = [...pages];

        // Separate pinned and non-pinned items
        const pinnedItems = newLayout.filter(item => item.pinned);
        const nonPinnedItems = newLayout.filter(item => !item.pinned);

        // Update page 0 with pinned items (keep their structure)
        // For page 0, we keep pinned items and any non-pinned items that belong to page 0
        if (currentPage === 0) {
          newPages[0] = newLayout;
        } else {
          // Update pinned items in page 0
          newPages[0] = newPages[0].map(item => {
            if (item.pinned) {
              const updated = pinnedItems.find(p => p.i === item.i);
              return updated || item;
            }
            return item;
          });
          // Update current page with non-pinned items
          newPages[currentPage] = nonPinnedItems;
        }

        set({ pages: newPages });
      },

      toggleEditMode: () => set((state) => ({ isEditMode: !state.isEditMode })),
      toggleSettings: () => set((state) => ({ isSettingsOpen: !state.isSettingsOpen })),
      toggleAddShortcut: () => set((state) => ({ isAddShortcutOpen: !state.isAddShortcutOpen })),
      toggleDeletePageDialog: () => set((state) => ({ isDeletePageDialogOpen: !state.isDeletePageDialogOpen })),
      setContextMenuTargetId: (id) => set({ contextMenuTargetId: id }),
      setEditingWidgetId: (id) => set({ editingWidgetId: id }),
      setPendingAddPosition: (pos) => set({ pendingAddPosition: pos }),
      setPendingShortcutData: (data) => set({ pendingShortcutData: data }),

      addItem: (item) => {
        const { pages, currentPage } = get();
        const visibleLayout = get().getVisibleLayout();
        const newItem = item.x === Infinity || item.y === Infinity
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
        const newPages = pages.map(page =>
          page.map(item =>
            item.i === id ? { ...item, data: { ...item.data, ...data } } : item
          )
        );
        set({ pages: newPages });
      },

      resizeItem: (id, w, h) => {
        const { pages } = get();
        const newPages = pages.map(page =>
          page.map(item =>
            item.i === id ? { ...item, w, h } : item
          )
        );
        set({ pages: newPages });
      },

      removeItem: (id) => {
        const { pages } = get();
        const newPages = pages.map(page => page.filter(item => item.i !== id));
        set({ pages: newPages });
      },



      // Page Actions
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
        if (pages.length <= 1 || pageIndex === 0) return; // Can't remove first or only page

        const newPages = pages.filter((_, i) => i !== pageIndex);
        const newCurrentPage = currentPage >= newPages.length ? newPages.length - 1 : currentPage;
        set({ pages: newPages, currentPage: newCurrentPage, isDeletePageDialogOpen: false });
      },

      togglePinned: (itemId) => {
        const { pages, currentPage } = get();
        const newPages = [...pages];

        // Find the item
        let foundItem: LayoutItem | null = null;
        let foundPageIndex = -1;

        for (let i = 0; i < pages.length; i++) {
          const item = pages[i].find(p => p.i === itemId);
          if (item) {
            foundItem = item;
            foundPageIndex = i;
            break;
          }
        }

        if (!foundItem) return;

        const newPinnedState = !foundItem.pinned;

        if (newPinnedState) {
          // Pinning: Move item to page 0 with pinned=true
          if (foundPageIndex !== 0) {
            newPages[foundPageIndex] = newPages[foundPageIndex].filter(p => p.i !== itemId);
          }
          // Add or update in page 0
          const existsInPage0 = newPages[0].find(p => p.i === itemId);
          if (existsInPage0) {
            newPages[0] = newPages[0].map(p =>
              p.i === itemId ? { ...p, pinned: true } : p
            );
          } else {
            newPages[0] = [...newPages[0], { ...foundItem, pinned: true }];
          }
        } else {
          // Unpinning: Keep item on current page only
          newPages[0] = newPages[0].map(p =>
            p.i === itemId ? { ...p, pinned: false } : p
          );
          // If we're not on page 0, move the item to current page
          if (currentPage !== 0) {
            const itemToMove = newPages[0].find(p => p.i === itemId);
            if (itemToMove) {
              newPages[0] = newPages[0].filter(p => p.i !== itemId);
              newPages[currentPage] = [...(newPages[currentPage] || []), { ...itemToMove, pinned: false }];
            }
          }
        }

        set({ pages: newPages });
      },

      // Wallpaper Actions
      setWallpaperMode: (mode) => set((state) => ({ wallpaper: { ...state.wallpaper, mode } })),
      setPreset: (id) => set((state) => ({ wallpaper: { ...state.wallpaper, mode: 'preset', presetId: id } })),

      nextBingWallpaper: () => set((state) => {
        const maxIndex = state.bingCache.length - 1;
        if (maxIndex < 0) return {};
        const newIndex = (state.wallpaper.bingIndex! + 1) % (maxIndex + 1);
        return { wallpaper: { ...state.wallpaper, bingIndex: newIndex } };
      }),

      prevBingWallpaper: () => set((state) => {
        const maxIndex = state.bingCache.length - 1;
        if (maxIndex < 0) return {};
        const newIndex = (state.wallpaper.bingIndex! - 1 + (maxIndex + 1)) % (maxIndex + 1);
        return { wallpaper: { ...state.wallpaper, bingIndex: newIndex } };
      }),

      fetchBingWallpaper: async () => {
        const { bingCache } = get();
        const today = new Date().toISOString().split('T')[0];

        if (bingCache.length > 0 && bingCache[0].startdate === today.replace(/-/g, '')) {
          return;
        }

        try {
          const res = await fetch('https://cn.bing.com/HPImageArchive.aspx?format=js&idx=0&n=8');
          const json = await res.json() as BingApiResponse;
          const images = json.images;

          // Fetch all images in parallel - much faster than serial
          const results = await Promise.all(
            images.map(async (img) => {
              const fullUrl = `https://cn.bing.com${img.url}`;
              const existing = bingCache.find(c => c.startdate === img.startdate);

              if (existing && existing.base64) {
                return existing;
              }

              try {
                const imageRes = await fetch(fullUrl);
                const blob = await imageRes.blob();
                const base64 = await new Promise<string>((resolve, reject) => {
                  const reader = new FileReader();
                  reader.onloadend = () => resolve(reader.result as string);
                  reader.onerror = reject;
                  reader.readAsDataURL(blob);
                });

                return { startdate: img.startdate, fullUrl, base64, copyright: img.copyright } as BingImageItem;
              } catch (e) {
                console.error('Failed to load image', fullUrl, e);
                return null;
              }
            })
          );

          const newCache = results.filter((r): r is BingImageItem => r !== null);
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
          unsplashHistory: newHistory
        });

        // Trigger caching for the new image
        get().cacheUnsplashImage(id);
      },

      cacheUnsplashImage: async (id) => {
        const { unsplashCache } = get();

        // Check if already cached
        if (unsplashCache.find(c => c.id === id)) {
          return;
        }

        // Find the image URL
        const img = UNSPLASH_IMAGES.find(i => i.id === id);
        if (!img) return;

        try {
          const imageRes = await fetch(img.fullUrl);
          const blob = await imageRes.blob();
          const base64 = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onloadend = () => resolve(reader.result as string);
            reader.onerror = reject;
            reader.readAsDataURL(blob);
          });

          // Add to cache (keep max 5 cached images to save storage)
          const newCache = [{ id, base64 }, ...unsplashCache].slice(0, 5);
          set({ unsplashCache: newCache });
        } catch (e) {
          console.error('Failed to cache Unsplash image', id, e);
        }
      },

      getCachedUnsplashBase64: (id) => {
        const { unsplashCache } = get();
        const cached = unsplashCache.find(c => c.id === id);
        return cached?.base64 || null;
      },

      nextUnsplashWallpaper: () => set((state) => {
        const currentId = state.wallpaper.unsplashId;
        // Find current index and get next in order (sequential)
        const currentIndex = UNSPLASH_IMAGES.findIndex(img => img.id === currentId);
        const nextIndex = (currentIndex + 1) % UNSPLASH_IMAGES.length;
        const nextImg = UNSPLASH_IMAGES[nextIndex];

        let newHistory = state.unsplashHistory;
        if (currentId) {
          newHistory = [currentId, ...state.unsplashHistory].slice(0, 20);
        }

        return {
          wallpaper: { ...state.wallpaper, unsplashId: nextImg.id },
          unsplashHistory: newHistory
        };
      }),

      prevUnsplashWallpaper: () => set((state) => {
        if (state.unsplashHistory.length === 0) return {};
        const [prevId, ...restHistory] = state.unsplashHistory;
        return {
          wallpaper: { ...state.wallpaper, unsplashId: prevId },
          unsplashHistory: restHistory
        };
      }),

      notifyLocalWallpaperChanged: () => set((state) => ({
        wallpaper: {
          ...state.wallpaper,
          localTimestamp: Date.now()
        }
      })),

      setHydrated: (hasHydrated) => set({ hasHydrated }),
      setGeneralConfig: (config) => set((state) => ({ general: { ...state.general, ...config } })),
    }),
    {
      name: 'shining-layout-storage',
      storage: createJSONStorage(() => storage),
      onRehydrateStorage: () => (state) => {
        state?.setHydrated(true);
      },
      // Migration: convert old layout to pages format
      migrate: (persistedState: unknown, version: number) => {
        void version;
        const state = (persistedState ?? {}) as PersistedLayoutState;

        if (state.layout && !state.pages) {
          // Old format: single layout array
          // Convert to new format: pages array with single page
          const oldLayout = state.layout;
          // Mark existing items as pinned to preserve backward compatibility
          const migratedLayout = oldLayout.map(item => ({
            ...item,
            pinned: ['clock', 'search', 'weather'].includes(item.type)
          }));
          return {
            ...state,
            pages: [migratedLayout],
            currentPage: 0,
            layout: undefined // Remove old field
          };
        }
        return state;
      },
      version: 1,
    }
  )
);
