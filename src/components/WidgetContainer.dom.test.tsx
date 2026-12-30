// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useLayoutStore } from '../store/layoutStore';
import { resetOverlayStackForTests } from '../utils/overlayGuard';
import { WidgetContainer } from './WidgetContainer';

const initialLayoutState = useLayoutStore.getState();

function ensureBrowserShims() {
  if (typeof globalThis.ResizeObserver === 'undefined') {
    globalThis.ResizeObserver = class ResizeObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  }
}

function resetStore(overrides: Partial<ReturnType<typeof useLayoutStore.getState>> = {}) {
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
      openFolderId: null,
      contextMenuTarget: null,
      editingWidgetId: null,
      editingFolderShortcut: null,
      draggingFolderShortcut: null,
      currentPage: 0,
      pages: [
        [
          {
            i: 'clock-1',
            x: 0,
            y: 0,
            w: 2,
            h: 2,
            type: 'clock',
            pinned: false,
            data: { variant: 'default' },
          },
        ],
        [],
      ],
      ...overrides,
    },
    true,
  );
}

describe('WidgetContainer', () => {
  beforeEach(() => {
    ensureBrowserShims();
    resetOverlayStackForTests();
    resetStore();
  });

  afterEach(() => {
    vi.useRealTimers();
    cleanup();
    resetOverlayStackForTests();
    resetStore();
    vi.restoreAllMocks();
  });

  it('activates edit mode after an 800ms long-press via mouseDown or touchStart', () => {
    vi.useFakeTimers();

    const { container } = render(
      <WidgetContainer id="clock-1" type="clock">
        <div>Clock</div>
      </WidgetContainer>,
    );
    const root = container.firstElementChild as HTMLElement;

    // Mouse long-press
    fireEvent.mouseDown(root);
    act(() => {
      vi.advanceTimersByTime(799);
    });
    expect(useLayoutStore.getState().isEditMode).toBe(false);

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(useLayoutStore.getState().isEditMode).toBe(true);

    // Reset and test touchStart long-press
    act(() => {
      useLayoutStore.getState().setEditMode(false);
    });
    expect(useLayoutStore.getState().isEditMode).toBe(false);

    fireEvent.touchStart(root);
    act(() => {
      vi.advanceTimersByTime(800);
    });
    expect(useLayoutStore.getState().isEditMode).toBe(true);
  });

  it.each([
    { start: 'mouseDown', cancel: 'mouseUp' },
    { start: 'mouseDown', cancel: 'mouseLeave' },
    { start: 'touchStart', cancel: 'touchEnd' },
    { start: 'touchStart', cancel: 'touchCancel' },
  ] as const)(
    'cancels the 800ms long-press timer when $cancel fires before 800ms',
    ({ start, cancel }) => {
      vi.useFakeTimers();

      const { container } = render(
        <WidgetContainer id="clock-1" type="clock">
          <div>Clock</div>
        </WidgetContainer>,
      );
      const root = container.firstElementChild as HTMLElement;

      fireEvent[start](root);
      act(() => {
        vi.advanceTimersByTime(400);
      });
      fireEvent[cancel](root);

      act(() => {
        vi.advanceTimersByTime(1000);
      });
      expect(useLayoutStore.getState().isEditMode).toBe(false);
    },
  );

  it('updates contextMenuTarget when contextmenu event fires', () => {
    const { container } = render(
      <WidgetContainer id="clock-1" type="clock">
        <div>Clock</div>
      </WidgetContainer>,
    );
    const root = container.firstElementChild as HTMLElement;

    fireEvent.contextMenu(root);
    expect(useLayoutStore.getState().contextMenuTarget).toEqual({
      type: 'layout-item',
      itemId: 'clock-1',
    });
  });

  it('toggles pinned state via the edit-mode pin button', () => {
    const togglePinnedSpy = vi.fn(initialLayoutState.togglePinned);
    resetStore({ isEditMode: true, togglePinned: togglePinnedSpy });

    const { rerender } = render(
      <WidgetContainer id="clock-1" type="clock" pinned={false}>
        <div>Clock</div>
      </WidgetContainer>,
    );

    const pinButton = screen.getByTitle('固定到所有页面');
    fireEvent.click(pinButton);

    expect(togglePinnedSpy).toHaveBeenCalledWith('clock-1');
    expect(useLayoutStore.getState().pages[0].find((item) => item.i === 'clock-1')?.pinned).toBe(
      true,
    );

    rerender(
      <WidgetContainer id="clock-1" type="clock" pinned={true}>
        <div>Clock</div>
      </WidgetContainer>,
    );
    const unpinButton = screen.getByTitle('取消固定');
    fireEvent.click(unpinButton);

    expect(togglePinnedSpy).toHaveBeenCalledTimes(2);
    expect(useLayoutStore.getState().pages[0].find((item) => item.i === 'clock-1')?.pinned).toBe(
      false,
    );
  });

  it('changes widget appearance variant via the popover and calls changeVariant', () => {
    const changeVariantSpy = vi.fn(initialLayoutState.changeVariant);
    resetStore({ isEditMode: true, changeVariant: changeVariantSpy });

    render(
      <WidgetContainer id="clock-1" type="clock">
        <div>Clock</div>
      </WidgetContainer>,
    );

    fireEvent.click(screen.getByTestId('widget-appearance'));
    const menu = screen.getByTestId('widget-appearance-menu');
    expect(menu).toBeTruthy();
    expect(menu.className).toContain('bg-[var(--glass-bg-elevated)]');
    expect(menu.className).toContain('border-[var(--glass-border)]');
    expect(menu.className).toContain('backdrop-blur-[length:var(--glass-blur)]');
    expect(menu.className).not.toContain('bg-white/95');
    expect(menu.className).not.toContain('dark:bg-zinc-900/95');

    fireEvent.click(screen.getByText('大字横幅 (4×2)'));

    expect(changeVariantSpy).toHaveBeenCalledWith('clock-1', 'wide', 4, 2);
    expect(screen.queryByTestId('widget-appearance-menu')).toBeNull();

    const updatedClock = useLayoutStore.getState().pages[0].find((item) => item.i === 'clock-1');
    expect(updatedClock?.data?.variant).toBe('wide');
    expect(updatedClock?.w).toBe(4);
    expect(updatedClock?.h).toBe(2);
  });

  it('deletes the widget via the edit-mode delete button', () => {
    const removeItemSpy = vi.fn(initialLayoutState.removeItem);
    resetStore({ isEditMode: true, removeItem: removeItemSpy });

    render(
      <WidgetContainer id="clock-1" type="clock">
        <div>Clock</div>
      </WidgetContainer>,
    );

    fireEvent.click(screen.getByTitle('删除'));

    expect(removeItemSpy).toHaveBeenCalledWith('clock-1');
    expect(useLayoutStore.getState().pages[0].find((item) => item.i === 'clock-1')).toBeUndefined();
  });
});
