// @vitest-environment jsdom
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import {
  DEFAULT_PRODUCTIVITY_STATE,
  DEFAULT_WIDGET_SETTINGS,
  useLayoutStore,
} from './store/layoutStore';
import { useWallpaperRuntime } from './wallpaper/runtime';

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
    vi.restoreAllMocks();
  });

  it('toggles zen-mode-trigger aria-pressed, keeps active pomodoro pill visible with focus label, mounts ZenHeroClock, and makes workspace-grid-layer inert', () => {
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
    expect(exitTrigger.className).toContain('opacity-0');
    expect(exitTrigger.className).toContain('hover:opacity-100');
    expect(exitTrigger.className).toContain('focus-visible:opacity-100');
    expect(exitTrigger.className).not.toContain('pointer-events-none');
    expect(screen.queryByTestId('command-palette-trigger')).toBeNull();
    expect(screen.queryByTestId('productivity-trigger')).toBeNull();
    expect(screen.queryByTestId('edit-layout-trigger')).toBeNull();
    expect(screen.queryByTestId('settings-trigger')).toBeNull();
    // Active Pomodoro pill stays mounted in pure wallpaper mode
    const zenPill = screen.getByTestId('pomodoro-toolbar-pill');
    expect(zenPill).toBeTruthy();
    expect(screen.getByTestId('pomodoro-toolbar-label').textContent).toBe('专注完成今日目标');
    expect(screen.queryByTestId('focus-glance-bar')).toBeNull();
    expect(screen.getByTestId('zen-hero-clock')).toBeTruthy();

    // Clicking the Pomodoro pill opens ProductivityDrawer without exiting pure wallpaper mode
    fireEvent.click(zenPill);
    expect(useLayoutStore.getState().isProductivityOpen).toBe(true);
    expect(useLayoutStore.getState().isZenMode).toBe(true);

    expect(gridLayer.getAttribute('aria-hidden')).toBe('true');
    expect(gridLayer.hasAttribute('inert')).toBe(true);
    expect(gridLayer.className).toContain('opacity-0');
    expect(gridLayer.className).toContain('pointer-events-none');

    // Exit pure wallpaper mode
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

  it('keeps pomodoro-toolbar-pill hidden in pure wallpaper mode when pomodoro is idle and prefers explicit focusLabel', () => {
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

    const pausedPill = screen.getByTestId('pomodoro-toolbar-pill');
    expect(pausedPill.getAttribute('data-status')).toBe('paused');
    expect(screen.getByTestId('pomodoro-toolbar-label').textContent).toBe('深度代码评审');
    expect(pausedPill.getAttribute('title')).toContain('深度代码评审');
  });
});
