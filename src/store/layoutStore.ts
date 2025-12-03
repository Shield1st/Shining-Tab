import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import storage from '../utils/storage';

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
  type: 'preset' | 'custom' | 'bing';
  value: string;
}

export interface GeneralConfig {
  searchEngine: 'google' | 'bing' | 'baidu' | 'duckduckgo';
  openInNewTab: boolean;
}

interface LayoutState {
  layout: LayoutItem[];
  isEditMode: boolean;
  isSettingsOpen: boolean;
  isAddShortcutOpen: boolean;
  contextMenuTargetId: string | null;
  editingWidgetId: string | null;
  pendingAddPosition: { x: number; y: number } | null;
  wallpaper: WallpaperConfig;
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
  setWallpaper: (config: WallpaperConfig) => void;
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
      wallpaper: { type: 'preset', value: 'mesh-light' },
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
        
        // If x/y are NOT provided (or Infinity), find best spot
        if (item.x === Infinity || item.y === Infinity) {
            const { x, y } = findFirstAvailablePosition(layout, item.w, item.h);
            newItem.x = x;
            newItem.y = y;
        } else {
            // If explicit pos provided, check collision. If collides, we might want to push items or just fail?
            // Grid layout usually handles pushing if we add it. But for simplicity, we just add it.
            // React-grid-layout will handle the reflow if we just add it to the array.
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
        
      setWallpaper: (config) => set({ wallpaper: config }),
      setGeneralConfig: (config) => set((state) => ({ general: { ...state.general, ...config } })),
    }),
    {
      name: 'nexus-layout-storage',
      storage: createJSONStorage(() => storage),
    }
  )
);