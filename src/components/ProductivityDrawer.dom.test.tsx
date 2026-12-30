// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import {
  DEFAULT_POMODORO_SETTINGS,
  DEFAULT_PRODUCTIVITY_STATE,
  useLayoutStore,
} from '../store/layoutStore';
import { PRODUCTIVITY_TAB_KEY } from './productivityNavigation';
import { getFocusableElements } from '../hooks/useDialogFocusTrap';
import { resetOverlayStackForTests } from '../utils/overlayGuard';
import App from '../App';

const initialLayoutState = useLayoutStore.getState();

function resetStore(overrides: Partial<ReturnType<typeof useLayoutStore.getState>> = {}) {
  useLayoutStore.setState(
    {
      ...initialLayoutState,
      hasHydrated: true,
      isEditMode: false,
      isSettingsOpen: false,
      isProductivityOpen: false,
      isAddShortcutOpen: false,
      isDeletePageDialogOpen: false,
      isCommandPaletteOpen: false,
      openFolderId: null,
      contextMenuTarget: null,
      widgets: {
        ...initialLayoutState.widgets,
        pomodoro: { ...DEFAULT_POMODORO_SETTINGS },
      },
      productivity: {
        ...DEFAULT_PRODUCTIVITY_STATE,
        todos: [],
        pomodoro: { ...DEFAULT_PRODUCTIVITY_STATE.pomodoro },
      },
      ...overrides,
    },
    true,
  );
}

describe('ProductivityDrawer', () => {
  beforeEach(() => {
    localStorage.clear();
    resetOverlayStackForTests();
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
      vi.stubGlobal(
        'ResizeObserver',
        class {
          observe() {}
          unobserve() {}
          disconnect() {}
        },
      );
    }
    resetStore();
  });

  afterEach(() => {
    cleanup();
    resetOverlayStackForTests();
    vi.restoreAllMocks();
  });

  it('opens from toolbar, closes on Escape or backdrop click, and stays mutually exclusive with SettingsPanel', async () => {
    render(<App />);

    fireEvent.click(screen.getByTestId('productivity-trigger'));
    expect(await screen.findByTestId('productivity-drawer')).toBeTruthy();
    expect(useLayoutStore.getState().isProductivityOpen).toBe(true);

    // Opening Settings closes ProductivityDrawer
    fireEvent.click(screen.getByTestId('settings-trigger'));
    expect(await screen.findByTestId('settings-drawer')).toBeTruthy();
    expect(screen.queryByTestId('productivity-drawer')).toBeNull();

    // Opening ProductivityDrawer closes SettingsPanel
    fireEvent.click(screen.getByTestId('productivity-trigger'));
    expect(await screen.findByTestId('productivity-drawer')).toBeTruthy();
    expect(screen.queryByTestId('settings-drawer')).toBeNull();

    // Escape closes ProductivityDrawer
    fireEvent.keyDown(window, { key: 'Escape' });
    await waitFor(() => {
      expect(screen.queryByTestId('productivity-drawer')).toBeNull();
    });

    // Backdrop click closes ProductivityDrawer
    fireEvent.click(screen.getByTestId('productivity-trigger'));
    const backdrop = await screen.findByTestId('productivity-backdrop');
    fireEvent.mouseDown(backdrop);
    await waitFor(() => {
      expect(screen.queryByTestId('productivity-drawer')).toBeNull();
    });
  });

  it('manages 今日专注 and todos (add, toggle, delete, clear completed)', async () => {
    render(<App />);
    fireEvent.click(screen.getByTestId('productivity-trigger'));
    await screen.findByTestId('productivity-drawer');

    // Daily focus
    const focusInput = screen.getByTestId('daily-focus-input') as HTMLInputElement;
    fireEvent.change(focusInput, { target: { value: '完成效率面板开发' } });
    expect(useLayoutStore.getState().productivity.dailyFocus).toBe('完成效率面板开发');

    fireEvent.click(screen.getByTestId('daily-focus-toggle'));
    expect(useLayoutStore.getState().productivity.dailyFocusCompleted).toBe(true);

    // Add two todos
    const todoInput = screen.getByTestId('todo-input') as HTMLInputElement;
    fireEvent.change(todoInput, { target: { value: '写单元测试' } });
    fireEvent.click(screen.getByTestId('todo-add-btn'));
    fireEvent.change(todoInput, { target: { value: '验证构建产物' } });
    fireEvent.submit(todoInput.closest('form')!);

    expect(screen.getAllByTestId('todo-item')).toHaveLength(2);
    const [firstTodo, secondTodo] = useLayoutStore.getState().productivity.todos;

    // Complete first todo and clear completed
    fireEvent.click(screen.getByTestId(`todo-toggle-${firstTodo.id}`));
    expect(useLayoutStore.getState().productivity.todos[0].completed).toBe(true);

    fireEvent.click(screen.getByTestId('todo-clear-completed'));
    expect(useLayoutStore.getState().productivity.todos).toHaveLength(1);
    expect(useLayoutStore.getState().productivity.todos[0].id).toBe(secondTodo.id);

    // Delete remaining todo
    fireEvent.click(screen.getByTestId(`todo-delete-${secondTodo.id}`));
    expect(useLayoutStore.getState().productivity.todos).toHaveLength(0);
    expect(screen.getByTestId('todo-empty-state')).toBeTruthy();
  });

  it('renders a clean plain-text scratchpad in Notes without checklist controls and preserves existing text verbatim', async () => {
    const existingNotes = '会议纪要\n- [ ] 同步设计规范\n- [x] 整理需求';
    resetStore({
      productivity: {
        ...DEFAULT_PRODUCTIVITY_STATE,
        todos: [],
        notes: existingNotes,
        pomodoro: { ...DEFAULT_PRODUCTIVITY_STATE.pomodoro },
      },
    });

    render(<App />);
    fireEvent.click(screen.getByTestId('productivity-trigger'));
    await screen.findByTestId('productivity-drawer');

    fireEvent.click(screen.getByTestId('productivity-tab-notes'));
    const notesPanel = await screen.findByTestId('productivity-panel-notes');
    const textarea = screen.getByTestId('notes-textarea') as HTMLTextAreaElement;

    expect(textarea.value).toBe(existingNotes);
    expect(textarea.placeholder).toBe('随手记下想法、链接或临时草稿…');
    expect(notesPanel.textContent).toContain('本地自动保存，随时记录想法与草稿');
    expect(notesPanel.textContent?.replace(existingNotes, '')).not.toContain('- [ ]');
    expect(screen.queryByTestId('notes-checklist-section')).toBeNull();
    expect(screen.queryByTestId('notes-insert-checkbox')).toBeNull();
    expect(screen.queryByTestId('note-checkbox-1')).toBeNull();
    expect(screen.getByTestId('notes-char-count').textContent).toBe(`${existingNotes.length} 字`);

    const updatedNotes = `${existingNotes}\n临时链接：https://example.com`;
    fireEvent.change(textarea, { target: { value: updatedNotes } });
    expect(useLayoutStore.getState().productivity.notes).toBe(updatedNotes);
    expect(screen.getByTestId('notes-char-count').textContent).toBe(`${updatedNotes.length} 字`);
    expect(screen.queryByTestId('notes-checklist-section')).toBeNull();
  });

  it('runs a calm Pomodoro timer and shows the header countdown pill when closed', async () => {
    localStorage.setItem(PRODUCTIVITY_TAB_KEY, 'pomodoro');
    render(<App />);

    fireEvent.click(screen.getByTestId('productivity-trigger'));
    await screen.findByTestId('productivity-panel-pomodoro');

    expect(screen.getByTestId('pomodoro-display').textContent).toBe('25m');

    // Start Pomodoro
    fireEvent.click(screen.getByTestId('pomodoro-toggle-btn'));
    expect(useLayoutStore.getState().productivity.pomodoro.status).toBe('running');

    // Close drawer and verify header countdown pill appears
    fireEvent.keyDown(window, { key: 'Escape' });
    await waitFor(() => {
      expect(screen.queryByTestId('productivity-drawer')).toBeNull();
    });

    const pill = screen.getByTestId('pomodoro-toolbar-pill');
    expect(pill.textContent).toContain('25m');

    // Clicking pill reopens drawer on pomodoro tab
    fireEvent.click(pill);
    expect(await screen.findByTestId('productivity-panel-pomodoro')).toBeTruthy();

    // Pause keeps the toolbar pill visible in a muted paused state
    fireEvent.click(screen.getByTestId('pomodoro-toggle-btn'));
    expect(useLayoutStore.getState().productivity.pomodoro.status).toBe('paused');

    fireEvent.keyDown(window, { key: 'Escape' });
    await waitFor(() => {
      expect(screen.queryByTestId('productivity-drawer')).toBeNull();
    });

    const pausedPill = screen.getByTestId('pomodoro-toolbar-pill');
    expect(pausedPill.getAttribute('data-status')).toBe('paused');
    expect(pausedPill.textContent).toContain('25m');
    expect(screen.getByTestId('pomodoro-paused-label').textContent).toBe('已暂停');

    // Clicking paused pill reopens drawer on pomodoro tab
    fireEvent.click(pausedPill);
    expect(await screen.findByTestId('productivity-panel-pomodoro')).toBeTruthy();

    // Resetting to idle hides the pill
    fireEvent.click(screen.getByTestId('pomodoro-reset-btn'));
    expect(useLayoutStore.getState().productivity.pomodoro.status).toBe('idle');
    expect(screen.queryByTestId('pomodoro-toolbar-pill')).toBeNull();
  });

  it('links dailyFocus with Pomodoro focusLabel via auto-inheritance on start and one-click sync', async () => {
    resetStore({
      productivity: {
        ...DEFAULT_PRODUCTIVITY_STATE,
        dailyFocus: '完成架构设计评审',
        pomodoro: { ...DEFAULT_PRODUCTIVITY_STATE.pomodoro, focusLabel: '' },
      },
    });
    localStorage.setItem(PRODUCTIVITY_TAB_KEY, 'pomodoro');
    render(<App />);

    fireEvent.click(screen.getByTestId('productivity-trigger'));
    await screen.findByTestId('productivity-panel-pomodoro');

    const labelInput = screen.getByTestId('pomodoro-label-input') as HTMLInputElement;
    expect(labelInput.placeholder).toContain('完成架构设计评审');
    expect(screen.getByTestId('pomodoro-sync-daily-focus')).toBeTruthy();

    // Starting with blank focusLabel automatically inherits dailyFocus
    fireEvent.click(screen.getByTestId('pomodoro-toggle-btn'));
    expect(useLayoutStore.getState().productivity.pomodoro.focusLabel).toBe('完成架构设计评审');
    expect(labelInput.value).toBe('完成架构设计评审');
    expect(screen.queryByTestId('pomodoro-sync-daily-focus')).toBeNull();

    // Editing focusLabel to something else re-enables one-click sync from dailyFocus
    fireEvent.change(labelInput, { target: { value: '临时排查线上问题' } });
    const syncBtn = screen.getByTestId('pomodoro-sync-daily-focus');
    fireEvent.click(syncBtn);
    expect(useLayoutStore.getState().productivity.pomodoro.focusLabel).toBe('完成架构设计评审');
    expect(labelInput.value).toBe('完成架构设计评审');
  });

  it('suppresses desktop context menu inside the ProductivityDrawer dialog', async () => {
    render(<App />);
    fireEvent.click(screen.getByTestId('productivity-trigger'));
    const drawer = await screen.findByTestId('productivity-drawer');

    fireEvent.contextMenu(drawer);
    expect(screen.queryByTestId('context-menu')).toBeNull();
  });

  it('does not reconcile or mutate pomodoro state before store hydration completes', () => {
    resetStore({
      hasHydrated: false,
      productivity: {
        ...DEFAULT_PRODUCTIVITY_STATE,
        pomodoro: {
          ...DEFAULT_PRODUCTIVITY_STATE.pomodoro,
          status: 'running',
          endAt: Date.now() - 10_000,
          completedToday: 2,
          completedDate: '2026-01-01',
        },
      },
    });

    render(<App />);

    // Must remain untouched while hasHydrated is false so pre-hydration state never clobbers storage
    expect(useLayoutStore.getState().productivity.pomodoro.status).toBe('running');
    expect(useLayoutStore.getState().productivity.pomodoro.completedToday).toBe(2);
    expect(useLayoutStore.getState().productivity.pomodoro.completedDate).toBe('2026-01-01');
  });

  it('exposes dialog ARIA semantics, traps Tab/Shift+Tab, pauses for CommandPalette, and restores focus to trigger on close', async () => {
    render(<App />);

    const trigger = screen.getByTestId('productivity-trigger');
    trigger.focus();
    expect(document.activeElement).toBe(trigger);

    fireEvent.click(trigger);
    const drawer = await screen.findByTestId('productivity-drawer');

    // Dialog ARIA attributes
    expect(drawer.getAttribute('role')).toBe('dialog');
    expect(drawer.getAttribute('aria-modal')).toBe('true');
    expect(drawer.getAttribute('aria-labelledby')).toBe('productivity-drawer-title');
    expect(drawer.getAttribute('tabindex')).toBe('-1');
    expect(screen.getByRole('dialog', { name: '效率面板' })).toBe(drawer);

    // Focus moves inside drawer on open
    expect(drawer.contains(document.activeElement)).toBe(true);
    const closeButton = screen.getByRole('button', { name: '关闭效率面板' });
    expect(document.activeElement).toBe(closeButton);

    const focusables = getFocusableElements(drawer);
    expect(focusables.length).toBeGreaterThan(2);
    const first = focusables[0];
    const last = focusables[focusables.length - 1];

    // Shift+Tab from first wraps to last
    first.focus();
    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(last);

    // Tab from last wraps to first
    fireEvent.keyDown(document, { key: 'Tab' });
    expect(document.activeElement).toBe(first);

    // Opening CommandPalette pauses drawer focus trap without restoring focus to trigger
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    const paletteInput = await screen.findByTestId('command-palette-input');
    expect(document.activeElement).toBe(paletteInput);
    expect(document.activeElement).not.toBe(trigger);

    const tabWhilePaused = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true });
    document.dispatchEvent(tabWhilePaused);
    expect(tabWhilePaused.defaultPrevented).toBe(false);
    expect(document.activeElement).toBe(paletteInput);

    // Closing CommandPalette via Escape keeps ProductivityDrawer open and resumes focus trap
    fireEvent.keyDown(window, { key: 'Escape' });
    await waitFor(() => {
      expect(screen.queryByTestId('command-palette')).toBeNull();
    });
    expect(screen.getByTestId('productivity-drawer')).toBeTruthy();
    expect(drawer.contains(document.activeElement)).toBe(true);

    // Closing ProductivityDrawer via Escape restores focus to productivity-trigger
    fireEvent.keyDown(window, { key: 'Escape' });
    await waitFor(() => {
      expect(screen.queryByTestId('productivity-drawer')).toBeNull();
    });
    expect(document.activeElement).toBe(trigger);
  });
});
