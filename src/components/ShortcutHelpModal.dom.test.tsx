// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useLayoutStore } from '../store/layoutStore';
import { ShortcutHelpModal } from './ShortcutHelpModal';
import { resetOverlayStackForTests } from '../utils/overlayGuard';

const initialLayoutState = useLayoutStore.getState();

function resetStore(overrides: Partial<ReturnType<typeof useLayoutStore.getState>> = {}) {
  useLayoutStore.setState(
    {
      ...initialLayoutState,
      hasHydrated: true,
      isShortcutHelpOpen: false,
      isCommandPaletteOpen: false,
      isSettingsOpen: false,
      general: {
        ...initialLayoutState.general,
        customSearchEngines: [],
      },
      ...overrides,
    },
    true,
  );
}

describe('ShortcutHelpModal', () => {
  beforeEach(() => {
    resetOverlayStackForTests();
    resetStore();
  });

  afterEach(() => {
    cleanup();
    resetOverlayStackForTests();
    vi.restoreAllMocks();
  });

  it('renders nothing when closed', () => {
    render(<ShortcutHelpModal />);
    expect(screen.queryByTestId('shortcut-help-modal')).toBeNull();
  });

  it('renders all three groups, accessible dialog attributes, and dynamic custom search prefixes', () => {
    resetStore({
      isShortcutHelpOpen: true,
      general: {
        ...initialLayoutState.general,
        customSearchEngines: [
          {
            id: 'engine-gh',
            name: 'GitHub',
            keyword: 'gh',
            template: 'https://github.com/search?q=%s',
          },
        ],
      },
    });

    render(<ShortcutHelpModal />);

    const dialog = screen.getByRole('dialog');
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    const labelledBy = dialog.getAttribute('aria-labelledby');
    expect(labelledBy).toBeTruthy();
    expect(document.getElementById(labelledBy!)?.textContent).toBe('快捷键指南');

    expect(screen.getByTestId('shortcut-help-group-global').textContent).toContain('全局控制');
    expect(screen.getByTestId('shortcut-help-group-workspace').textContent).toContain('工作区导航');
    expect(screen.getByTestId('shortcut-help-group-palette').textContent).toContain('命令面板语法');

    expect(dialog.textContent).toContain('todo 事项');
    expect(dialog.textContent).toContain('待办 事项');
    expect(dialog.textContent).toContain('focus 目标');
    expect(dialog.textContent).toContain('专注 目标');
    expect(dialog.textContent).toContain('!g');
    expect(dialog.textContent).toContain('!ddg');
    expect(dialog.textContent).toContain('!gh');
    expect(dialog.textContent).toContain('GitHub');
  });

  it('traps focus on open, dismisses on Escape, and restores focus to previous element', () => {
    const trigger = document.createElement('button');
    trigger.textContent = 'Trigger';
    document.body.appendChild(trigger);
    trigger.focus();
    expect(document.activeElement).toBe(trigger);

    resetStore({ isShortcutHelpOpen: true });
    const { rerender } = render(<ShortcutHelpModal />);

    const closeButton = screen.getByTestId('shortcut-help-close');
    expect(document.activeElement).toBe(closeButton);

    // Tab wraps within dialog when close button is the sole focusable element
    fireEvent.keyDown(document, { key: 'Tab' });
    expect(document.activeElement).toBe(closeButton);
    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(closeButton);

    // Escape closes the modal
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(useLayoutStore.getState().isShortcutHelpOpen).toBe(false);

    rerender(<ShortcutHelpModal />);
    expect(screen.queryByTestId('shortcut-help-modal')).toBeNull();
    expect(document.activeElement).toBe(trigger);

    trigger.remove();
  });

  it('dismisses on backdrop mousedown and close button click', () => {
    resetStore({ isShortcutHelpOpen: true });
    render(<ShortcutHelpModal />);

    fireEvent.mouseDown(screen.getByTestId('shortcut-help-backdrop'));
    expect(useLayoutStore.getState().isShortcutHelpOpen).toBe(false);

    act(() => {
      useLayoutStore.setState({ isShortcutHelpOpen: true });
    });
    fireEvent.click(screen.getByTestId('shortcut-help-close'));
    expect(useLayoutStore.getState().isShortcutHelpOpen).toBe(false);
  });
});
