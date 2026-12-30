// @vitest-environment jsdom
import { Profiler } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useLayoutStore } from '../store/layoutStore';
import { useWallpaperRuntime } from '../wallpaper/runtime';
import { resetOverlayStackForTests } from '../utils/overlayGuard';
import { ShortcutWidget } from '../widgets/ShortcutWidget';
import { FolderWidget } from '../widgets/FolderWidget';
import { WidgetContainer } from './WidgetContainer';
import { ShortcutFolderPanel } from './ShortcutFolderPanel';
import { AddShortcutModal } from './AddShortcutModal';
import { DeletePageDialog } from './DeletePageDialog';

let gridWrapperRenderCount = 0;

vi.mock('../layout/GridWrapper', () => ({
  GridWrapper: function MockGridWrapper() {
    gridWrapperRenderCount += 1;
    return <div data-testid="mock-grid-wrapper" />;
  },
}));

vi.mock('./wallpaper/WallpaperLayer', () => ({
  WallpaperLayer: () => <div data-testid="mock-wallpaper-layer" />,
}));

vi.mock('./wallpaper/WallpaperControls', () => ({
  WallpaperControls: () => null,
}));

vi.mock('./ContextMenuHost', () => ({
  ContextMenuHost: () => null,
}));

import App from '../App';

const initialLayoutState = useLayoutStore.getState();
const initialRuntimeState = useWallpaperRuntime.getState();

function ensureBrowserShims() {
  if (typeof globalThis.ResizeObserver === 'undefined') {
    globalThis.ResizeObserver = class ResizeObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  }
}

function resetStores() {
  useLayoutStore.setState(
    {
      ...initialLayoutState,
      hasHydrated: true,
      isEditMode: false,
      isZenMode: false,
      isSettingsOpen: false,
      isProductivityOpen: false,
      isAddShortcutOpen: false,
      isDeletePageDialogOpen: false,
      isCommandPaletteOpen: false,
      isShortcutHelpOpen: false,
      openFolderId: null,
      contextMenuTarget: null,
      editingWidgetId: null,
      editingFolderShortcut: null,
      draggingFolderShortcut: null,
      currentPage: 0,
      pages: [
        [
          {
            i: 'shortcut-1',
            x: 0,
            y: 0,
            w: 1,
            h: 1,
            type: 'shortcut',
            data: { title: 'Example', url: 'https://example.com' },
          },
          {
            i: 'folder-1',
            x: 1,
            y: 0,
            w: 1,
            h: 1,
            type: 'folder',
            data: {
              title: '工作',
              items: [{ id: 's-1', title: 'GitHub', url: 'https://github.com' }],
            },
          },
          {
            i: 'folder-2',
            x: 2,
            y: 0,
            w: 1,
            h: 1,
            type: 'folder',
            data: {
              title: '娱乐',
              items: [{ id: 's-2', title: 'Bilibili', url: 'https://bilibili.com' }],
            },
          },
          {
            i: 'clock-1',
            x: 3,
            y: 0,
            w: 2,
            h: 2,
            type: 'clock',
            data: { variant: 'wide' },
          },
        ],
      ],
    },
    true,
  );
  useWallpaperRuntime.setState(
    {
      ...initialRuntimeState,
      init: vi.fn(async () => {}),
      onSettingsChanged: vi.fn(async () => {}),
    },
    true,
  );
  gridWrapperRenderCount = 0;
  localStorage.clear();
}

describe('Render isolation and narrow store subscriptions', () => {
  beforeEach(() => {
    ensureBrowserShims();
    resetOverlayStackForTests();
    resetStores();
  });

  afterEach(() => {
    cleanup();
    resetOverlayStackForTests();
    resetStores();
    vi.restoreAllMocks();
  });

  it('does not re-render App when wallpaper.blur or wallpaper.dim changes', () => {
    render(<App />);
    const initialRenders = gridWrapperRenderCount;
    expect(initialRenders).toBeGreaterThan(0);

    act(() => {
      useLayoutStore.getState().setWallpaperSettings({ blur: 10 });
    });
    act(() => {
      useLayoutStore.getState().setWallpaperSettings({ blur: 20, dim: 45 });
    });

    expect(gridWrapperRenderCount).toBe(initialRenders);
  });

  it('does not re-render grid items or closed overlays when wallpaper.blur changes', () => {
    const counts = {
      shortcut: 0,
      folder: 0,
      container: 0,
      folderPanel: 0,
      addShortcutModal: 0,
      deletePageDialog: 0,
    };

    const shortcutData = { title: 'Example', url: 'https://example.com' };
    const folderData = {
      title: '工作',
      items: [{ id: 's-1', title: 'GitHub', url: 'https://github.com' }],
    };

    render(
      <>
        <Profiler
          id="shortcut"
          onRender={() => {
            counts.shortcut += 1;
          }}
        >
          <ShortcutWidget data={shortcutData} />
        </Profiler>
        <Profiler
          id="folder"
          onRender={() => {
            counts.folder += 1;
          }}
        >
          <FolderWidget id="folder-1" data={folderData} />
        </Profiler>
        <Profiler
          id="container"
          onRender={() => {
            counts.container += 1;
          }}
        >
          <WidgetContainer id="clock-1" type="clock" currentVariant="wide">
            <div>Clock</div>
          </WidgetContainer>
        </Profiler>
        <Profiler
          id="folderPanel"
          onRender={() => {
            counts.folderPanel += 1;
          }}
        >
          <ShortcutFolderPanel />
        </Profiler>
        <Profiler
          id="addShortcutModal"
          onRender={() => {
            counts.addShortcutModal += 1;
          }}
        >
          <AddShortcutModal />
        </Profiler>
        <Profiler
          id="deletePageDialog"
          onRender={() => {
            counts.deletePageDialog += 1;
          }}
        >
          <DeletePageDialog />
        </Profiler>
      </>,
    );

    const before = { ...counts };

    act(() => {
      useLayoutStore.getState().setWallpaperSettings({ blur: 8 });
    });
    act(() => {
      useLayoutStore.getState().setWallpaperSettings({ blur: 18 });
    });

    expect(counts).toEqual(before);
  });

  it('re-renders only the opened FolderWidget and ShortcutFolderPanel, not sibling folders or shortcuts', () => {
    const counts = {
      folder1: 0,
      folder2: 0,
      shortcut: 0,
      folderPanel: 0,
    };

    const shortcutData = { title: 'Example', url: 'https://example.com' };
    const folder1Data = {
      title: '工作',
      items: [{ id: 's-1', title: 'GitHub', url: 'https://github.com' }],
    };
    const folder2Data = {
      title: '娱乐',
      items: [{ id: 's-2', title: 'Bilibili', url: 'https://bilibili.com' }],
    };

    render(
      <>
        <Profiler
          id="folder-1"
          onRender={() => {
            counts.folder1 += 1;
          }}
        >
          <FolderWidget id="folder-1" data={folder1Data} />
        </Profiler>
        <Profiler
          id="folder-2"
          onRender={() => {
            counts.folder2 += 1;
          }}
        >
          <FolderWidget id="folder-2" data={folder2Data} />
        </Profiler>
        <Profiler
          id="shortcut-1"
          onRender={() => {
            counts.shortcut += 1;
          }}
        >
          <ShortcutWidget data={shortcutData} />
        </Profiler>
        <Profiler
          id="folder-panel"
          onRender={() => {
            counts.folderPanel += 1;
          }}
        >
          <ShortcutFolderPanel />
        </Profiler>
      </>,
    );

    const before = { ...counts };

    act(() => {
      useLayoutStore.getState().setOpenFolderId('folder-1');
    });

    expect(counts.folder1).toBeGreaterThan(before.folder1);
    expect(counts.folderPanel).toBeGreaterThan(before.folderPanel);
    expect(counts.folder2).toBe(before.folder2);
    expect(counts.shortcut).toBe(before.shortcut);
  });

  it('does not scan state.pages via flat() in WidgetContainer and renders currentVariant prop', () => {
    useLayoutStore.setState({ isEditMode: true });
    const flatSpy = vi.spyOn(Array.prototype, 'flat');

    render(
      <WidgetContainer id="clock-1" type="clock" currentVariant="wide">
        <div>Clock</div>
      </WidgetContainer>,
    );

    flatSpy.mockClear();

    act(() => {
      useLayoutStore.getState().setWallpaperSettings({ blur: 15 });
    });

    expect(flatSpy).not.toHaveBeenCalled();

    fireEvent.click(screen.getByTestId('widget-appearance'));
    const wideButton = screen.getByText('大字横幅 (4×2)').closest('button');
    const indicator = wideButton?.querySelector('span');
    expect(indicator?.className).toContain('opacity-100');

    flatSpy.mockRestore();
  });
});
