// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render } from '@testing-library/react';
import type { ReactNode } from 'react';
import type { Layout } from 'react-grid-layout';
import { useLayoutStore } from '../store/layoutStore';

interface CapturedGridLayoutProps {
  margin?: [number, number];
  containerPadding?: [number, number];
  onLayoutChange?: (layout: Layout[]) => void;
  onDragStart?: (
    layout: Layout[],
    oldItem: Layout,
    newItem: Layout,
    placeholder: Layout,
    event: MouseEvent,
  ) => void;
  onDrag?: (
    layout: Layout[],
    oldItem: Layout,
    newItem: Layout,
    placeholder: Layout,
    event: MouseEvent,
  ) => void;
  onDragStop?: (
    layout: Layout[],
    oldItem: Layout,
    newItem: Layout,
    placeholder: Layout,
    event: MouseEvent,
  ) => void;
  children?: ReactNode;
}

const capturedPropsHistory: CapturedGridLayoutProps[] = [];

vi.mock('react-grid-layout', () => ({
  default: (props: CapturedGridLayoutProps) => {
    capturedPropsHistory.push(props);
    return <div className="layout">{props.children}</div>;
  },
}));

import { GridWrapper } from './GridWrapper';

const initialLayoutState = useLayoutStore.getState();

function makeDomRect(left: number, top: number, width: number, height: number): DOMRect {
  return {
    left,
    top,
    right: left + width,
    bottom: top + height,
    width,
    height,
    x: left,
    y: top,
    toJSON: () => ({}),
  };
}

function resetStore(overrides: Partial<ReturnType<typeof useLayoutStore.getState>> = {}) {
  useLayoutStore.setState(
    {
      ...initialLayoutState,
      hasHydrated: true,
      isEditMode: true,
      isSettingsOpen: false,
      isProductivityOpen: false,
      isAddShortcutOpen: false,
      isDeletePageDialogOpen: false,
      isCommandPaletteOpen: false,
      openFolderId: null,
      contextMenuTarget: null,
      draggingFolderShortcut: null,
      currentPage: 0,
      pages: [
        [
          {
            i: 'sc-1',
            x: 0,
            y: 0,
            w: 1,
            h: 1,
            type: 'shortcut',
            pinned: false,
            data: { title: 'One', url: 'https://one.example' },
          },
          {
            i: 'sc-2',
            x: 2,
            y: 0,
            w: 1,
            h: 1,
            type: 'shortcut',
            pinned: false,
            data: { title: 'Two', url: 'https://two.example' },
          },
        ],
      ],
      ...overrides,
    },
    true,
  );
}

describe('GridWrapper drag rect caching and prop stability', () => {
  beforeEach(() => {
    capturedPropsHistory.length = 0;
    resetStore();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('renders no inline style tags and keeps GridLayout props referentially stable across unrelated re-renders', () => {
    const { container } = render(<GridWrapper />);

    expect(container.querySelectorAll('style')).toHaveLength(0);
    expect(capturedPropsHistory.length).toBeGreaterThanOrEqual(1);
    const firstProps = capturedPropsHistory[capturedPropsHistory.length - 1];

    // Trigger an unrelated state update inside GridWrapper (visibility / animationsEnabled timers)
    vi.useFakeTimers();
    try {
      const { rerender } = render(<GridWrapper />);
      const beforeTimer = capturedPropsHistory[capturedPropsHistory.length - 1];
      act(() => {
        vi.advanceTimersByTime(400);
      });
      rerender(<GridWrapper />);
      const afterTimer = capturedPropsHistory[capturedPropsHistory.length - 1];

      expect(afterTimer.margin).toBe(beforeTimer.margin);
      expect(afterTimer.containerPadding).toBe(beforeTimer.containerPadding);
      expect(afterTimer.onLayoutChange).toBe(beforeTimer.onLayoutChange);
      expect(afterTimer.onDragStart).toBe(beforeTimer.onDragStart);
      expect(afterTimer.onDrag).toBe(beforeTimer.onDrag);
      expect(afterTimer.onDragStop).toBe(beforeTimer.onDragStop);
      expect(firstProps.containerPadding).toBe(afterTimer.containerPadding);
    } finally {
      vi.useRealTimers();
    }
  });

  it('caches drop-target and merge-anchor rects on dragStart and avoids DOM reads during drag frames', () => {
    const mergeSpy = vi.fn();
    resetStore({ mergeItemsIntoFolder: mergeSpy });

    const { container } = render(<GridWrapper />);
    const sc1El = container.querySelector<HTMLElement>('[data-shortcut-drop-target="sc-1"]')!;
    const sc2El = container.querySelector<HTMLElement>('[data-shortcut-drop-target="sc-2"]')!;
    expect(sc1El).toBeTruthy();
    expect(sc2El).toBeTruthy();

    const sc1RectSpy = vi
      .spyOn(sc1El, 'getBoundingClientRect')
      .mockReturnValue(makeDomRect(100, 100, 80, 80));
    const sc2RectSpy = vi
      .spyOn(sc2El, 'getBoundingClientRect')
      .mockReturnValue(makeDomRect(260, 100, 80, 80));

    const queryAllSpy = vi.spyOn(document, 'querySelectorAll');
    const latestProps = capturedPropsHistory[capturedPropsHistory.length - 1];
    const draggedLayoutItem: Layout = { i: 'sc-1', x: 0, y: 0, w: 1, h: 1 };

    act(() => {
      latestProps.onDragStart?.([], draggedLayoutItem, draggedLayoutItem, draggedLayoutItem, new MouseEvent('mousedown'));
    });

    const queryCallsAfterStart = queryAllSpy.mock.calls.length;
    const sc1RectCallsAfterStart = sc1RectSpy.mock.calls.length;
    const sc2RectCallsAfterStart = sc2RectSpy.mock.calls.length;

    expect(queryCallsAfterStart).toBe(1);
    expect(sc1RectCallsAfterStart).toBeGreaterThanOrEqual(1);
    expect(sc2RectCallsAfterStart).toBeGreaterThanOrEqual(1);

    // Move across multiple frames into sc-2 merge zone: ZERO additional DOM queries or rect reads
    act(() => {
      latestProps.onDrag?.([], draggedLayoutItem, draggedLayoutItem, draggedLayoutItem, new MouseEvent('mousemove', { clientX: 295, clientY: 138 }));
      latestProps.onDrag?.([], draggedLayoutItem, draggedLayoutItem, draggedLayoutItem, new MouseEvent('mousemove', { clientX: 300, clientY: 140 }));
      latestProps.onDrag?.([], draggedLayoutItem, draggedLayoutItem, draggedLayoutItem, new MouseEvent('mousemove', { clientX: 302, clientY: 142 }));
    });

    expect(queryAllSpy.mock.calls.length).toBe(queryCallsAfterStart);
    expect(sc1RectSpy.mock.calls.length).toBe(sc1RectCallsAfterStart);
    expect(sc2RectSpy.mock.calls.length).toBe(sc2RectCallsAfterStart);

    // Callback references stay stable even after mergePreview updated during drag
    const propsDuringDrag = capturedPropsHistory[capturedPropsHistory.length - 1];
    expect(propsDuringDrag.onDrag).toBe(latestProps.onDrag);
    expect(propsDuringDrag.onDragStop).toBe(latestProps.onDragStop);

    // Resize mid-drag invalidates cache so next drag frame re-measures once
    act(() => {
      window.dispatchEvent(new Event('resize'));
    });
    act(() => {
      propsDuringDrag.onDrag?.([], draggedLayoutItem, draggedLayoutItem, draggedLayoutItem, new MouseEvent('mousemove', { clientX: 300, clientY: 140 }));
    });
    expect(queryAllSpy.mock.calls.length).toBe(queryCallsAfterStart + 1);

    // Dropping merges sc-1 into sc-2 and clears the cache
    act(() => {
      propsDuringDrag.onDragStop?.([], draggedLayoutItem, draggedLayoutItem, draggedLayoutItem, new MouseEvent('mouseup', { clientX: 300, clientY: 140 }));
    });
    expect(mergeSpy).toHaveBeenCalledWith('sc-1', 'sc-2');
  });

  it('strips react-grid-layout internal fields when persisting layout changes', () => {
    render(<GridWrapper />);
    const latestProps = capturedPropsHistory[capturedPropsHistory.length - 1];

    act(() => {
      latestProps.onLayoutChange?.([
        {
          i: 'sc-1',
          x: 1,
          y: 2,
          w: 1,
          h: 1,
          moved: false,
          static: false,
          isResizable: false,
        },
        {
          i: 'sc-2',
          x: 3,
          y: 0,
          w: 1,
          h: 1,
          moved: false,
          static: false,
          isResizable: false,
        },
      ]);
    });

    const saved = useLayoutStore.getState().pages[0];
    expect(saved).toEqual([
      {
        i: 'sc-1',
        x: 1,
        y: 2,
        w: 1,
        h: 1,
        type: 'shortcut',
        pinned: false,
        data: { title: 'One', url: 'https://one.example' },
      },
      {
        i: 'sc-2',
        x: 3,
        y: 0,
        w: 1,
        h: 1,
        type: 'shortcut',
        pinned: false,
        data: { title: 'Two', url: 'https://two.example' },
      },
    ]);
    for (const item of saved) {
      expect(item).not.toHaveProperty('moved');
      expect(item).not.toHaveProperty('static');
      expect(item).not.toHaveProperty('isResizable');
    }
  });

  it('renders FolderPreviewGrid via portal during merge hover and clears it on drop', () => {
    const mergeSpy = vi.fn();
    resetStore({ mergeItemsIntoFolder: mergeSpy });

    const { container } = render(<GridWrapper />);
    const sc1El = container.querySelector<HTMLElement>('[data-shortcut-drop-target="sc-1"]')!;
    const sc2El = container.querySelector<HTMLElement>('[data-shortcut-drop-target="sc-2"]')!;
    vi.spyOn(sc1El, 'getBoundingClientRect').mockReturnValue(makeDomRect(100, 100, 80, 80));
    vi.spyOn(sc2El, 'getBoundingClientRect').mockReturnValue(makeDomRect(260, 100, 80, 80));

    const latestProps = capturedPropsHistory[capturedPropsHistory.length - 1];
    const draggedLayoutItem: Layout = { i: 'sc-1', x: 0, y: 0, w: 1, h: 1 };

    act(() => {
      latestProps.onDragStart?.([], draggedLayoutItem, draggedLayoutItem, draggedLayoutItem, new MouseEvent('mousedown'));
    });

    // No portal overlay before hovering over a valid target
    expect(document.body.querySelector('.z-\\[120\\]')).toBeNull();

    act(() => {
      latestProps.onDrag?.([], draggedLayoutItem, draggedLayoutItem, draggedLayoutItem, new MouseEvent('mousemove', { clientX: 300, clientY: 140 }));
    });

    // Portal overlay mounts directly in document.body with FolderPreviewGrid and count badge "2"
    const portalOverlay = document.body.querySelector<HTMLElement>('.z-\\[120\\]');
    expect(portalOverlay).not.toBeNull();
    expect(portalOverlay?.textContent).toContain('2');

    act(() => {
      const propsDuringDrag = capturedPropsHistory[capturedPropsHistory.length - 1];
      propsDuringDrag.onDragStop?.([], draggedLayoutItem, draggedLayoutItem, draggedLayoutItem, new MouseEvent('mouseup', { clientX: 300, clientY: 140 }));
    });

    expect(mergeSpy).toHaveBeenCalledWith('sc-1', 'sc-2');
    expect(document.body.querySelector('.z-\\[120\\]')).toBeNull();
  });

  it('skips the immediate post-merge handleLayoutChange via skipNextLayoutChangeRef and resumes after tick', () => {
    vi.useFakeTimers();
    try {
      const mergeSpy = vi.fn();
      const updateLayoutSpy = vi.fn();
      resetStore({
        mergeItemsIntoFolder: mergeSpy,
        updateLayout: updateLayoutSpy,
      });

      const { container } = render(<GridWrapper />);
      const sc1El = container.querySelector<HTMLElement>('[data-shortcut-drop-target="sc-1"]')!;
      const sc2El = container.querySelector<HTMLElement>('[data-shortcut-drop-target="sc-2"]')!;
      vi.spyOn(sc1El, 'getBoundingClientRect').mockReturnValue(makeDomRect(100, 100, 80, 80));
      vi.spyOn(sc2El, 'getBoundingClientRect').mockReturnValue(makeDomRect(260, 100, 80, 80));

      const draggedLayoutItem: Layout = { i: 'sc-1', x: 0, y: 0, w: 1, h: 1 };
      const latestProps = capturedPropsHistory[capturedPropsHistory.length - 1];

      act(() => {
        latestProps.onDragStart?.([], draggedLayoutItem, draggedLayoutItem, draggedLayoutItem, new MouseEvent('mousedown'));
        latestProps.onDrag?.([], draggedLayoutItem, draggedLayoutItem, draggedLayoutItem, new MouseEvent('mousemove', { clientX: 300, clientY: 140 }));
        latestProps.onDragStop?.([], draggedLayoutItem, draggedLayoutItem, draggedLayoutItem, new MouseEvent('mouseup', { clientX: 300, clientY: 140 }));
      });

      expect(mergeSpy).toHaveBeenCalledWith('sc-1', 'sc-2');

      // Immediate post-merge onLayoutChange must be skipped
      const propsAfterStop = capturedPropsHistory[capturedPropsHistory.length - 1];
      act(() => {
        propsAfterStop.onLayoutChange?.([
          { i: 'sc-1', x: 2, y: 0, w: 1, h: 1 },
          { i: 'sc-2', x: 2, y: 0, w: 1, h: 1 },
        ]);
      });
      expect(updateLayoutSpy).not.toHaveBeenCalled();

      // Next layout change (and after timer flush) commits normally
      act(() => {
        vi.runAllTimers();
      });
      act(() => {
        propsAfterStop.onLayoutChange?.([
          { i: 'sc-1', x: 1, y: 1, w: 1, h: 1 },
          { i: 'sc-2', x: 3, y: 0, w: 1, h: 1 },
        ]);
      });
      expect(updateLayoutSpy).toHaveBeenCalledTimes(1);
      expect(updateLayoutSpy).toHaveBeenCalledWith([
        {
          i: 'sc-1',
          x: 1,
          y: 1,
          w: 1,
          h: 1,
          type: 'shortcut',
          pinned: false,
          data: { title: 'One', url: 'https://one.example' },
        },
        {
          i: 'sc-2',
          x: 3,
          y: 0,
          w: 1,
          h: 1,
          type: 'shortcut',
          pinned: false,
          data: { title: 'Two', url: 'https://two.example' },
        },
      ]);
    } finally {
      vi.useRealTimers();
    }
  });

  it('ignores onLayoutChange when isEditMode is false', () => {
    const updateLayoutSpy = vi.fn();
    resetStore({ isEditMode: false, updateLayout: updateLayoutSpy });

    render(<GridWrapper />);
    const latestProps = capturedPropsHistory[capturedPropsHistory.length - 1];

    act(() => {
      latestProps.onLayoutChange?.([{ i: 'sc-1', x: 4, y: 4, w: 1, h: 1 }]);
    });

    expect(updateLayoutSpy).not.toHaveBeenCalled();
  });
});
