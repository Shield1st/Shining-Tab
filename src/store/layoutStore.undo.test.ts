import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { useLayoutStore, type LayoutItem } from './layoutStore';
import { useToastStore } from './toastStore';

function clearToasts() {
  useToastStore.getState().toasts.forEach((item) => useToastStore.getState().remove(item.id));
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

beforeEach(() => {
  clearToasts();
  useLayoutStore.setState({ pages: [[]], currentPage: 0 });
});

afterEach(() => {
  clearToasts();
});

describe('layoutStore removeItem undo recovery', () => {
  it('restores a deleted unpinned widget to its original coordinates and page', () => {
    const widget: LayoutItem = {
      i: 'clock-1',
      x: 4,
      y: 3,
      w: 2,
      h: 2,
      type: 'clock',
      pinned: false,
      data: { variant: 'wide' },
    };
    useLayoutStore.setState({ pages: [[], [widget]], currentPage: 1 });

    useLayoutStore.getState().removeItem('clock-1');

    expect(useLayoutStore.getState().pages[1]).toEqual([]);
    const undoToast = useToastStore.getState().toasts.at(-1);
    expect(undoToast?.message).toBe('已删除「时钟」');
    expect(undoToast?.actionLabel).toBe('撤销');

    undoToast?.onAction?.();

    expect(useLayoutStore.getState().pages[1]).toEqual([widget]);
  });

  it('restores a deleted multi-shortcut folder with every nested shortcut verbatim', () => {
    const folder: LayoutItem = {
      i: 'folder-work',
      x: 6,
      y: 2,
      w: 1,
      h: 1,
      type: 'folder',
      pinned: false,
      data: {
        title: '工作常用',
        items: [
          {
            id: 'sc-github',
            title: 'GitHub',
            url: 'https://github.com',
            iconUrl: 'https://github.com/favicon.ico',
            iconMode: 'auto',
          },
          {
            id: 'sc-docs',
            title: 'Docs',
            url: 'https://docs.example.com',
            base64Icon: 'data:image/png;base64,AAA',
            iconMode: 'manual',
          },
        ],
      },
    };
    useLayoutStore.setState({ pages: [[folder]], currentPage: 0 });

    useLayoutStore.getState().removeItem('folder-work');

    expect(useLayoutStore.getState().pages[0]).toEqual([]);
    const undoToast = useToastStore.getState().toasts.at(-1);
    expect(undoToast?.message).toBe('已删除「工作常用」');

    undoToast?.onAction?.();

    expect(useLayoutStore.getState().pages[0]).toEqual([folder]);
    expect(useLayoutStore.getState().pages[0][0].data?.items).toEqual(folder.data?.items);
  });

  it('restores a deleted pinned item as pinned on pages[0]', () => {
    const pinnedClock: LayoutItem = {
      i: 'clock-pin',
      x: 2,
      y: 0,
      w: 2,
      h: 2,
      type: 'clock',
      pinned: true,
    };
    const page1Shortcut: LayoutItem = {
      i: 'sc-p1',
      x: 0,
      y: 0,
      w: 1,
      h: 1,
      type: 'shortcut',
      pinned: false,
    };
    useLayoutStore.setState({ pages: [[pinnedClock], [page1Shortcut]], currentPage: 1 });

    useLayoutStore.getState().removeItem('clock-pin');
    expect(useLayoutStore.getState().pages[0]).toEqual([]);

    useToastStore.getState().toasts.at(-1)?.onAction?.();

    expect(useLayoutStore.getState().pages[0]).toEqual([pinnedClock]);
    expect(useLayoutStore.getState().getVisibleLayout().map((item) => item.i)).toContain('clock-pin');
  });

  it('falls back to unpinned placement when another page blocks pinning on undo', () => {
    const pinnedShortcut: LayoutItem = {
      i: 'sc-pin',
      x: 3,
      y: 2,
      w: 1,
      h: 1,
      type: 'shortcut',
      pinned: true,
      data: { title: 'PinnedLink', url: 'https://pinned.test' },
    };
    useLayoutStore.setState({ pages: [[pinnedShortcut], []], currentPage: 0 });

    useLayoutStore.getState().removeItem('sc-pin');

    // Fill page 1 completely so no cell is free across all pages for pinning, while page 0 is empty.
    useLayoutStore.setState({ pages: [[], makeFullPage('p1')], currentPage: 0 });

    useToastStore.getState().toasts.at(-1)?.onAction?.();

    expect(useLayoutStore.getState().pages[0]).toHaveLength(1);
    expect(useLayoutStore.getState().pages[0][0]).toMatchObject({
      i: 'sc-pin',
      x: 3,
      y: 2,
      pinned: false,
      data: { title: 'PinnedLink', url: 'https://pinned.test' },
    });
  });

  it('ignores repeated undo clicks if the item already exists', () => {
    const shortcut: LayoutItem = {
      i: 'sc-dup',
      x: 1,
      y: 1,
      w: 1,
      h: 1,
      type: 'shortcut',
      pinned: false,
      data: { title: 'Example', url: 'https://example.com' },
    };
    useLayoutStore.setState({ pages: [[shortcut]], currentPage: 0 });

    useLayoutStore.getState().removeItem('sc-dup');
    const undoAction = useToastStore.getState().toasts.at(-1)?.onAction;

    undoAction?.();
    undoAction?.();

    expect(useLayoutStore.getState().pages[0]).toHaveLength(1);
    expect(useLayoutStore.getState().pages[0][0].i).toBe('sc-dup');
  });

  it('clamps the restore pageIndex when the original page was deleted before undo', () => {
    const page1Shortcut: LayoutItem = {
      i: 'sc-p2',
      x: 5,
      y: 4,
      w: 1,
      h: 1,
      type: 'shortcut',
      pinned: false,
      data: { title: 'Page2Item', url: 'https://p2.test' },
    };
    useLayoutStore.setState({ pages: [[], [page1Shortcut]], currentPage: 1 });

    useLayoutStore.getState().removeItem('sc-p2');
    const undoAction = useToastStore.getState().toasts.at(-1)?.onAction;

    // Delete page 1 before clicking undo.
    useLayoutStore.getState().removePage(1);
    expect(useLayoutStore.getState().pages).toHaveLength(1);

    undoAction?.();

    expect(useLayoutStore.getState().pages[0]).toEqual([page1Shortcut]);
  });

  it('shows an error toast and keeps pages unchanged when the target page is full on undo', () => {
    const shortcut: LayoutItem = {
      i: 'sc-full',
      x: 0,
      y: 0,
      w: 1,
      h: 1,
      type: 'shortcut',
      pinned: false,
      data: { title: 'FullTest', url: 'https://full.test' },
    };
    useLayoutStore.setState({ pages: [[shortcut]], currentPage: 0 });

    useLayoutStore.getState().removeItem('sc-full');
    const undoToast = useToastStore.getState().toasts.at(-1);
    useToastStore.getState().remove(undoToast!.id);

    const fullPage = makeFullPage('block');
    useLayoutStore.setState({ pages: [fullPage], currentPage: 0 });

    undoToast?.onAction?.();

    expect(useLayoutStore.getState().pages[0]).toHaveLength(128);
    expect(useLayoutStore.getState().pages[0].some((item) => item.i === 'sc-full')).toBe(false);
    expect(useToastStore.getState().toasts.at(-1)).toMatchObject({
      message: '当前页已满，无法撤销删除',
      tone: 'error',
    });
  });

  it('is a no-op and emits no toast when removing a missing item id', () => {
    useLayoutStore.setState({ pages: [[]], currentPage: 0 });

    useLayoutStore.getState().removeItem('does-not-exist');

    expect(useToastStore.getState().toasts).toEqual([]);
  });
});
