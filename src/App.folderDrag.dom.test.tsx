// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { useLayoutStore } from './store/layoutStore';
import { computeGridMetrics } from './layout/gridMetrics';

let gridRenderCount = 0;

vi.mock('./layout/GridWrapper', () => ({
  GridWrapper: () => {
    gridRenderCount += 1;
    return (
      <div className="layout">
        <div className="react-grid-item" data-testid="existing-widget" />
      </div>
    );
  },
}));

vi.mock('./components/wallpaper/WallpaperLayer', () => ({
  WallpaperLayer: () => null,
}));
vi.mock('./components/wallpaper/WallpaperControls', () => ({
  WallpaperControls: () => null,
}));
vi.mock('./components/ContextMenuHost', () => ({
  ContextMenuHost: () => null,
}));
vi.mock('./components/CommandPalette', () => ({
  CommandPalette: () => null,
}));
vi.mock('./components/PageIndicator', () => ({
  PageIndicator: () => null,
}));
vi.mock('./components/FocusGlanceBar', () => ({
  FocusGlanceBar: () => null,
}));
vi.mock('./components/ZenHeroClock', () => ({
  ZenHeroClock: () => null,
}));
vi.mock('./components/Toaster', () => ({
  Toaster: () => null,
}));

import App from './App';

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

describe('App folder shortcut drag caching and preview guard', () => {
  const originalInnerWidth = window.innerWidth;
  const originalInnerHeight = window.innerHeight;

  beforeEach(() => {
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1920 });
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 1080 });
    useLayoutStore.setState(
      {
        ...initialLayoutState,
        hasHydrated: true,
        isEditMode: true,
        isZenMode: false,
        openFolderId: null,
        draggingFolderShortcut: null,
        currentPage: 0,
        pages: [
          [
            {
              i: 'folder-1',
              x: 0,
              y: 0,
              w: 1,
              h: 1,
              type: 'folder',
              data: {
                title: 'Apps',
                items: [{ id: 'sc-in-folder', title: 'Docs', url: 'https://docs.example' }],
              },
            },
          ],
        ],
      },
      true,
    );
  });

  afterEach(() => {
    cleanup();
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: originalInnerWidth });
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: originalInnerHeight });
    vi.restoreAllMocks();
  });

  it('captures .layout and widget rects once at drag start, reuses them across dragover/drop, and invalidates on resize', () => {
    const extractSpy = vi.fn();
    useLayoutStore.setState({ extractShortcutFromFolder: extractSpy });

    const { container } = render(<App />);
    const layoutEl = container.querySelector<HTMLElement>('.layout')!;
    const widgetEl = container.querySelector<HTMLElement>('.react-grid-item')!;
    const dropHost = layoutEl.parentElement!;

    const layoutRectSpy = vi
      .spyOn(layoutEl, 'getBoundingClientRect')
      .mockReturnValue(makeDomRect(52, 88, 1816, 896));
    const widgetRectSpy = vi
      .spyOn(widgetEl, 'getBoundingClientRect')
      .mockReturnValue(makeDomRect(52, 88, 91, 91));
    const queryAllSpy = vi.spyOn(document, 'querySelectorAll');

    // Start folder shortcut drag -> captures once
    act(() => {
      useLayoutStore.setState({
        draggingFolderShortcut: { folderId: 'folder-1', shortcutId: 'sc-in-folder' },
      });
    });

    expect(layoutRectSpy).toHaveBeenCalledTimes(1);
    expect(widgetRectSpy).toHaveBeenCalledTimes(1);
    expect(queryAllSpy).toHaveBeenCalledTimes(1);

    const metrics = computeGridMetrics(1920, 1080, 'md');
    const stride = metrics.S + metrics.gap;
    const cell2X = 52 + stride * 2;
    const cell1Y = 88 + stride * 1;

    const dataTransfer = { dropEffect: 'none' };
    const dispatchDragEvent = (type: 'dragover' | 'drop', clientX: number, clientY: number) => {
      const event = new MouseEvent(type, {
        bubbles: true,
        cancelable: true,
        clientX,
        clientY,
      });
      Object.defineProperty(event, 'dataTransfer', { value: dataTransfer });
      fireEvent(dropHost, event);
    };

    gridRenderCount = 0;

    // First dragover enters valid cell (2, 1) -> updates preview state once
    dispatchDragEvent('dragover', cell2X + 10, cell1Y + 10);
    const rendersAfterFirstCell = gridRenderCount;
    expect(rendersAfterFirstCell).toBe(1);

    // Subsequent dragover events inside the same valid cell (2, 1): ZERO additional renders & DOM queries
    dispatchDragEvent('dragover', cell2X + 20, cell1Y + 25);
    dispatchDragEvent('dragover', cell2X + 35, cell1Y + 40);

    expect(gridRenderCount).toBe(rendersAfterFirstCell);
    expect(layoutRectSpy).toHaveBeenCalledTimes(1);
    expect(widgetRectSpy).toHaveBeenCalledTimes(1);
    expect(queryAllSpy).toHaveBeenCalledTimes(1);
    expect(dataTransfer.dropEffect).toBe('move');

    // Resize invalidates cache; next dragover re-captures once
    act(() => {
      window.dispatchEvent(new Event('resize'));
    });
    dispatchDragEvent('dragover', cell2X + 15, cell1Y + 15);
    expect(layoutRectSpy).toHaveBeenCalledTimes(2);
    expect(widgetRectSpy).toHaveBeenCalledTimes(2);
    expect(queryAllSpy).toHaveBeenCalledTimes(2);

    // Drop reuses cached rects without another DOM read
    dispatchDragEvent('drop', cell2X + 15, cell1Y + 15);
    expect(layoutRectSpy).toHaveBeenCalledTimes(2);
    expect(widgetRectSpy).toHaveBeenCalledTimes(2);
    expect(queryAllSpy).toHaveBeenCalledTimes(2);
    expect(extractSpy).toHaveBeenCalledWith('folder-1', 'sc-in-folder', { x: 2, y: 1 });
  });
});
