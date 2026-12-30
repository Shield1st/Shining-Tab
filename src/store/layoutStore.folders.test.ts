import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  useLayoutStore,
  type FolderShortcutItem,
  type LayoutItem,
} from './layoutStore';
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

function makeShortcut(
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
    minW: 1,
    minH: 1,
    type: 'shortcut',
    pinned: false,
    data: {
      title: `Title ${id}`,
      url: `https://${id}.example.com`,
      iconUrl: `https://${id}.example.com/favicon.ico`,
      iconMode: 'auto',
    },
    ...overrides,
  };
}

function makeFolderShortcut(
  id: string,
  overrides: Partial<FolderShortcutItem> = {},
): FolderShortcutItem {
  return {
    id,
    title: `Title ${id}`,
    url: `https://${id}.example.com`,
    iconUrl: `https://${id}.example.com/favicon.ico`,
    iconMode: 'auto',
    ...overrides,
  };
}

function makeFolder(
  id: string,
  x: number,
  y: number,
  items: FolderShortcutItem[],
  overrides: Partial<LayoutItem> = {},
): LayoutItem {
  return {
    i: id,
    x,
    y,
    w: 1,
    h: 1,
    minW: 1,
    minH: 1,
    type: 'folder',
    pinned: false,
    data: {
      title: '文件夹',
      items,
    },
    ...overrides,
  };
}

function makeFullPage(prefix: string): LayoutItem[] {
  return Array.from({ length: 128 }, (_, index) => ({
    i: `${prefix}-${index}`,
    x: index % 16,
    y: Math.floor(index / 16),
    w: 1,
    h: 1,
    type: 'shortcut',
    pinned: false,
  }));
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
    openFolderId: null,
    contextMenuTarget: null,
    editingWidgetId: null,
    editingFolderShortcut: null,
    draggingFolderShortcut: null,
  });
});

afterEach(() => {
  clearToasts();
  vi.restoreAllMocks();
});

describe('layoutStore folder actions', () => {
  describe('mergeItemsIntoFolder and auto-naming', () => {
    it('merges two shortcuts on the same page into a new folder at the target position', () => {
      vi.spyOn(Date, 'now').mockReturnValue(1700000000000);
      const source = makeShortcut('sc-src', 1, 2, {
        data: {
          title: 'Source',
          url: 'https://source.test',
          base64Icon: 'data:image/png;base64,SRC',
          iconMode: 'manual',
        },
      });
      const target = makeShortcut('sc-tgt', 5, 3, {
        data: {
          title: 'Target',
          url: 'https://target.test',
          iconUrl: 'https://target.test/icon.png',
          iconMode: 'auto',
        },
      });
      useLayoutStore.setState({
        pages: [[source, target]],
        openFolderId: 'sc-tgt',
      });

      useLayoutStore.getState().mergeItemsIntoFolder('sc-src', 'sc-tgt');

      const page = useLayoutStore.getState().pages[0];
      expect(page).toHaveLength(1);
      expect(page[0]).toEqual({
        i: 'folder-1700000000000',
        x: 5,
        y: 3,
        w: 1,
        h: 1,
        minW: 1,
        minH: 1,
        type: 'folder',
        pinned: false,
        data: {
          title: '文件夹',
          items: [
            {
              id: 'sc-tgt',
              title: 'Target',
              url: 'https://target.test',
              iconUrl: 'https://target.test/icon.png',
              base64Icon: undefined,
              iconMode: 'auto',
            },
            {
              id: 'sc-src',
              title: 'Source',
              url: 'https://source.test',
              iconUrl: undefined,
              base64Icon: 'data:image/png;base64,SRC',
              iconMode: 'manual',
            },
          ],
        },
      });
      expect(useLayoutStore.getState().openFolderId).toBe('folder-1700000000000');
    });

    it('merges a shortcut into an existing folder by appending it to data.items', () => {
      const folder = makeFolder('folder-1', 2, 2, [
        makeFolderShortcut('a'),
        makeFolderShortcut('b'),
      ]);
      const incoming = makeShortcut('c', 4, 2);
      useLayoutStore.setState({ pages: [[folder, incoming]] });

      useLayoutStore.getState().mergeItemsIntoFolder('c', 'folder-1');

      const page = useLayoutStore.getState().pages[0];
      expect(page).toHaveLength(1);
      expect(page[0].i).toBe('folder-1');
      expect(page[0].data?.items?.map((item) => item.id)).toEqual(['a', 'b', 'c']);
    });

    it('auto-names newly created folders sequentially and reuses missing indices', () => {
      const existingFolder1 = makeFolder('f1', 0, 0, [makeFolderShortcut('a'), makeFolderShortcut('b')], {
        data: { title: '文件夹', items: [makeFolderShortcut('a'), makeFolderShortcut('b')] },
      });
      const existingFolder3 = makeFolder('f3', 1, 0, [makeFolderShortcut('c'), makeFolderShortcut('d')], {
        data: { title: '文件夹 3', items: [makeFolderShortcut('c'), makeFolderShortcut('d')] },
      });
      const s1 = makeShortcut('s1', 2, 0);
      const s2 = makeShortcut('s2', 3, 0);
      const s3 = makeShortcut('s3', 4, 0);
      const s4 = makeShortcut('s4', 5, 0);

      useLayoutStore.setState({
        pages: [[existingFolder1, existingFolder3, s1, s2, s3, s4]],
      });

      let tick = 1000;
      vi.spyOn(Date, 'now').mockImplementation(() => {
        tick += 1;
        return tick;
      });

      useLayoutStore.getState().mergeItemsIntoFolder('s1', 's2');
      const firstNewFolder = useLayoutStore.getState().pages[0].find((item) => item.i === 'folder-1001');
      expect(firstNewFolder?.data?.title).toBe('文件夹 2');

      useLayoutStore.getState().mergeItemsIntoFolder('s3', 's4');
      const secondNewFolder = useLayoutStore.getState().pages[0].find((item) => item.i === 'folder-1002');
      expect(secondNewFolder?.data?.title).toBe('文件夹 4');
    });

    it('ignores invalid merge attempts (self, missing, non-shortcut source, widget target, cross-page, pinned mismatch)', () => {
      const s1 = makeShortcut('s1', 0, 0, { pinned: false });
      const s2 = makeShortcut('s2', 1, 0, { pinned: true });
      const s3 = makeShortcut('s3', 2, 0, { pinned: false });
      const clock: LayoutItem = { i: 'clock', x: 3, y: 0, w: 2, h: 2, type: 'clock', pinned: false };
      const folder = makeFolder('f1', 5, 0, [makeFolderShortcut('a'), makeFolderShortcut('b')]);

      useLayoutStore.setState({ pages: [[s1, s2, clock, folder], [s3]] });
      const before = JSON.stringify(useLayoutStore.getState().pages);

      const store = useLayoutStore.getState();
      store.mergeItemsIntoFolder('s1', 's1'); // same id
      store.mergeItemsIntoFolder('missing', 's1'); // missing source
      store.mergeItemsIntoFolder('s1', 'missing'); // missing target
      store.mergeItemsIntoFolder('f1', 's1'); // folder cannot be source
      store.mergeItemsIntoFolder('clock', 's1'); // widget cannot be source
      store.mergeItemsIntoFolder('s1', 'clock'); // widget cannot be target
      store.mergeItemsIntoFolder('s1', 's3'); // different pages
      store.mergeItemsIntoFolder('s1', 's2'); // pinned mismatch

      expect(JSON.stringify(useLayoutStore.getState().pages)).toBe(before);
    });
  });

  describe('updateFolderShortcut', () => {
    it('updates only the targeted shortcut inside a folder', () => {
      const folder = makeFolder('f1', 2, 1, [
        makeFolderShortcut('a', { title: 'Old A', url: 'https://a.old' }),
        makeFolderShortcut('b', { title: 'Old B', url: 'https://b.old' }),
      ]);
      const otherPageShortcut = makeShortcut('p2', 0, 0);
      useLayoutStore.setState({ pages: [[folder], [otherPageShortcut]] });

      useLayoutStore.getState().updateFolderShortcut('f1', 'a', {
        title: 'New A',
        url: 'https://a.new',
        iconMode: 'letter',
      });

      const updatedItems = useLayoutStore.getState().pages[0][0].data?.items;
      expect(updatedItems).toEqual([
        {
          id: 'a',
          title: 'New A',
          url: 'https://a.new',
          iconUrl: 'https://a.example.com/favicon.ico',
          iconMode: 'letter',
        },
        {
          id: 'b',
          title: 'Old B',
          url: 'https://b.old',
          iconUrl: 'https://b.example.com/favicon.ico',
          iconMode: 'auto',
        },
      ]);
      expect(useLayoutStore.getState().pages[1]).toEqual([otherPageShortcut]);
    });

    it('is a no-op for missing folder, non-folder item, or missing shortcut id', () => {
      const shortcut = makeShortcut('sc-1', 0, 0);
      const folder = makeFolder('f1', 1, 0, [makeFolderShortcut('a'), makeFolderShortcut('b')]);
      useLayoutStore.setState({ pages: [[shortcut, folder]] });
      const before = JSON.stringify(useLayoutStore.getState().pages);

      useLayoutStore.getState().updateFolderShortcut('missing', 'a', { title: 'X' });
      useLayoutStore.getState().updateFolderShortcut('sc-1', 'a', { title: 'X' });
      useLayoutStore.getState().updateFolderShortcut('f1', 'missing-sc', { title: 'X' });

      expect(JSON.stringify(useLayoutStore.getState().pages)).toBe(before);
    });
  });

  describe('removeShortcutFromFolder', () => {
    it('keeps the folder when 2 or more shortcuts remain and clears matching transient state', () => {
      const folder = makeFolder('f1', 2, 3, [
        makeFolderShortcut('a'),
        makeFolderShortcut('b'),
        makeFolderShortcut('c'),
      ]);
      useLayoutStore.setState({
        pages: [[folder]],
        openFolderId: 'f1',
        contextMenuTarget: { type: 'folder-shortcut', folderId: 'f1', shortcutId: 'b' },
        editingFolderShortcut: { folderId: 'f1', shortcutId: 'b' },
        draggingFolderShortcut: { folderId: 'f1', shortcutId: 'b' },
      });

      useLayoutStore.getState().removeShortcutFromFolder('f1', 'b');

      const state = useLayoutStore.getState();
      expect(state.pages[0]).toHaveLength(1);
      expect(state.pages[0][0].type).toBe('folder');
      expect(state.pages[0][0].data?.items?.map((item) => item.id)).toEqual(['a', 'c']);
      expect(state.openFolderId).toBe('f1');
      expect(state.contextMenuTarget).toBeNull();
      expect(state.editingFolderShortcut).toBeNull();
      expect(state.draggingFolderShortcut).toBeNull();
    });

    it('dissolves the folder into a standalone shortcut when 1 shortcut remains', () => {
      const folder = makeFolder(
        'f1',
        4,
        5,
        [makeFolderShortcut('a'), makeFolderShortcut('b', { title: 'Survivor', url: 'https://survivor.test' })],
        { pinned: true },
      );
      useLayoutStore.setState({
        pages: [[folder]],
        openFolderId: 'f1',
      });

      useLayoutStore.getState().removeShortcutFromFolder('f1', 'a');

      const state = useLayoutStore.getState();
      expect(state.pages[0]).toEqual([
        {
          i: 'b',
          x: 4,
          y: 5,
          w: 1,
          h: 1,
          minW: 1,
          minH: 1,
          type: 'shortcut',
          pinned: true,
          data: {
            title: 'Survivor',
            url: 'https://survivor.test',
            iconUrl: 'https://b.example.com/favicon.ico',
            base64Icon: undefined,
            iconMode: 'auto',
          },
        },
      ]);
      expect(state.openFolderId).toBeNull();
    });

    it('removes the folder completely when 0 shortcuts remain', () => {
      const folder = makeFolder('f1', 4, 5, [makeFolderShortcut('only')]);
      useLayoutStore.setState({
        pages: [[folder]],
        openFolderId: 'f1',
      });

      useLayoutStore.getState().removeShortcutFromFolder('f1', 'only');

      expect(useLayoutStore.getState().pages[0]).toEqual([]);
      expect(useLayoutStore.getState().openFolderId).toBeNull();
    });

    it('is a no-op when folder or shortcut does not exist', () => {
      const folder = makeFolder('f1', 1, 1, [makeFolderShortcut('a'), makeFolderShortcut('b')]);
      useLayoutStore.setState({ pages: [[folder]], openFolderId: 'f1' });
      const before = JSON.stringify(useLayoutStore.getState().pages);

      useLayoutStore.getState().removeShortcutFromFolder('missing', 'a');
      useLayoutStore.getState().removeShortcutFromFolder('f1', 'missing');

      expect(JSON.stringify(useLayoutStore.getState().pages)).toBe(before);
      expect(useLayoutStore.getState().openFolderId).toBe('f1');
    });
  });

  describe('extractShortcutFromFolder', () => {
    it('extracts a shortcut to desiredPosition while keeping a 3-item folder open', () => {
      const folder = makeFolder('f1', 2, 2, [
        makeFolderShortcut('a'),
        makeFolderShortcut('b'),
        makeFolderShortcut('c'),
      ]);
      useLayoutStore.setState({
        pages: [[folder]],
        openFolderId: 'f1',
        draggingFolderShortcut: { folderId: 'f1', shortcutId: 'b' },
      });

      useLayoutStore.getState().extractShortcutFromFolder('f1', 'b', { x: 6, y: 3 });

      const state = useLayoutStore.getState();
      expect(state.pages[0]).toHaveLength(2);
      const updatedFolder = state.pages[0].find((item) => item.i === 'f1');
      const extracted = state.pages[0].find((item) => item.i === 'b');
      expect(updatedFolder?.data?.items?.map((item) => item.id)).toEqual(['a', 'c']);
      expect(extracted).toMatchObject({
        i: 'b',
        x: 6,
        y: 3,
        w: 1,
        h: 1,
        type: 'shortcut',
        pinned: false,
      });
      expect(state.openFolderId).toBe('f1');
      expect(state.draggingFolderShortcut).toBeNull();
    });

    it('dissolves the folder and closes openFolderId when 1 shortcut remains after extraction', () => {
      const folder = makeFolder('f1', 3, 2, [makeFolderShortcut('a'), makeFolderShortcut('b')]);
      useLayoutStore.setState({
        pages: [[folder]],
        openFolderId: 'f1',
        draggingFolderShortcut: { folderId: 'f1', shortcutId: 'a' },
      });

      useLayoutStore.getState().extractShortcutFromFolder('f1', 'a', { x: 7, y: 2 });

      const state = useLayoutStore.getState();
      expect(state.pages[0].some((item) => item.type === 'folder')).toBe(false);
      expect(state.pages[0]).toHaveLength(2);
      expect(state.pages[0].find((item) => item.i === 'b')).toMatchObject({
        x: 3,
        y: 2,
        type: 'shortcut',
      });
      expect(state.pages[0].find((item) => item.i === 'a')).toMatchObject({
        x: 7,
        y: 2,
        type: 'shortcut',
      });
      expect(state.openFolderId).toBeNull();
      expect(state.draggingFolderShortcut).toBeNull();
    });

    it('removes the folder and places the sole extracted shortcut when 0 shortcuts remain', () => {
      const folder = makeFolder('f1', 3, 2, [makeFolderShortcut('only')]);
      useLayoutStore.setState({
        pages: [[folder]],
        openFolderId: 'f1',
      });

      useLayoutStore.getState().extractShortcutFromFolder('f1', 'only');

      const state = useLayoutStore.getState();
      expect(state.pages[0]).toHaveLength(1);
      expect(state.pages[0][0]).toMatchObject({
        i: 'only',
        x: 3,
        y: 2,
        type: 'shortcut',
      });
      expect(state.openFolderId).toBeNull();
    });

    it('preserves pinned status and respects obstacles across pages for pinned folders', () => {
      const pinnedFolder = makeFolder(
        'f-pin',
        0,
        0,
        [makeFolderShortcut('a'), makeFolderShortcut('b')],
        { pinned: true },
      );
      const page1Blocker = makeShortcut('blocker', 1, 0, { pinned: false });
      useLayoutStore.setState({
        pages: [[pinnedFolder], [page1Blocker]],
        openFolderId: 'f-pin',
      });

      useLayoutStore.getState().extractShortcutFromFolder('f-pin', 'a', { x: 1, y: 0 });

      const extracted = useLayoutStore.getState().pages[0].find((item) => item.i === 'a');
      expect(extracted).toBeDefined();
      expect(extracted?.pinned).toBe(true);
      // (1, 0) is blocked by page 1, (0, 0) is occupied by dissolved 'b', so nearest free avoids both
      expect(`${extracted?.x},${extracted?.y}`).not.toBe('1,0');
      expect(`${extracted?.x},${extracted?.y}`).not.toBe('0,0');
    });

    it('shows an error toast and keeps pages unchanged when no free cell exists', () => {
      const fullPage = makeFullPage('cell');
      fullPage[0] = makeFolder('f-full', 0, 0, [
        makeFolderShortcut('a'),
        makeFolderShortcut('b'),
      ]);
      useLayoutStore.setState({
        pages: [fullPage],
        openFolderId: 'f-full',
      });
      const before = JSON.stringify(useLayoutStore.getState().pages);

      useLayoutStore.getState().extractShortcutFromFolder('f-full', 'a', { x: 0, y: 0 });

      expect(JSON.stringify(useLayoutStore.getState().pages)).toBe(before);
      expect(useLayoutStore.getState().openFolderId).toBe('f-full');
      expect(useToastStore.getState().toasts.at(-1)).toMatchObject({
        message: '这里放不下',
        tone: 'error',
      });
    });

    it('is a no-op for missing folder, non-folder item, or missing shortcut id', () => {
      const folder = makeFolder('f1', 0, 0, [makeFolderShortcut('a'), makeFolderShortcut('b')]);
      const shortcut = makeShortcut('sc-1', 1, 0);
      useLayoutStore.setState({ pages: [[folder, shortcut]] });
      const before = JSON.stringify(useLayoutStore.getState().pages);

      useLayoutStore.getState().extractShortcutFromFolder('missing', 'a');
      useLayoutStore.getState().extractShortcutFromFolder('sc-1', 'a');
      useLayoutStore.getState().extractShortcutFromFolder('f1', 'missing');

      expect(JSON.stringify(useLayoutStore.getState().pages)).toBe(before);
      expect(useToastStore.getState().toasts).toEqual([]);
    });
  });

  describe('moveShortcutToPage and moveShortcutToFolder', () => {
    it('preserves custom iconText, iconBgColor, and iconEmoji through folder merge and extraction', () => {
      const textBadge = makeShortcut('s-badge', 0, 0, {
        data: {
          title: 'Build',
          url: 'https://ci.example.com',
          iconMode: 'text',
          iconText: 'CI',
          iconBgColor: 'emerald',
        },
      });
      const emojiShortcut = makeShortcut('s-emoji', 1, 0, {
        data: {
          title: 'Reading',
          url: 'https://read.example.com',
          iconMode: 'emoji',
          iconEmoji: '📚',
          iconBgColor: 'amber',
        },
      });
      useLayoutStore.setState({ pages: [[textBadge, emojiShortcut]] });

      useLayoutStore.getState().mergeItemsIntoFolder('s-badge', 's-emoji');
      const folder = useLayoutStore.getState().pages[0].find((item) => item.type === 'folder');
      expect(folder).toBeDefined();
      expect(folder?.data?.items).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            id: 's-badge',
            iconMode: 'text',
            iconText: 'CI',
            iconBgColor: 'emerald',
          }),
          expect.objectContaining({
            id: 's-emoji',
            iconMode: 'emoji',
            iconEmoji: '📚',
            iconBgColor: 'amber',
          }),
        ]),
      );

      useLayoutStore.getState().extractShortcutFromFolder(folder!.i, 's-badge', { x: 4, y: 2 });
      const extracted = useLayoutStore.getState().pages[0].find((item) => item.i === 's-badge');
      const remaining = useLayoutStore.getState().pages[0].find((item) => item.i === 's-emoji');
      expect(extracted?.data).toMatchObject({
        iconMode: 'text',
        iconText: 'CI',
        iconBgColor: 'emerald',
      });
      expect(remaining?.data).toMatchObject({
        iconMode: 'emoji',
        iconEmoji: '📚',
        iconBgColor: 'amber',
      });
    });

    it('moves a top-level grid shortcut to another page and preserves custom icon metadata', () => {
      const shortcut = makeShortcut('sc-1', 2, 1, {
        data: {
          title: 'Docs',
          url: 'https://docs.example.com',
          iconMode: 'text',
          iconText: 'DOC',
          iconBgColor: 'indigo',
        },
      });
      useLayoutStore.setState({ pages: [[shortcut], []], currentPage: 0 });

      const moved = useLayoutStore
        .getState()
        .moveShortcutToPage({ type: 'layout-item', itemId: 'sc-1' }, 1);

      expect(moved).toBe(true);
      expect(useLayoutStore.getState().pages[0]).toHaveLength(0);
      expect(useLayoutStore.getState().pages[1]).toHaveLength(1);
      expect(useLayoutStore.getState().pages[1][0].data).toMatchObject({
        iconMode: 'text',
        iconText: 'DOC',
        iconBgColor: 'indigo',
      });
    });

    it('moves a folder shortcut to another page, dissolves a 2-item folder, and closes openFolderId', () => {
      const folder = makeFolder('f1', 3, 2, [
        makeFolderShortcut('a', { iconMode: 'emoji', iconEmoji: '🚀', iconBgColor: 'glass' }),
        makeFolderShortcut('b', { iconMode: 'text', iconText: 'API', iconBgColor: 'rose' }),
      ]);
      useLayoutStore.setState({
        pages: [[folder], []],
        openFolderId: 'f1',
      });

      const moved = useLayoutStore
        .getState()
        .moveShortcutToPage({ type: 'folder-shortcut', folderId: 'f1', shortcutId: 'a' }, 1);

      expect(moved).toBe(true);
      const state = useLayoutStore.getState();
      expect(state.openFolderId).toBeNull();
      expect(state.pages[0]).toHaveLength(1);
      expect(state.pages[0][0]).toMatchObject({
        i: 'b',
        x: 3,
        y: 2,
        type: 'shortcut',
        data: expect.objectContaining({ iconMode: 'text', iconText: 'API', iconBgColor: 'rose' }),
      });
      expect(state.pages[1]).toHaveLength(1);
      expect(state.pages[1][0]).toMatchObject({
        i: 'a',
        type: 'shortcut',
        data: expect.objectContaining({ iconMode: 'emoji', iconEmoji: '🚀', iconBgColor: 'glass' }),
      });
    });

    it('shows 目标页面空间不足 error toast and leaves state untouched when target page is full', () => {
      const folder = makeFolder('f1', 0, 0, [makeFolderShortcut('a'), makeFolderShortcut('b')]);
      const fullPage2 = makeFullPage('p2');
      useLayoutStore.setState({
        pages: [[folder], fullPage2],
        openFolderId: 'f1',
      });
      const before = JSON.stringify(useLayoutStore.getState().pages);

      const moved = useLayoutStore
        .getState()
        .moveShortcutToPage({ type: 'folder-shortcut', folderId: 'f1', shortcutId: 'a' }, 1);

      expect(moved).toBe(false);
      expect(JSON.stringify(useLayoutStore.getState().pages)).toBe(before);
      expect(useLayoutStore.getState().openFolderId).toBe('f1');
      expect(useToastStore.getState().toasts.at(-1)).toMatchObject({
        message: '目标页面空间不足',
        tone: 'error',
      });
    });

    it('moves a grid shortcut into a folder on another page', () => {
      const shortcut = makeShortcut('sc-1', 1, 1, {
        data: {
          title: 'GitLab',
          url: 'https://gitlab.example.com',
          iconMode: 'text',
          iconText: 'GL',
          iconBgColor: 'sunset',
        },
      });
      const targetFolder = makeFolder('f-work', 2, 2, [
        makeFolderShortcut('w1'),
        makeFolderShortcut('w2'),
      ]);
      useLayoutStore.setState({ pages: [[shortcut], [targetFolder]] });

      const moved = useLayoutStore
        .getState()
        .moveShortcutToFolder({ type: 'layout-item', itemId: 'sc-1' }, 'f-work');

      expect(moved).toBe(true);
      expect(useLayoutStore.getState().pages[0]).toHaveLength(0);
      const updatedFolder = useLayoutStore.getState().pages[1][0];
      expect(updatedFolder.data?.items?.map((item) => item.id)).toEqual(['w1', 'w2', 'sc-1']);
      expect(updatedFolder.data?.items?.[2]).toMatchObject({
        id: 'sc-1',
        iconMode: 'text',
        iconText: 'GL',
        iconBgColor: 'sunset',
      });
    });

    it('moves a folder shortcut into another folder on the same page and dissolves the source folder', () => {
      const sourceFolder = makeFolder('f-src', 0, 0, [
        makeFolderShortcut('s1', { iconMode: 'emoji', iconEmoji: '🔥' }),
        makeFolderShortcut('s2'),
      ]);
      const destFolder = makeFolder('f-dst', 4, 0, [
        makeFolderShortcut('d1'),
        makeFolderShortcut('d2'),
      ]);
      useLayoutStore.setState({
        pages: [[sourceFolder, destFolder]],
        openFolderId: 'f-src',
      });

      const moved = useLayoutStore
        .getState()
        .moveShortcutToFolder(
          { type: 'folder-shortcut', folderId: 'f-src', shortcutId: 's1' },
          'f-dst',
        );

      expect(moved).toBe(true);
      const state = useLayoutStore.getState();
      expect(state.openFolderId).toBeNull();
      expect(state.pages[0].find((item) => item.i === 'f-src')).toBeUndefined();
      expect(state.pages[0].find((item) => item.i === 's2')).toMatchObject({
        x: 0,
        y: 0,
        type: 'shortcut',
      });
      const updatedDst = state.pages[0].find((item) => item.i === 'f-dst');
      expect(updatedDst?.data?.items?.map((item) => item.id)).toEqual(['d1', 'd2', 's1']);
      expect(updatedDst?.data?.items?.[2]).toMatchObject({
        iconMode: 'emoji',
        iconEmoji: '🔥',
      });
    });

    it('supports addItem with targetPageIndex and addShortcutToFolder', () => {
      const folder = makeFolder('f2', 1, 1, [makeFolderShortcut('x1'), makeFolderShortcut('x2')]);
      useLayoutStore.setState({ pages: [[], [folder]], currentPage: 0 });

      const addedToPage = useLayoutStore.getState().addItem(makeShortcut('sc-p2', 0, Infinity), 1);
      expect(addedToPage).toBe(true);
      expect(useLayoutStore.getState().pages[1].some((item) => item.i === 'sc-p2')).toBe(true);

      const addedToFolder = useLayoutStore
        .getState()
        .addShortcutToFolder('f2', makeFolderShortcut('x3', { iconMode: 'text', iconText: 'CI' }));
      expect(addedToFolder).toBe(true);
      const updatedFolder = useLayoutStore.getState().pages[1].find((item) => item.i === 'f2');
      expect(updatedFolder?.data?.items?.map((item) => item.id)).toEqual(['x1', 'x2', 'x3']);
    });
  });
});
