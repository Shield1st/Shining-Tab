/**
 * Grid placement rules. CORE MODULE (docs/redesign/DESIGN.md §10.1, §9) — pure functions; omp must not modify.
 *
 * Model: `pages[0]` holds pinned items (pinned: true) which are visible on every page.
 * The visible layout of page p = pinned items of pages[0] + non-pinned items of pages[p].
 * Invariant after every operation: no two items visible on the same page overlap,
 * and every item lies inside the grid (x ≥ 0, x + w ≤ cols, y ≥ 0).
 */

/** 16 columns since v0.3.1 (was 12): the grid spans nearly the full width (DESIGN §10.1). */
export const GRID_COLS = 16;
export const GRID_ROWS = 8;
/** Rows searched when repairing data that cannot fit into GRID_ROWS. */
const REPAIR_ROWS = 64;

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface PlacedItem extends Rect {
  i: string;
  pinned?: boolean;
}

export interface GridOptions {
  cols?: number;
  rows?: number;
}

export const overlaps = (a: Rect, b: Rect): boolean =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

export const fitsInGrid = (rect: Rect, { cols = GRID_COLS, rows = GRID_ROWS }: GridOptions = {}): boolean =>
  rect.x >= 0 && rect.y >= 0 && rect.w >= 1 && rect.h >= 1 && rect.x + rect.w <= cols && rect.y + rect.h <= rows;

export const isFree = (rect: Rect, obstacles: readonly Rect[]): boolean =>
  obstacles.every((obstacle) => !overlaps(rect, obstacle));

/**
 * Nearest free top-left cell to `origin` for a w×h item.
 * Order: squared Euclidean distance, then y, then x. Returns null when nothing fits.
 */
export const findNearestFree = (
  obstacles: readonly Rect[],
  w: number,
  h: number,
  origin: { x: number; y: number },
  options: GridOptions = {},
): { x: number; y: number } | null => {
  const cols = options.cols ?? GRID_COLS;
  const rows = options.rows ?? GRID_ROWS;
  if (w > cols || h > rows) return null;

  let best: { x: number; y: number; score: number } | null = null;
  for (let y = 0; y + h <= rows; y += 1) {
    for (let x = 0; x + w <= cols; x += 1) {
      const dx = x - origin.x;
      const dy = y - origin.y;
      const score = dx * dx + dy * dy;
      if (best && (score > best.score || (score === best.score && (y > best.y || (y === best.y && x > best.x))))) {
        continue;
      }
      if (isFree({ x, y, w, h }, obstacles)) best = { x, y, score };
    }
  }
  return best ? { x: best.x, y: best.y } : null;
};

/** First free cell in reading order (top-to-bottom, left-to-right). */
export const findFirstFree = (
  obstacles: readonly Rect[],
  w: number,
  h: number,
  options: GridOptions = {},
): { x: number; y: number } | null => {
  const cols = options.cols ?? GRID_COLS;
  const rows = options.rows ?? GRID_ROWS;
  for (let y = 0; y + h <= rows; y += 1) {
    for (let x = 0; x + w <= cols; x += 1) {
      if (isFree({ x, y, w, h }, obstacles)) return { x, y };
    }
  }
  return null;
};

// ---------------------------------------------------------------------------
// page-aware helpers

const pinnedItems = <T extends PlacedItem>(pages: readonly (readonly T[])[]): T[] =>
  (pages[0] ?? []).filter((item) => item.pinned);

/** Items that a given item must not overlap (excluding itself). */
export const obstaclesFor = <T extends PlacedItem>(
  pages: readonly (readonly T[])[],
  item: { i: string; pinned?: boolean },
  pageIndex: number,
): T[] => {
  const others = (list: readonly T[]) => list.filter((entry) => entry.i !== item.i);
  if (item.pinned) {
    // Pinned items are visible everywhere: avoid every page's own items and the other pinned items.
    const pageItems = pages.flatMap((page) => page.filter((entry) => !entry.pinned));
    return others([...pinnedItems(pages), ...pageItems]);
  }
  return others([...pinnedItems(pages), ...(pages[pageIndex] ?? []).filter((entry) => !entry.pinned)]);
};

const locate = <T extends PlacedItem>(pages: readonly (readonly T[])[], id: string) => {
  for (let pageIndex = 0; pageIndex < pages.length; pageIndex += 1) {
    const index = pages[pageIndex].findIndex((entry) => entry.i === id);
    if (index !== -1) return { pageIndex, index, item: pages[pageIndex][index] };
  }
  return null;
};

const replaceItem = <T extends PlacedItem>(pages: readonly (readonly T[])[], pageIndex: number, index: number, item: T) =>
  pages.map((page, p) => (p === pageIndex ? page.map((entry, i) => (i === index ? item : entry)) : [...page]));

export type PlacementResult<T> = { ok: true; pages: T[][]; moved: boolean } | { ok: false; pages: T[][] };

/**
 * Changes an item's size (style switch). Keeps it in place when possible (shifting left/up if it would
 * leave the grid), otherwise moves it to the nearest free spot; fails without changes when nothing fits.
 * `pageIndex` is the page the user is looking at (used for pinned items too).
 */
export const resizeItem = <T extends PlacedItem>(
  pages: readonly (readonly T[])[],
  id: string,
  w: number,
  h: number,
  pageIndex: number,
  options: GridOptions = {},
): PlacementResult<T> => {
  const copy = pages.map((page) => [...page]);
  const found = locate(pages, id);
  if (!found) return { ok: false, pages: copy };
  const cols = options.cols ?? GRID_COLS;
  const rows = options.rows ?? GRID_ROWS;
  const ownPage = found.item.pinned ? pageIndex : found.pageIndex;
  const obstacles = obstaclesFor(pages, found.item, ownPage);

  const inPlace = {
    x: Math.max(0, Math.min(found.item.x, cols - w)),
    y: Math.max(0, Math.min(found.item.y, rows - h)),
    w,
    h,
  };
  let target: { x: number; y: number } | null = null;
  if (fitsInGrid(inPlace, options) && isFree(inPlace, obstacles)) {
    target = { x: inPlace.x, y: inPlace.y };
  } else {
    target = findNearestFree(obstacles, w, h, { x: found.item.x, y: found.item.y }, options);
  }
  if (!target) return { ok: false, pages: copy };

  const updated = { ...found.item, ...target, w, h } as T;
  return {
    ok: true,
    pages: replaceItem(pages, found.pageIndex, found.index, updated),
    moved: target.x !== found.item.x || target.y !== found.item.y,
  };
};

/**
 * Finds a position for a new w×h item on `pageIndex`.
 * With `desired`: that spot if free, else the nearest free spot. Without: first free in reading order.
 */
export const placeNewItem = <T extends PlacedItem>(
  pages: readonly (readonly T[])[],
  pageIndex: number,
  w: number,
  h: number,
  desired?: { x: number; y: number },
  options: GridOptions = {},
): { x: number; y: number } | null => {
  const obstacles = obstaclesFor(pages, { i: '\u0000new', pinned: false }, pageIndex);
  if (desired) {
    const rect = { ...desired, w, h };
    if (fitsInGrid(rect, options) && isFree(rect, obstacles)) return { ...desired };
    return findNearestFree(obstacles, w, h, desired, options);
  }
  return findFirstFree(obstacles, w, h, options);
};

/**
 * Pins / unpins an item.
 * - Pin: moves the item into pages[0] with pinned=true; it must not overlap any page's items
 *   (stays in place if possible, else nearest free spot valid on all pages, else fails).
 * - Unpin: moves it to `pageIndex` as a normal item at the same position (always valid, because
 *   pinned items never overlap page items).
 */
export const togglePinned = <T extends PlacedItem>(
  pages: readonly (readonly T[])[],
  id: string,
  pageIndex: number,
  options: GridOptions = {},
): PlacementResult<T> => {
  const copy = pages.map((page) => [...page]);
  const found = locate(pages, id);
  if (!found) return { ok: false, pages: copy };

  if (found.item.pinned) {
    const unpinned = { ...found.item, pinned: false } as T;
    const without = copy.map((page) => page.filter((entry) => entry.i !== id));
    without[pageIndex] = [...(without[pageIndex] ?? []), unpinned];
    return { ok: true, pages: without, moved: false };
  }

  const asPinned = { ...found.item, pinned: true } as T;
  const obstacles = obstaclesFor(pages, asPinned, pageIndex);
  const target = isFree(found.item, obstacles)
    ? { x: found.item.x, y: found.item.y }
    : findNearestFree(obstacles, found.item.w, found.item.h, found.item, options);
  if (!target) return { ok: false, pages: copy };

  const without = copy.map((page) => page.filter((entry) => entry.i !== id));
  without[0] = [...(without[0] ?? []), { ...asPinned, ...target }];
  return { ok: true, pages: without, moved: target.x !== found.item.x || target.y !== found.item.y };
};

/**
 * Repairs persisted data: clamps items into the grid width and moves overlapping items to the
 * nearest free spot. Items are processed pinned-first, then page by page in stored order;
 * an earlier item keeps its spot. Items that fit nowhere within GRID_ROWS go below (up to 64 rows)
 * rather than being dropped. Returns the same array instance when nothing changed.
 */
export const repairPages = <T extends PlacedItem>(pages: T[][], options: GridOptions = {}): T[][] => {
  const cols = options.cols ?? GRID_COLS;
  const rows = options.rows ?? GRID_ROWS;
  let changed = false;

  const sanitize = (item: T): T => {
    const w = Math.min(Math.max(1, Math.round(item.w || 1)), cols);
    const h = Math.max(1, Math.round(item.h || 1));
    const x = Math.min(Math.max(0, Math.round(Number.isFinite(item.x) ? item.x : 0)), cols - w);
    const y = Math.max(0, Math.round(Number.isFinite(item.y) ? item.y : 0));
    if (w !== item.w || h !== item.h || x !== item.x || y !== item.y) {
      changed = true;
      return { ...item, x, y, w, h };
    }
    return item;
  };

  const settle = (item: T, obstacles: Rect[]): T => {
    if (isFree(item, obstacles)) return item;
    const spot =
      findNearestFree(obstacles, item.w, item.h, item, { cols, rows }) ??
      findNearestFree(obstacles, item.w, item.h, item, { cols, rows: REPAIR_ROWS });
    if (!spot) return item;
    changed = true;
    return { ...item, ...spot };
  };

  const result: T[][] = pages.map((page) => page.map(sanitize));

  // Pinned items first: they must be free of each other.
  const pinnedPlaced: T[] = [];
  result[0] = (result[0] ?? []).map((item) => {
    if (!item.pinned) return item;
    const placed = settle(item, pinnedPlaced);
    pinnedPlaced.push(placed);
    return placed;
  });

  // Page items: free of pinned items and earlier items of the same page.
  for (let p = 0; p < result.length; p += 1) {
    const placed: Rect[] = [...pinnedPlaced];
    result[p] = result[p].map((item) => {
      if (item.pinned) {
        if (p !== 0) {
          // pinned items only live on page 0; treat stray ones as normal items of this page
          changed = true;
          const normal = settle({ ...item, pinned: false }, placed);
          placed.push(normal);
          return normal;
        }
        return item;
      }
      const settled = settle(item, placed);
      placed.push(settled);
      return settled;
    });
  }

  return changed ? result : pages;
};
