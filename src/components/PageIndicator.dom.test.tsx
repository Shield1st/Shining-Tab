// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useLayoutStore } from '../store/layoutStore';
import { useGlobalShortcuts } from '../hooks/useGlobalShortcuts';
import { resetOverlayStackForTests } from '../utils/overlayGuard';
import { PageIndicator } from './PageIndicator';

const initialLayoutState = useLayoutStore.getState();

function resetStore(overrides: Partial<ReturnType<typeof useLayoutStore.getState>> = {}) {
  useLayoutStore.setState(
    {
      ...initialLayoutState,
      hasHydrated: true,
      isEditMode: false,
      isZenMode: false,
      currentPage: 0,
      pages: [[{ i: 'clock', x: 2, y: 0, w: 2, h: 2, type: 'clock', pinned: true }]],
      pageMeta: [{ name: '' }],
      appearance: { ...initialLayoutState.appearance, pageSwitcherPosition: 'bottom' },
      ...overrides,
    },
    true,
  );
}

function Harness() {
  useGlobalShortcuts();
  return <PageIndicator />;
}

describe('PageIndicator workspace switcher and metadata popover', () => {
  beforeEach(() => {
    localStorage.clear();
    resetOverlayStackForTests();
    resetStore();
  });

  afterEach(() => {
    cleanup();
    resetOverlayStackForTests();
    resetStore();
  });

  it('hides on an unnamed single page outside edit mode, and shows when named or in edit mode', () => {
    const { rerender } = render(<PageIndicator />);
    expect(screen.queryByTestId('workspace-switcher')).toBeNull();

    useLayoutStore.setState({
      pageMeta: [{ name: '主页', icon: { type: 'lucide', name: 'home' } }],
    });
    rerender(<PageIndicator />);
    const switcher = screen.getByTestId('workspace-switcher');
    expect(switcher).toBeTruthy();
    expect(screen.getByTestId('workspace-tab-0').textContent).toContain('主页');
    expect(switcher.querySelector('[data-workspace-icon="lucide:home"]')).toBeTruthy();
  });

  it('renders accessible workspace tabs with Alt+N tooltips and supports top/bottom placement', () => {
    resetStore({
      pages: [[], []],
      pageMeta: [
        { name: '主页', icon: { type: 'lucide', name: 'home' } },
        { name: '工作', icon: { type: 'emoji', value: '💼' } },
      ],
      currentPage: 0,
    });

    const { rerender } = render(<PageIndicator />);
    const switcher = screen.getByTestId('workspace-switcher');
    expect(switcher.getAttribute('data-position')).toBe('bottom');
    expect(switcher.className).toContain('bottom-8');

    const tab0 = screen.getByTestId('workspace-tab-0');
    const tab1 = screen.getByTestId('workspace-tab-1');
    expect(tab0.getAttribute('aria-label')).toBe('切换到 主页 (Alt+1)');
    expect(tab0.getAttribute('aria-current')).toBe('page');
    expect(tab0.getAttribute('title')).toBe('主页 (Alt+1)');
    expect(tab1.getAttribute('aria-label')).toBe('切换到 工作 (Alt+2)');
    expect(tab1.getAttribute('title')).toBe('工作 (Alt+2)');

    fireEvent.click(tab1);
    expect(useLayoutStore.getState().currentPage).toBe(1);

    useLayoutStore.getState().setAppearance({ pageSwitcherPosition: 'top' });
    rerender(<PageIndicator />);
    expect(screen.getByTestId('workspace-switcher').getAttribute('data-position')).toBe('top');
    expect(screen.getByTestId('workspace-switcher').className).toContain('top-6');
  });

  it('opens popover via double-click or edit button, updates name/icon/emoji, clears icon, and closes on Escape before exiting edit mode', () => {
    resetStore({
      isEditMode: true,
      pages: [[], []],
      pageMeta: [{ name: '' }, { name: '' }],
      currentPage: 1,
    });

    render(<Harness />);

    // Open popover via edit button in edit mode
    fireEvent.click(screen.getByTestId('edit-workspace-meta'));
    expect(screen.getByTestId('workspace-meta-popover')).toBeTruthy();

    // Rename workspace and pick Lucide icon
    fireEvent.change(screen.getByTestId('workspace-name-input'), { target: { value: '开发' } });
    fireEvent.click(screen.getByTestId('workspace-icon-lucide-code'));

    expect(useLayoutStore.getState().pageMeta[1]).toEqual({
      name: '开发',
      icon: { type: 'lucide', name: 'code' },
    });
    expect(screen.getByTestId('workspace-tab-1').textContent).toContain('开发');

    // Pick emoji preset and then clear icon
    fireEvent.click(screen.getByTestId('workspace-icon-emoji-2'));
    expect(useLayoutStore.getState().pageMeta[1]).toEqual({
      name: '开发',
      icon: { type: 'emoji', value: '💻' },
    });

    fireEvent.click(screen.getByTestId('workspace-clear-icon'));
    expect(useLayoutStore.getState().pageMeta[1]).toEqual({ name: '开发' });

    // First Escape closes popover without exiting edit mode
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByTestId('workspace-meta-popover')).toBeNull();
    expect(useLayoutStore.getState().isEditMode).toBe(true);

    // Double-click tab 0 opens popover for page 0
    fireEvent.doubleClick(screen.getByTestId('workspace-tab-0'));
    expect(useLayoutStore.getState().currentPage).toBe(0);
    expect(screen.getByTestId('workspace-meta-popover')).toBeTruthy();

    // Second Escape sequence: first closes popover, second exits edit mode
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByTestId('workspace-meta-popover')).toBeNull();
    expect(useLayoutStore.getState().isEditMode).toBe(true);

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(useLayoutStore.getState().isEditMode).toBe(false);
  });
});
