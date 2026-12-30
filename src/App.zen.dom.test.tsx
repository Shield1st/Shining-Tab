// @vitest-environment jsdom
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import {
  DEFAULT_PRODUCTIVITY_STATE,
  DEFAULT_WIDGET_SETTINGS,
  useLayoutStore,
} from './store/layoutStore';
import { useWallpaperRuntime } from './wallpaper/runtime';
import {
  ZEN_CHROME_IDLE_MS,
  resetZenChromeVisibilityForTests,
} from './hooks/useZenChromeVisibility';

vi.mock('framer-motion', () => ({
  AnimatePresence: ({ children }: { children?: ReactNode }) => <>{children}</>,
  motion: {
    div: ({ children, className }: { children?: ReactNode; className?: string }) => (
      <div className={className}>{children}</div>
    ),
    nav: ({
      children,
      className,
      'aria-label': ariaLabel,
    }: {
      children?: ReactNode;
      className?: string;
      'aria-label'?: string;
    }) => (
      <nav className={className} aria-label={ariaLabel}>
        {children}
      </nav>
    ),
  },
  useReducedMotion: () => true,
}));

import App from './App';

const initialLayoutState = useLayoutStore.getState();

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
      openFolderId: null,
      contextMenuTarget: null,
      draggingFolderShortcut: null,
      currentPage: 0,
      pages: [
        [
          {
            i: 'clock-1',
            x: 2,
            y: 0,
            w: 2,
            h: 2,
            type: 'clock',
            pinned: true,
          },
        ],
        [
          {
            i: 'sc-2',
            x: 2,
            y: 2,
            w: 1,
            h: 1,
            type: 'shortcut',
            data: { title: 'Example', url: 'https://example.com' },
          },
        ],
      ],
      widgets: {
        ...DEFAULT_WIDGET_SETTINGS,
        clock: { ...DEFAULT_WIDGET_SETTINGS.clock },
        weather: { ...DEFAULT_WIDGET_SETTINGS.weather },
        search: { ...DEFAULT_WIDGET_SETTINGS.search },
        calendar: { ...DEFAULT_WIDGET_SETTINGS.calendar },
        pomodoro: { ...DEFAULT_WIDGET_SETTINGS.pomodoro },
        showFocusGlance: true,
      },
      productivity: {
        ...DEFAULT_PRODUCTIVITY_STATE,
        dailyFocus: '专注完成今日目标',
        todos: [{ id: 't1', text: '测试待办', completed: false, createdAt: 1 }],
        pomodoro: {
          ...DEFAULT_PRODUCTIVITY_STATE.pomodoro,
          phase: 'focus',
          status: 'running',
          remainingMs: 25 * 60_000,
          endAt: Date.now() + 25 * 60_000,
        },
      },
    },
    true,
  );
  useWallpaperRuntime.setState({
    current: null,
    canGoBack: false,
    init: vi.fn().mockResolvedValue(undefined),
    onSettingsChanged: vi.fn().mockResolvedValue(undefined),
  });
}

describe('App Zen mode UI branch', () => {
  beforeEach(() => {
    localStorage.clear();
    resetZenChromeVisibilityForTests();
    if (typeof window.matchMedia !== 'function') {
      Object.defineProperty(window, 'matchMedia', {
        writable: true,
        value: vi.fn().mockImplementation((query: string) => ({
          matches: false,
          media: query,
          onchange: null,
          addListener: vi.fn(),
          removeListener: vi.fn(),
          addEventListener: vi.fn(),
          removeEventListener: vi.fn(),
          dispatchEvent: vi.fn(),
        })),
      });
    }
    if (typeof globalThis.ResizeObserver === 'undefined') {
      globalThis.ResizeObserver = class ResizeObserver {
        observe() {}
        unobserve() {}
        disconnect() {}
      };
    }
    resetStores();
  });

  afterEach(() => {
    cleanup();
    resetZenChromeVisibilityForTests();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('toggles zen-mode-trigger, hides pomodoro-toolbar-pill in Zen mode while keeping ZenHeroClock subtitle, wakes on pointer activity with 2.5s idle fade, and restores pill on exit', () => {
    vi.useFakeTimers();
    render(<App />);

    // Initial non-Zen state
    const enterTrigger = screen.getByTestId('zen-mode-trigger');
    expect(enterTrigger.getAttribute('aria-pressed')).toBe('false');
    expect(enterTrigger.getAttribute('title')).toMatch(/^纯净壁纸 \((Alt\+Z|⌥Z)\)$/);
    expect(screen.getByTestId('command-palette-trigger')).toBeTruthy();
    expect(screen.getByTestId('productivity-trigger')).toBeTruthy();
    const editTrigger = screen.getByTestId('edit-layout-trigger');
    const settingsTrigger = screen.getByTestId('settings-trigger');
    expect(editTrigger.getAttribute('title')).toBe('编辑布局');
    expect(editTrigger.getAttribute('aria-label')).toBe('编辑布局');
    expect(settingsTrigger.getAttribute('title')).toMatch(/^设置 \((Ctrl\+,|⌘,)\)$/);
    expect(settingsTrigger.getAttribute('aria-label')).toMatch(/^设置 \((Ctrl\+,|⌘,)\)$/);
    const initialPill = screen.getByTestId('pomodoro-toolbar-pill');
    expect(initialPill).toBeTruthy();
    expect(screen.getByTestId('pomodoro-toolbar-label').textContent).toBe('专注完成今日目标');
    expect(initialPill.getAttribute('title')).toContain('专注完成今日目标');
    expect(screen.getByTestId('focus-glance-bar')).toBeTruthy();
    expect(screen.queryByTestId('zen-hero-clock')).toBeNull();

    const gridLayer = screen.getByTestId('workspace-grid-layer');
    expect(gridLayer.getAttribute('aria-hidden')).toBe('false');
    expect(gridLayer.hasAttribute('inert')).toBe(false);
    expect(gridLayer.className).toContain('opacity-100');
    expect(gridLayer.className).not.toContain('opacity-0');

    // Enter pure wallpaper mode
    fireEvent.click(enterTrigger);

    const exitTrigger = screen.getByTestId('zen-mode-trigger');
    expect(exitTrigger.getAttribute('aria-pressed')).toBe('true');
    expect(exitTrigger.getAttribute('title')).toMatch(/^退出纯净壁纸 \((Alt\+Z|⌥Z)\)$/);
    expect(exitTrigger.getAttribute('aria-label')).toMatch(/^退出纯净壁纸 \((Alt\+Z|⌥Z)\)$/);
    // Entry reveal keeps exit button visible initially
    expect(exitTrigger.className).toContain('opacity-100');
    expect(exitTrigger.className).toContain('hover:opacity-100');
    expect(exitTrigger.className).toContain('focus-visible:opacity-100');
    expect(exitTrigger.className).not.toContain('pointer-events-none');
    expect(screen.queryByTestId('command-palette-trigger')).toBeNull();
    expect(screen.queryByTestId('productivity-trigger')).toBeNull();
    expect(screen.queryByTestId('edit-layout-trigger')).toBeNull();
    expect(screen.queryByTestId('settings-trigger')).toBeNull();
    // Pomodoro toolbar pill is hidden during Pure Wallpaper mode; ZenHeroClock displays it instead
    expect(screen.queryByTestId('pomodoro-toolbar-pill')).toBeNull();
    expect(screen.queryByTestId('focus-glance-bar')).toBeNull();
    expect(screen.getByTestId('zen-hero-clock')).toBeTruthy();
    expect(screen.getByTestId('zen-hero-focus-subtitle').textContent).toContain('专注完成今日目标');

    // Fades to opacity-0 after 2.5s of pointer inactivity
    act(() => {
      vi.advanceTimersByTime(ZEN_CHROME_IDLE_MS);
    });
    expect(exitTrigger.className).toContain('opacity-0');

    // Viewport pointer movement wakes the exit button
    act(() => {
      fireEvent.pointerMove(window);
    });
    expect(exitTrigger.className).toContain('opacity-100');

    // Hovering pins the exit button past the idle timeout
    fireEvent.pointerEnter(exitTrigger);
    act(() => {
      vi.advanceTimersByTime(ZEN_CHROME_IDLE_MS * 2);
    });
    expect(exitTrigger.className).toContain('opacity-100');
    fireEvent.pointerLeave(exitTrigger);

    // Alt+P still opens ProductivityDrawer without exiting pure wallpaper mode
    fireEvent.keyDown(window, { key: 'p', altKey: true });
    expect(useLayoutStore.getState().isProductivityOpen).toBe(true);
    expect(useLayoutStore.getState().isZenMode).toBe(true);

    expect(gridLayer.getAttribute('aria-hidden')).toBe('true');
    expect(gridLayer.hasAttribute('inert')).toBe(true);
    expect(gridLayer.className).toContain('opacity-0');
    expect(gridLayer.className).toContain('pointer-events-none');

    // Exit pure wallpaper mode restores pomodoro-toolbar-pill
    fireEvent.click(exitTrigger);

    const restoredTrigger = screen.getByTestId('zen-mode-trigger');
    expect(restoredTrigger.getAttribute('aria-pressed')).toBe('false');
    expect(screen.getByTestId('command-palette-trigger')).toBeTruthy();
    expect(screen.getByTestId('productivity-trigger')).toBeTruthy();
    expect(screen.getByTitle('编辑布局')).toBeTruthy();
    expect(screen.getByTestId('settings-trigger')).toBeTruthy();
    expect(screen.getByTestId('pomodoro-toolbar-pill')).toBeTruthy();
    expect(screen.getByTestId('focus-glance-bar')).toBeTruthy();
    expect(screen.queryByTestId('zen-hero-clock')).toBeNull();

    expect(gridLayer.getAttribute('aria-hidden')).toBe('false');
    expect(gridLayer.hasAttribute('inert')).toBe(false);
    expect(gridLayer.className).toContain('opacity-100');
    expect(gridLayer.className).not.toContain('opacity-0');
  });

  it('keeps pomodoro-toolbar-pill hidden in pure wallpaper mode for idle and paused timers, and restores explicit focusLabel on exit', () => {
    useLayoutStore.setState((state) => ({
      isZenMode: true,
      productivity: {
        ...state.productivity,
        dailyFocus: '今日目标',
        pomodoro: {
          ...state.productivity.pomodoro,
          status: 'idle',
          endAt: null,
          focusLabel: '',
        },
      },
    }));

    const { rerender } = render(<App />);
    expect(screen.queryByTestId('pomodoro-toolbar-pill')).toBeNull();

    useLayoutStore.setState((state) => ({
      productivity: {
        ...state.productivity,
        pomodoro: {
          ...state.productivity.pomodoro,
          status: 'paused',
          focusLabel: '  深度代码评审  ',
        },
      },
    }));
    rerender(<App />);

    // Still hidden in Zen mode; ZenHeroClock shows paused timer + explicit focusLabel
    expect(screen.queryByTestId('pomodoro-toolbar-pill')).toBeNull();
    expect(screen.getByTestId('zen-hero-pomodoro-countdown').textContent).toContain('已暂停');
    expect(screen.getByTestId('zen-hero-focus-label').textContent).toBe('深度代码评审');

    // Exiting Zen mode restores paused pomodoro-toolbar-pill
    act(() => {
      useLayoutStore.getState().setZenMode(false);
    });
    const pausedPill = screen.getByTestId('pomodoro-toolbar-pill');
    expect(pausedPill.getAttribute('data-status')).toBe('paused');
    expect(screen.getByTestId('pomodoro-toolbar-label').textContent).toBe('深度代码评审');
    expect(pausedPill.getAttribute('title')).toContain('深度代码评审');
  });
});
