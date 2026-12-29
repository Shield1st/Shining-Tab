// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import {
  fitsInGrid,
  overlaps,
  resizeItem,
  togglePinned,
  type PlacedItem,
} from './placement';
import { DEFAULT_ITEM_SIZES, migrateLayoutState } from '../store/migrations';
import { useLayoutStore, type LayoutItem } from '../store/layoutStore';

type TestItem = PlacedItem & Pick<LayoutItem, 'type' | 'data'>;

function assertPlacementInvariants(pages: TestItem[][], label = '') {
  const pinned = (pages[0] ?? []).filter((item) => item.pinned);
  const seen = new Set<string>();

  for (const page of pages) {
    for (const item of page) {
      if (seen.has(item.i)) throw new Error(`${label}: duplicate id ${item.i}`);
      seen.add(item.i);
    }
  }

  pages.forEach((page, pageIndex) => {
    if (pageIndex > 0 && page.some((item) => item.pinned)) {
      throw new Error(`${label}: pinned item stored on page ${pageIndex + 1}`);
    }

    const visible = [...pinned, ...page.filter((item) => !item.pinned)];
    for (const item of visible) {
      if (!fitsInGrid(item)) {
        throw new Error(`${label}: item ${item.i} outside the grid`);
      }
    }
    for (let a = 0; a < visible.length; a += 1) {
      for (let b = a + 1; b < visible.length; b += 1) {
        if (overlaps(visible[a], visible[b])) {
          throw new Error(`${label}: ${visible[a].i} overlaps ${visible[b].i}`);
        }
      }
    }
  });
}

const findItem = (pages: TestItem[][], id: string) =>
  pages.flat().find((item) => item.i === id);

describe('placement', () => {
  it('G-02 keeps a resized clock in place when the new size fits', () => {
    const pages: TestItem[][] = [[{ i: 'clock', x: 0, y: 0, w: 2, h: 2, type: 'clock' }]];

    const result = resizeItem(pages, 'clock', 4, 2, 0);

    if (!result.ok) throw new Error('expected resize to succeed');
    expect(findItem(result.pages, 'clock')).toMatchObject({ x: 0, y: 0, w: 4, h: 2 });
    assertPlacementInvariants(result.pages, 'G-02');
  });

  it('G-03 moves the clock to the nearest free spot when blocked', () => {
    const pages: TestItem[][] = [
      [
        { i: 'clock', x: 0, y: 0, w: 2, h: 2, type: 'clock' },
        { i: 'shortcut', x: 2, y: 0, w: 1, h: 1, type: 'shortcut' },
      ],
    ];

    const result = resizeItem(pages, 'clock', 4, 2, 0);

    if (!result.ok) throw new Error('expected resize to succeed');
    expect(result.moved).toBe(true);
    expect(findItem(result.pages, 'clock')).toMatchObject({ x: 0, y: 1, w: 4, h: 2 });
    expect(findItem(result.pages, 'shortcut')).toMatchObject({ x: 2, y: 0, w: 1, h: 1 });
    assertPlacementInvariants(result.pages, 'G-03');
  });

  it('G-04 refuses to resize when the page has no room', () => {
    const fullPage = Array.from({ length: 32 }, (_, index): TestItem => ({
      i: index === 0 ? 'clock' : `item-${index}`,
      x: (index % 8) * 2,
      y: Math.floor(index / 8) * 2,
      w: 2,
      h: 2,
      type: index === 0 ? 'clock' : 'shortcut',
    }));
    const pages: TestItem[][] = [fullPage];
    const snapshot = JSON.parse(JSON.stringify(pages));

    const result = resizeItem(pages, 'clock', 4, 2, 0);

    expect(result.ok).toBe(false);
    expect(JSON.parse(JSON.stringify(result.pages))).toEqual(snapshot);
    assertPlacementInvariants(result.pages, 'G-04');
  });

  it('G-05 moves a pin to a position free on every page', () => {
    const pages: TestItem[][] = [
      [{ i: 'page-one', x: 0, y: 0, w: 1, h: 1, type: 'shortcut' }],
      [{ i: 'page-two', x: 0, y: 0, w: 1, h: 1, type: 'shortcut' }],
    ];

    const result = togglePinned(pages, 'page-one', 0);

    if (!result.ok) throw new Error('expected pin to succeed');
    expect(result.moved).toBe(true);
    expect(findItem(result.pages, 'page-one')).toMatchObject({ pinned: true, x: 1, y: 0 });
    expect(result.pages[1].map((item) => item.i)).toEqual(['page-two']);
    assertPlacementInvariants(result.pages, 'G-05');
  });

  it('G-06 repairs overlaps, out-of-grid items, missing sizes and old forecast size', () => {
    const migrated = migrateLayoutState(
      {
        pages: [
          [
            { i: 'still', x: 0, y: 0, w: 2, h: 2, type: 'clock' },
            { i: 'overlap', x: 0, y: 0, w: 2, h: 2, type: 'clock' },
            { i: 'too-wide', x: 15, y: 0, w: 3, h: 1, type: 'search' },
            { i: 'no-size', x: 5, y: 5, type: 'shortcut' },
            {
              i: 'weather',
              x: 8,
              y: 4,
              w: 3,
              h: 2,
              type: 'weather',
              data: { variant: 'forecast' },
            },
          ],
        ],
      },
      3,
    );

    const pages = migrated.pages as TestItem[][];
    assertPlacementInvariants(pages, 'G-06');
    expect(findItem(pages, 'weather')).toMatchObject({ x: 10, y: 4, w: 4, h: 2 });
    expect(findItem(pages, 'too-wide')!.x + findItem(pages, 'too-wide')!.w).toBeLessThanOrEqual(16);
    expect(findItem(pages, 'no-size')).toMatchObject({
      w: DEFAULT_ITEM_SIZES.shortcut.w,
      h: DEFAULT_ITEM_SIZES.shortcut.h,
    });
  });

  it('G-07 keeps invariants across 200 seeded random store actions', () => {
    let seed = 0x2f6e2b1;
    let nextId = 0;
    const random = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 0x100000000;
    };
    const randomInt = (max: number) => Math.floor(random() * max);

    const newFolder = (): LayoutItem => ({
      i: 'pinned-folder',
      x: 0,
      y: 0,
      w: 1,
      h: 1,
      type: 'folder',
      pinned: true,
      data: {
        title: '固定文件夹',
        items: [
          { id: 'pin-a', title: 'A', url: 'https://a.example' },
          { id: 'pin-b', title: 'B', url: 'https://b.example' },
          { id: 'pin-c', title: 'C', url: 'https://c.example' },
        ],
      },
    });

    useLayoutStore.setState({
      pages: [[newFolder()], [], []],
      currentPage: 0,
      isEditMode: false,
    });

    const types = ['shortcut', 'clock', 'search', 'weather', 'folder'];

    for (let step = 0; step < 200; step += 1) {
      const store = useLayoutStore.getState();
      const items = store.pages.flat();
      const pick = () => items[randomInt(items.length)];
      const operation = randomInt(9);

      if (operation === 0 || items.length === 0) {
        const type = types[randomInt(types.length)];
        const size = DEFAULT_ITEM_SIZES[type] ?? { w: 2, h: 2 };
        store.addItem({
          i: `rnd-${nextId}`,
          x: randomInt(16) - 2,
          y: randomInt(9) - 1,
          w: size.w,
          h: size.h,
          type,
        });
        nextId += 1;
      } else if (operation === 1) {
        const target = pick();
        store.changeVariant(target.i, 'random', 1 + randomInt(4), 1 + randomInt(2));
      } else if (operation === 2) {
        store.togglePinned(pick().i);
      } else if (operation === 3) {
        store.removeItem(pick().i);
      } else if (operation === 4) {
        store.setCurrentPage(randomInt(store.pages.length));
      } else if (operation === 5) {
        store.addPage();
      } else if (operation === 6) {
        store.removePage(1 + randomInt(Math.max(1, store.pages.length - 1)));
      } else if (operation === 7) {
        const folder = items.find(
          (item) => item.type === 'folder' && item.pinned && (item.data?.items?.length ?? 0) > 0,
        );
        if (folder) {
          const shortcuts = folder.data?.items ?? [];
          const shortcut = shortcuts[randomInt(shortcuts.length)];
          store.extractShortcutFromFolder(folder.i, shortcut.id, {
            x: randomInt(16),
            y: randomInt(8),
          });
        }
      } else {
        // Simulates an RGL drag write: move one visible item to a random free position.
        const target = pick();
        const visible = store.getVisibleLayout().filter((item) => item.i !== target.i);
        const positions: { x: number; y: number }[] = [];
        for (let y = 0; y <= 8 - target.h; y += 1) {
          for (let x = 0; x <= 16 - target.w; x += 1) {
            const collides = visible.some(
              (other) =>
                x < other.x + other.w &&
                other.x < x + target.w &&
                y < other.y + other.h &&
                other.y < y + target.h,
            );
            if (!collides) positions.push({ x, y });
          }
        }
        if (positions.length > 0) {
          const position = positions[randomInt(positions.length)];
          store.updateLayout(
            store
              .getVisibleLayout()
              .map((item) => (item.i === target.i ? { ...item, ...position } : item)),
          );
        }
      }

      assertPlacementInvariants(useLayoutStore.getState().pages, `G-07 step ${step}`);
    }
  });
});
