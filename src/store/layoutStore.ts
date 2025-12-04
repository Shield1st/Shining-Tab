import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import storage from '../utils/storage';
import { UNSPLASH_IMAGES } from '../config/wallpapers';

export interface LayoutItem {
  i: string;
  x: number;
  y: number;
  w: number;
  h: number;
  minW?: number;
  minH?: number;
  type: string; // 'clock' | 'search' | 'weather' | 'shortcut' | ...
  data?: any; // Generic container for widget specific data (e.g. { url: '...', title: '...' })
}

export interface WallpaperConfig {
  mode: 'preset' | 'bing' | 'unsplash' | 'local';
  // Common props
  presetId?: string;
  // Bing props
  bingIndex?: number;
  // Unsplash props
  unsplashId?: string; // ID from UNSPLASH_IMAGES
  // Local props
  localTimestamp?: number; // Timestamp of upload to force refresh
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

interface LayoutState {
  layout: LayoutItem[];
  isEditMode: boolean;
  isSettingsOpen: boolean;
  isAddShortcutOpen: boolean;
  contextMenuTargetId: string | null;
  editingWidgetId: string | null;
  pendingAddPosition: { x: number; y: number } | null;
  
  // Wallpaper State
  wallpaper: WallpaperConfig;
  bingCache: BingImageItem[]; // Array of last 8 days
  unsplashHistory: string[]; // Array of past Unsplash IDs (max 10)
  
  general: GeneralConfig;
  
  updateLayout: (newLayout: LayoutItem[]) => void;
  toggleEditMode: () => void;
  toggleSettings: () => void;
  toggleAddShortcut: () => void;
  setContextMenuTargetId: (id: string | null) => void;
  setEditingWidgetId: (id: string | null) => void;
  setPendingAddPosition: (pos: { x: number; y: number } | null) => void;
  addItem: (item: LayoutItem) => void;
  editItem: (id: string, data: any) => void;
  removeItem: (id: string) => void;
  updateItemData: (id: string, data: any) => void;
  
  // Wallpaper Actions
  setWallpaperMode: (mode: 'preset' | 'bing' | 'unsplash' | 'local') => void;
  setPreset: (id: string) => void;
  
  // Bing Actions
  fetchBingWallpaper: () => Promise<void>;
  nextBingWallpaper: () => void;
  prevBingWallpaper: () => void;
  
  // Unsplash Actions
  setUnsplashId: (id: string) => void;
  nextUnsplashWallpaper: () => void;
  prevUnsplashWallpaper: () => void;

  // Local Actions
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

export const useLayoutStore = create<LayoutState>()(
  persist(
    (set, get) => ({
      layout: [
        { i: 'clock', x: 0, y: 0, w: 2, h: 2, minW: 2, minH: 2, type: 'clock' },
        { i: 'search', x: 2, y: 0, w: 4, h: 1, minW: 2, minH: 1, type: 'search' },
        { i: 'weather', x: 6, y: 0, w: 2, h: 2, minW: 2, minH: 2, type: 'weather' },
      ],
      isEditMode: false,
      isSettingsOpen: false,
      isAddShortcutOpen: false,
      contextMenuTargetId: null,
      editingWidgetId: null,
      pendingAddPosition: null,
      
      // Initial State
      wallpaper: { 
          mode: 'preset', 
          presetId: 'mesh-light',
          bingIndex: 0,
          unsplashId: 'nature-1',
      },
      bingCache: [],
      unsplashHistory: [],
      hasHydrated: false,
      
      general: { searchEngine: 'google', openInNewTab: true },
      
      updateLayout: (newLayout) => set({ layout: newLayout }),
      toggleEditMode: () => set((state) => ({ isEditMode: !state.isEditMode })),
      toggleSettings: () => set((state) => ({ isSettingsOpen: !state.isSettingsOpen })),
      toggleAddShortcut: () => set((state) => ({ isAddShortcutOpen: !state.isAddShortcutOpen })),
      setContextMenuTargetId: (id) => set({ contextMenuTargetId: id }),
      setEditingWidgetId: (id) => set({ editingWidgetId: id }),
      setPendingAddPosition: (pos) => set({ pendingAddPosition: pos }),
      
      addItem: (item) => {
        const { layout } = get();
        let newItem = { ...item };
        if (item.x === Infinity || item.y === Infinity) {
            const { x, y } = findFirstAvailablePosition(layout, item.w, item.h);
            newItem.x = x;
            newItem.y = y;
        }
        set({ layout: [...layout, newItem] });
      },

      editItem: (id, data) => set((state) => ({
        layout: state.layout.map((item) => 
            item.i === id ? { ...item, data: { ...item.data, ...data } } : item
        )
      })),
      
      removeItem: (id) =>
        set((state) => ({ layout: state.layout.filter((item) => item.i !== id) })),
        
      updateItemData: (id, data) =>
        set((state) => ({
          layout: state.layout.map((item) =>
            item.i === id ? { ...item, data: { ...item.data, ...data } } : item
          ),
        })),
        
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
            const json = await res.json();
            const images = json.images;
            
            const newCache: BingImageItem[] = [];

            for (const img of images) {
                const fullUrl = `https://cn.bing.com${img.url}`;
                const existing = bingCache.find(c => c.startdate === img.startdate);
                
                if (existing && existing.base64) {
                    newCache.push(existing);
                } else {
                    try {
                        const imageRes = await fetch(fullUrl);
                        const blob = await imageRes.blob();
                        const base64 = await new Promise<string>((resolve, reject) => {
                            const reader = new FileReader();
                            reader.onloadend = () => resolve(reader.result as string);
                            reader.onerror = reject;
                            reader.readAsDataURL(blob);
                        });
                        
                        newCache.push({
                            startdate: img.startdate,
                            fullUrl,
                            base64,
                            copyright: img.copyright
                        });
                    } catch (e) {
                        console.error('Failed to load image', fullUrl, e);
                    }
                }
            }
            
            set({ bingCache: newCache });
            
        } catch (error) {
            console.error('Failed to fetch Bing wallpaper list:', error);
        }
      },

      setUnsplashId: (id) => set((state) => {
          // Add current to history if different
          const currentId = state.wallpaper.unsplashId;
          let newHistory = state.unsplashHistory;
          
          if (currentId && currentId !== id) {
              // Add to history, max 10
              newHistory = [currentId, ...state.unsplashHistory].slice(0, 10);
          }

          return { 
              wallpaper: { ...state.wallpaper, unsplashId: id },
              unsplashHistory: newHistory
          };
      }),

      nextUnsplashWallpaper: () => set((state) => {
          // Randomly pick one that is NOT the current one
          const currentId = state.wallpaper.unsplashId;
          let available = UNSPLASH_IMAGES.filter(img => img.id !== currentId);
          if (available.length === 0) available = UNSPLASH_IMAGES; // Should not happen with enough images
          
          const randomImg = available[Math.floor(Math.random() * available.length)];
          
          // Add current to history
          let newHistory = state.unsplashHistory;
          if (currentId) {
               newHistory = [currentId, ...state.unsplashHistory].slice(0, 10);
          }

          return {
              wallpaper: { ...state.wallpaper, unsplashId: randomImg.id },
              unsplashHistory: newHistory
          };
      }),

      prevUnsplashWallpaper: () => set((state) => {
          if (state.unsplashHistory.length === 0) return {};
          
          const [prevId, ...restHistory] = state.unsplashHistory;
          
          // If we go back, should we delete the cached image of the current one?
          // For now, let's keep it simple. Browser cache handles HTTP images.
          // If we implement IDB caching for Unsplash later, we'd manage it here.
          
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
      name: 'nexus-layout-storage',
      storage: createJSONStorage(() => storage),
      onRehydrateStorage: () => (state) => {
          state?.setHydrated(true);
      }
    }
  )
);