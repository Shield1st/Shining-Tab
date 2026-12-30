import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_WALLPAPER_SETTINGS,
  MAX_PAGES,
  useLayoutStore,
  type LayoutItem,
  type WallpaperSettings,
} from './layoutStore';
import { fitsInGrid, overlaps } from '../layout/placement';
import { useToastStore } from './toastStore';

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear: () => store.clear(),
    getItem: (key: string) => store.get(key) ?? null,
    key: (index: number) => Array.from(store.keys())[index] ?? null,
    removeItem: (key: string) => {
      store.delete(key);
    },
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
  };
}

function clearToasts() {
  useToastStore.getState().toasts.forEach((item) => useToastStore.getState().remove(item.id));
}

function makeItem(
  id: string,
  x: number,
  y: number,
  overrides: Partial<LayoutItem> = {},
): LayoutItem {
  return {
    i: id,
    x,
    y,
    w: 1,
    h: 1,
    type: 'shortcut',
    pinned: false,
    ...overrides,
  };
}

beforeAll(() => {
  vi.stubGlobal('localStorage', createMemoryStorage());
});

afterAll(() => {
  vi.unstubAllGlobals();
});

beforeEach(() => {
  clearToasts();
  useLayoutStore.setState({
    pages: [[]],
    currentPage: 0,
    isDeletePageDialogOpen: false,
    openFolderId: null,
    contextMenuTarget: null,
    editingWidgetId: null,
    editingFolderShortcut: null,
    draggingFolderShortcut: null,
    wallpaper: { ...DEFAULT_WALLPAPER_SETTINGS },
  });
});

afterEach(() => {
  clearToasts();
});

describe('layoutStore multi-page and pinned state', () => {
  describe('getVisibleLayout', () => {
    it('returns pinned items from page 0 followed by non-pinned items on the current page', () => {
      const pinnedClock = makeItem('clock', 0, 0, { type: 'clock', w: 2, h: 2, pinned: true });
      const page0Shortcut = makeItem('p0-sc', 3, 0, { pinned: false });
      const page1Shortcut = makeItem('p1-sc', 4, 0, { pinned: false });
      const strayPinnedOnPage1 = makeItem('stray-pin', 5, 0, { pinned: true });

      useLayoutStore.setState({
        pages: [[pinnedClock, page0Shortcut], [page1Shortcut, strayPinnedOnPage1]],
        currentPage: 0,
      });

      expect(useLayoutStore.getState().getVisibleLayout().map((item) => item.i)).toEqual([
        'clock',
        'p0-sc',
      ]);

      useLayoutStore.setState({ currentPage: 1 });
      expect(useLayoutStore.getState().getVisibleLayout().map((item) => item.i)).toEqual([
        'clock',
        'p1-sc',
      ]);
    });
  });

  describe('hasNonPinnedItems', () => {
    it('returns true only when the page exists and contains at least one non-pinned item', () => {
      const pinnedOnly = [makeItem('clock', 0, 0, { pinned: true })];
      const mixed = [makeItem('p1-sc', 2, 0, { pinned: false })];
      useLayoutStore.setState({ pages: [pinnedOnly, mixed, []] });

      const store = useLayoutStore.getState();
      expect(store.hasNonPinnedItems(0)).toBe(false);
      expect(store.hasNonPinnedItems(1)).toBe(true);
      expect(store.hasNonPinnedItems(2)).toBe(false);
      expect(store.hasNonPinnedItems(-1)).toBe(false);
      expect(store.hasNonPinnedItems(3)).toBe(false);
    });
  });

  describe('updateLayout', () => {
    it('replaces pages[0] directly when currentPage is 0', () => {
      const nextPage0 = [
        makeItem('clock', 1, 1, { type: 'clock', pinned: true }),
        makeItem('sc-1', 4, 2, { pinned: false }),
      ];
      useLayoutStore.setState({ pages: [[makeItem('old', 0, 0)], [makeItem('p1', 0, 0)]], currentPage: 0 });

      useLayoutStore.getState().updateLayout(nextPage0);

      expect(useLayoutStore.getState().pages[0]).toEqual(nextPage0);
      expect(useLayoutStore.getState().pages[1]).toEqual([makeItem('p1', 0, 0)]);
    });

    it('syncs pinned item positions back to pages[0] and writes non-pinned items to currentPage when on page > 0', () => {
      const pinnedClock = makeItem('clock', 0, 0, { type: 'clock', pinned: true });
      const pinnedSearch = makeItem('search', 2, 0, { type: 'search', pinned: true });
      const page0Only = makeItem('p0-only', 5, 0, { pinned: false });
      const page1Item = makeItem('p1-item', 3, 1, { pinned: false });

      useLayoutStore.setState({
        pages: [[pinnedClock, pinnedSearch, page0Only], [page1Item]],
        currentPage: 1,
      });

      const movedClock = { ...pinnedClock, x: 1, y: 2 };
      const movedPage1Item = { ...page1Item, x: 6, y: 3 };
      // Intentionally omit pinnedSearch from newLayout to verify existing pinned items are preserved.
      useLayoutStore.getState().updateLayout([movedClock, movedPage1Item]);

      expect(useLayoutStore.getState().pages[0]).toEqual([movedClock, pinnedSearch, page0Only]);
      expect(useLayoutStore.getState().pages[1]).toEqual([movedPage1Item]);
    });
  });

  describe('addPage and setCurrentPage', () => {
    it('adds pages up to MAX_PAGES, switches to the new page, and stops at MAX_PAGES', () => {
      for (let expectedLength = 2; expectedLength <= MAX_PAGES; expectedLength += 1) {
        useLayoutStore.getState().addPage();
        expect(useLayoutStore.getState().pages).toHaveLength(expectedLength);
        expect(useLayoutStore.getState().currentPage).toBe(expectedLength - 1);
      }

      useLayoutStore.getState().setCurrentPage(1);
      useLayoutStore.getState().addPage();
      expect(useLayoutStore.getState().pages).toHaveLength(MAX_PAGES);
      expect(useLayoutStore.getState().currentPage).toBe(1);

      useLayoutStore.getState().setCurrentPage(-1);
      useLayoutStore.getState().setCurrentPage(MAX_PAGES);
      expect(useLayoutStore.getState().currentPage).toBe(1);
    });
  });

  describe('removePage', () => {
    it('guards against removing page 0 or removing when only one page exists', () => {
      useLayoutStore.setState({ pages: [[makeItem('a', 0, 0)]], currentPage: 0 });
      useLayoutStore.getState().removePage(0);
      expect(useLayoutStore.getState().pages).toHaveLength(1);

      useLayoutStore.setState({ pages: [[makeItem('a', 0, 0)], [makeItem('b', 1, 0)]], currentPage: 1 });
      useLayoutStore.getState().removePage(0);
      expect(useLayoutStore.getState().pages).toHaveLength(2);
      expect(useLayoutStore.getState().currentPage).toBe(1);
    });

    it('removes a non-zero page, clamps currentPage when at the end, and closes delete dialog', () => {
      useLayoutStore.setState({
        pages: [[makeItem('p0', 0, 0)], [makeItem('p1', 1, 0)], [makeItem('p2', 2, 0)]],
        currentPage: 2,
        isDeletePageDialogOpen: true,
      });

      useLayoutStore.getState().removePage(2);

      expect(useLayoutStore.getState().pages.map((p) => p[0]?.i)).toEqual(['p0', 'p1']);
      expect(useLayoutStore.getState().currentPage).toBe(1);
      expect(useLayoutStore.getState().isDeletePageDialogOpen).toBe(false);

      // Removing page 1 while viewing page 0 keeps currentPage at 0.
      useLayoutStore.setState({ currentPage: 0, isDeletePageDialogOpen: true });
      useLayoutStore.getState().removePage(1);
      expect(useLayoutStore.getState().pages).toHaveLength(1);
      expect(useLayoutStore.getState().currentPage).toBe(0);
      expect(useLayoutStore.getState().isDeletePageDialogOpen).toBe(false);
    });
  });

  describe('togglePinned', () => {
    it('pins and unpins an item when no other page conflicts', () => {
      const item = makeItem('sc-1', 2, 2, { pinned: false });
      useLayoutStore.setState({ pages: [[], [item]], currentPage: 1 });

      useLayoutStore.getState().togglePinned('sc-1');

      expect(useLayoutStore.getState().pages[0]).toEqual([{ ...item, pinned: true }]);
      expect(useLayoutStore.getState().pages[1]).toEqual([]);
      expect(useToastStore.getState().toasts).toEqual([]);

      useLayoutStore.getState().togglePinned('sc-1');

      expect(useLayoutStore.getState().pages[0]).toEqual([]);
      expect(useLayoutStore.getState().pages[1]).toEqual([{ ...item, pinned: false }]);
      expect(useToastStore.getState().toasts).toEqual([]);
    });

    it('shows a conflict error toast and keeps pages unchanged when another page leaves no free cell', () => {
      const page0Item = makeItem('sc-p0', 2, 2, { pinned: false });
      const fullPage1: LayoutItem[] = Array.from({ length: 128 }, (_, index) =>
        makeItem(`p1-${index}`, index % 16, Math.floor(index / 16), { pinned: false }),
      );
      useLayoutStore.setState({ pages: [[page0Item], fullPage1], currentPage: 0 });
      const before = JSON.stringify(useLayoutStore.getState().pages);

      useLayoutStore.getState().togglePinned('sc-p0');

      expect(JSON.stringify(useLayoutStore.getState().pages)).toBe(before);
      expect(useToastStore.getState().toasts.at(-1)).toMatchObject({
        message: '其它页面在此位置有内容，无法固定',
        tone: 'error',
      });
    });
  });

  describe('removeItem transient state cleanup', () => {
    it('clears openFolderId, contextMenuTarget, editingWidgetId, and draggingFolderShortcut for the removed item', () => {
      const folder = makeItem('folder-1', 1, 1, { type: 'folder', data: { title: 'Work', items: [] } });
      useLayoutStore.setState({
        pages: [[folder]],
        openFolderId: 'folder-1',
        contextMenuTarget: { type: 'layout-item', itemId: 'folder-1' },
        editingWidgetId: 'folder-1',
        draggingFolderShortcut: { folderId: 'folder-1', shortcutId: 'sc-1' },
      });

      useLayoutStore.getState().removeItem('folder-1');

      const state = useLayoutStore.getState();
      expect(state.pages[0]).toEqual([]);
      expect(state.openFolderId).toBeNull();
      expect(state.contextMenuTarget).toBeNull();
      expect(state.editingWidgetId).toBeNull();
      expect(state.draggingFolderShortcut).toBeNull();
    });

    it('preserves transient state belonging to other items', () => {
      const removed = makeItem('sc-remove', 0, 0);
      const other = makeItem('folder-other', 2, 0, { type: 'folder', data: { items: [] } });
      useLayoutStore.setState({
        pages: [[removed, other]],
        openFolderId: 'folder-other',
        contextMenuTarget: { type: 'layout-item', itemId: 'folder-other' },
        editingWidgetId: 'folder-other',
        draggingFolderShortcut: { folderId: 'folder-other', shortcutId: 'sc-x' },
      });

      useLayoutStore.getState().removeItem('sc-remove');

      const state = useLayoutStore.getState();
      expect(state.openFolderId).toBe('folder-other');
      expect(state.contextMenuTarget).toEqual({ type: 'layout-item', itemId: 'folder-other' });
      expect(state.editingWidgetId).toBe('folder-other');
      expect(state.draggingFolderShortcut).toEqual({ folderId: 'folder-other', shortcutId: 'sc-x' });
    });
  });
});

describe('layoutStore setWallpaperSettings GALLERY_KEYS pause reset', () => {
  const galleryMutations: Array<[keyof WallpaperSettings, Partial<WallpaperSettings>]> = [
    ['source', { source: 'wallhaven' }],
    ['bingMarket', { bingMarket: 'en-US' }],
    ['unsplashTopic', { unsplashTopic: 'architecture' }],
    ['unsplashCustom', { unsplashCustom: 'minimalist desk' }],
    ['unsplashOrder', { unsplashOrder: 'latest' }],
    ['wallhavenTopic', { wallhavenTopic: 'space' }],
    ['wallhavenCustom', { wallhavenCustom: 'cyberpunk' }],
    ['wallhavenRange', { wallhavenRange: '1y' }],
  ];

  it.each(galleryMutations)(
    'resets paused to false when gallery key "%s" changes',
    (_key, patch) => {
      useLayoutStore.setState({
        wallpaper: { ...DEFAULT_WALLPAPER_SETTINGS, paused: true },
      });

      useLayoutStore.getState().setWallpaperSettings(patch);

      expect(useLayoutStore.getState().wallpaper).toMatchObject({
        ...patch,
        paused: false,
      });
    },
  );

  it('keeps paused intact when setting a gallery key to its already-current value', () => {
    useLayoutStore.setState({
      wallpaper: { ...DEFAULT_WALLPAPER_SETTINGS, paused: true },
    });

    useLayoutStore.getState().setWallpaperSettings({
      source: DEFAULT_WALLPAPER_SETTINGS.source,
      bingMarket: DEFAULT_WALLPAPER_SETTINGS.bingMarket,
    });

    expect(useLayoutStore.getState().wallpaper.paused).toBe(true);
  });

  it('keeps paused intact when changing non-gallery wallpaper settings', () => {
    useLayoutStore.setState({
      wallpaper: { ...DEFAULT_WALLPAPER_SETTINGS, paused: true },
    });

    useLayoutStore.getState().setWallpaperSettings({
      blur: 12,
      dim: 35,
      rotation: 'hourly',
      colorId: 'slate',
      customColor: '#112233',
      unsplashKey: 'test-key',
    });

    expect(useLayoutStore.getState().wallpaper).toMatchObject({
      blur: 12,
      dim: 35,
      rotation: 'hourly',
      colorId: 'slate',
      customColor: '#112233',
      unsplashKey: 'test-key',
      paused: true,
    });
  });

  describe('pageMeta sync and updatePageMeta', () => {
    it('keeps pageMeta synchronized across addPage and removePage', () => {
      useLayoutStore.setState({
        pages: [[makeItem('p0', 0, 0)]],
        pageMeta: [{ name: '主页', icon: { type: 'lucide', name: 'home' } }],
        currentPage: 0,
      });

      useLayoutStore.getState().addPage();
      expect(useLayoutStore.getState().pages).toHaveLength(2);
      expect(useLayoutStore.getState().pageMeta).toEqual([
        { name: '主页', icon: { type: 'lucide', name: 'home' } },
        { name: '' },
      ]);

      useLayoutStore.getState().updatePageMeta(1, {
        name: '工作',
        icon: { type: 'lucide', name: 'briefcase' },
      });
      useLayoutStore.getState().addPage();
      useLayoutStore.getState().updatePageMeta(2, {
        name: '开发',
        icon: { type: 'emoji', value: '💻' },
      });

      useLayoutStore.getState().removePage(1);
      expect(useLayoutStore.getState().pages).toHaveLength(2);
      expect(useLayoutStore.getState().pageMeta).toEqual([
        { name: '主页', icon: { type: 'lucide', name: 'home' } },
        { name: '开发', icon: { type: 'emoji', value: '💻' } },
      ]);
    });

    it('trims names, enforces 16-char cap, validates icons, clears icon with null, and ignores out-of-range indices', () => {
      useLayoutStore.setState({
        pages: [[makeItem('p0', 0, 0)], [makeItem('p1', 1, 0)]],
        pageMeta: [{ name: '' }, { name: '' }],
      });

      useLayoutStore.getState().updatePageMeta(1, {
        name: '  这是一个超过十六个字符的工作区名称测试  ',
        icon: { type: 'lucide', name: 'code' },
      });
      expect(useLayoutStore.getState().pageMeta[1]).toEqual({
        name: '这是一个超过十六个字符的工作区名',
        icon: { type: 'lucide', name: 'code' },
      });

      // Clear icon while preserving name
      useLayoutStore.getState().updatePageMeta(1, { icon: null });
      expect(useLayoutStore.getState().pageMeta[1]).toEqual({
        name: '这是一个超过十六个字符的工作区名',
      });

      // Out-of-bounds index is a no-op
      useLayoutStore.getState().updatePageMeta(-1, { name: '无效' });
      useLayoutStore.getState().updatePageMeta(5, { name: '无效' });
      expect(useLayoutStore.getState().pageMeta).toHaveLength(2);
    });
  });

  describe('addPageFromTemplate', () => {
    it('creates a blank page with empty metadata when templateId is blank', () => {
      useLayoutStore.setState({
        pages: [[makeItem('clock', 2, 0, { type: 'clock', w: 2, h: 2, pinned: true })]],
        pageMeta: [{ name: '主页' }],
        currentPage: 0,
      });

      const ok = useLayoutStore.getState().addPageFromTemplate('blank');
      const state = useLayoutStore.getState();

      expect(ok).toBe(true);
      expect(state.pages).toHaveLength(2);
      expect(state.pages[1]).toEqual([]);
      expect(state.pageMeta[1]).toEqual({ name: '' });
      expect(state.currentPage).toBe(1);
    });

    it('creates named, iconed pages for ai, dev, and study templates without overlapping pinned items or exiting the 16x8 grid', () => {
      const pinnedObstacles: LayoutItem[] = [
        makeItem('pin-clock', 5, 2, { type: 'clock', w: 2, h: 2, pinned: true }),
        makeItem('pin-search', 4, 4, { type: 'search', w: 8, h: 1, pinned: true }),
      ];

      useLayoutStore.setState({
        pages: [pinnedObstacles],
        pageMeta: [{ name: '主页' }],
        currentPage: 0,
      });

      const expectedNames = {
        ai: 'AI 灵感',
        dev: '研发工作台',
        study: '专注学习',
      } as const;

      for (const templateId of ['ai', 'dev', 'study'] as const) {
        const ok = useLayoutStore.getState().addPageFromTemplate(templateId);
        expect(ok).toBe(true);

        const state = useLayoutStore.getState();
        const pageIndex = state.pages.length - 1;
        expect(state.currentPage).toBe(pageIndex);
        expect(state.pageMeta[pageIndex].name).toBe(expectedNames[templateId]);
        expect(state.pageMeta[pageIndex].icon?.type).toBe('lucide');

        const visible = state.getVisibleLayout();
        expect(state.pages[pageIndex].length).toBeGreaterThan(0);

        for (let i = 0; i < visible.length; i += 1) {
          expect(fitsInGrid(visible[i])).toBe(true);
          for (let j = i + 1; j < visible.length; j += 1) {
            expect(overlaps(visible[i], visible[j])).toBe(false);
          }
        }
      }
    });

    it('enforces MAX_PAGES and generates unique item IDs when adding the same template twice', () => {
      useLayoutStore.setState({
        pages: [[makeItem('p0', 0, 0)]],
        pageMeta: [{ name: '主页' }],
        currentPage: 0,
      });

      expect(useLayoutStore.getState().addPageFromTemplate('ai')).toBe(true);
      expect(useLayoutStore.getState().addPageFromTemplate('ai')).toBe(true);

      const page1Ids = new Set(useLayoutStore.getState().pages[1].map((item) => item.i));
      const page2Ids = new Set(useLayoutStore.getState().pages[2].map((item) => item.i));
      for (const id of page1Ids) {
        expect(page2Ids.has(id)).toBe(false);
      }

      while (useLayoutStore.getState().pages.length < MAX_PAGES) {
        expect(useLayoutStore.getState().addPageFromTemplate('blank')).toBe(true);
      }

      const beforeLength = useLayoutStore.getState().pages.length;
      expect(useLayoutStore.getState().addPageFromTemplate('dev')).toBe(false);
      expect(useLayoutStore.getState().pages).toHaveLength(beforeLength);
    });
  });

  describe('reorderPage', () => {
    it('keeps pinned items anchored in pages[0], reorders non-pinned pages and pageMeta together, and tracks currentPage', () => {
      const pinnedClock = makeItem('clock-pin', 2, 0, { type: 'clock', w: 2, h: 2, pinned: true });
      const p0Item = makeItem('sc-0', 2, 2);
      const p1Item = makeItem('sc-1', 3, 2);
      const p2Item = makeItem('sc-2', 4, 2);

      useLayoutStore.setState({
        pages: [[pinnedClock, p0Item], [p1Item], [p2Item]],
        pageMeta: [
          { name: '主页', icon: { type: 'lucide', name: 'home' } },
          { name: '工作', icon: { type: 'lucide', name: 'briefcase' } },
          { name: '开发', icon: { type: 'lucide', name: 'code' } },
        ],
        currentPage: 0,
      });

      // Move page 0 -> 1
      expect(useLayoutStore.getState().reorderPage(0, 1)).toBe(true);
      let state = useLayoutStore.getState();
      expect(state.currentPage).toBe(1);
      expect(state.pageMeta.map((m) => m.name)).toEqual(['工作', '主页', '开发']);
      expect(state.pages[0].map((item) => item.i)).toEqual(['clock-pin', 'sc-1']);
      expect(state.pages[1].map((item) => item.i)).toEqual(['sc-0']);
      expect(state.pages[2].map((item) => item.i)).toEqual(['sc-2']);

      // Visible layout on every page still includes the pinned clock
      for (let p = 0; p < state.pages.length; p += 1) {
        useLayoutStore.getState().setCurrentPage(p);
        expect(useLayoutStore.getState().getVisibleLayout().some((item) => item.i === 'clock-pin')).toBe(true);
      }

      // Viewing page 0 ('工作'), move page 2 ('开发') -> 0; currentPage shifts to 1 (still '工作')
      useLayoutStore.getState().setCurrentPage(0);
      expect(useLayoutStore.getState().reorderPage(2, 0)).toBe(true);
      state = useLayoutStore.getState();
      expect(state.currentPage).toBe(1);
      expect(state.pageMeta.map((m) => m.name)).toEqual(['开发', '工作', '主页']);
      expect(state.pages[0].map((item) => item.i)).toEqual(['clock-pin', 'sc-2']);
      expect(state.pages[1].map((item) => item.i)).toEqual(['sc-1']);
      expect(state.pages[2].map((item) => item.i)).toEqual(['sc-0']);
    });

    it('returns false and leaves state untouched for invalid or no-op indices', () => {
      useLayoutStore.setState({
        pages: [[makeItem('p0', 0, 0)], [makeItem('p1', 1, 0)]],
        pageMeta: [{ name: 'A' }, { name: 'B' }],
        currentPage: 1,
      });

      expect(useLayoutStore.getState().reorderPage(0, 0)).toBe(false);
      expect(useLayoutStore.getState().reorderPage(-1, 1)).toBe(false);
      expect(useLayoutStore.getState().reorderPage(0, 2)).toBe(false);
      expect(useLayoutStore.getState().reorderPage(0.5, 1)).toBe(false);
      expect(useLayoutStore.getState().pageMeta.map((m) => m.name)).toEqual(['A', 'B']);
      expect(useLayoutStore.getState().currentPage).toBe(1);
    });
  });
});
