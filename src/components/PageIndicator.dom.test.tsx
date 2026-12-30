// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MAX_PAGES, useLayoutStore, type LayoutItem } from '../store/layoutStore';
import { useGlobalShortcuts } from '../hooks/useGlobalShortcuts';
import { Z_INDEX, resetOverlayStackForTests } from '../utils/overlayGuard';
import { PageIndicator } from './PageIndicator';

const initialLayoutState = useLayoutStore.getState();

const PINNED_CLOCK: LayoutItem = {
  i: 'clock-1',
  x: 2,
  y: 0,
  w: 2,
  h: 2,
  type: 'clock',
  pinned: true,
};

const makeShortcut = (id: string, title: string): LayoutItem => ({
  i: id,
  x: 2,
  y: 2,
  w: 1,
  h: 1,
  type: 'shortcut',
  data: { title, url: `https://${id}.test` },
});

function resetStore(overrides: Partial<ReturnType<typeof useLayoutStore.getState>> = {}) {
  const pages = overrides.pages ?? [[PINNED_CLOCK]];
  const pageMeta =
    overrides.pageMeta ?? Array.from({ length: pages.length }, () => ({ name: '' }));

  useLayoutStore.setState(
    {
      ...initialLayoutState,
      hasHydrated: true,
      isEditMode: false,
      isZenMode: false,
      isDeletePageDialogOpen: false,
      currentPage: 0,
      pages,
      pageMeta,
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
    vi.restoreAllMocks();
  });

  it('returns null when isZenMode is true even with multiple pages and edit mode', () => {
    resetStore({
      isZenMode: true,
      isEditMode: true,
      pages: [[PINNED_CLOCK], [makeShortcut('sc-2', 'Page 2')]],
    });

    const { container } = render(<PageIndicator />);
    expect(container.firstChild).toBeNull();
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

  it('renders edit controls without page counter when single-page layout is in edit mode', () => {
    resetStore({
      isEditMode: true,
      pages: [[PINNED_CLOCK]],
    });

    const { container } = render(<PageIndicator />);
    expect(container.firstChild).not.toBeNull();

    const removeButton = screen.getByTitle('删除当前页') as HTMLButtonElement;
    const addButton = screen.getByTitle('添加新页面') as HTMLButtonElement;
    expect(removeButton.disabled).toBe(true);
    expect(addButton.disabled).toBe(false);
    expect(screen.queryByText('1 / 1')).toBeNull();
    expect(screen.getByTestId('workspace-tab-0')).toBeTruthy();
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

  it('updates currentPage in useLayoutStore and page counter when clicking workspace tabs', () => {
    resetStore({
      isEditMode: false,
      currentPage: 0,
      pages: [
        [PINNED_CLOCK],
        [makeShortcut('sc-2', 'Page 2')],
        [makeShortcut('sc-3', 'Page 3')],
      ],
    });

    render(<PageIndicator />);
    const counter = screen.getByTestId('page-counter');
    expect(counter.textContent).toBe('1 / 3');
    expect(counter.style.color).toBe('var(--fg-muted)');
    expect(counter.style.textShadow).toBe('var(--text-halo)');

    fireEvent.click(screen.getByTestId('workspace-tab-2'));
    expect(useLayoutStore.getState().currentPage).toBe(2);
    expect(screen.getByText('3 / 3')).toBeTruthy();

    fireEvent.click(screen.getByTestId('workspace-tab-1'));
    expect(useLayoutStore.getState().currentPage).toBe(1);
    expect(screen.getByText('2 / 3')).toBeTruthy();
  });

  it('disables the add button at MAX_PAGES and disables the remove button on page 0 or single-page layouts', () => {
    resetStore({
      isEditMode: true,
      currentPage: 0,
      pages: [[PINNED_CLOCK], []],
    });

    render(<PageIndicator />);

    const removeButton = screen.getByTitle('删除当前页') as HTMLButtonElement;
    const addButton = screen.getByTitle('添加新页面') as HTMLButtonElement;

    // On page 0 of a 2-page layout, remove is disabled and add is enabled
    expect(removeButton.disabled).toBe(true);
    expect(addButton.disabled).toBe(false);

    // Clicking add until MAX_PAGES disables the add button
    while (useLayoutStore.getState().pages.length < MAX_PAGES) {
      fireEvent.click(addButton);
    }

    expect(useLayoutStore.getState().pages).toHaveLength(MAX_PAGES);
    expect(addButton.disabled).toBe(true);
    // addPage switches to the newly created page (> 0), so remove is now enabled
    expect(useLayoutStore.getState().currentPage).toBe(MAX_PAGES - 1);
    expect(removeButton.disabled).toBe(false);

    // Switching back to page 0 disables remove again
    fireEvent.click(screen.getByTestId('workspace-tab-0'));
    expect(useLayoutStore.getState().currentPage).toBe(0);
    expect(removeButton.disabled).toBe(true);
  });

  it('opens DeletePageDialog when removing a page with non-pinned items', () => {
    resetStore({
      isEditMode: true,
      currentPage: 1,
      pages: [[PINNED_CLOCK], [makeShortcut('sc-2', 'Page 2')]],
    });

    render(<PageIndicator />);

    const removeButton = screen.getByTitle('删除当前页') as HTMLButtonElement;
    expect(removeButton.disabled).toBe(false);

    fireEvent.click(removeButton);

    const state = useLayoutStore.getState();
    expect(state.isDeletePageDialogOpen).toBe(true);
    expect(state.pages).toHaveLength(2);
  });

  it('calls removePage immediately without opening DeletePageDialog when removing an empty page', () => {
    resetStore({
      isEditMode: true,
      currentPage: 1,
      pages: [[PINNED_CLOCK], []],
    });

    render(<PageIndicator />);

    const removeButton = screen.getByTitle('删除当前页') as HTMLButtonElement;
    expect(removeButton.disabled).toBe(false);

    fireEvent.click(removeButton);

    const state = useLayoutStore.getState();
    expect(state.isDeletePageDialogOpen).toBe(false);
    expect(state.pages).toHaveLength(1);
    expect(state.currentPage).toBe(0);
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
    const popover = screen.getByTestId('workspace-meta-popover');
    expect(popover).toBeTruthy();
    expect(popover.parentElement).toBe(document.body);
    expect(screen.getByTestId('workspace-switcher').contains(popover)).toBe(false);
    expect(popover.getAttribute('data-overlay-layer')).toBe('workspace-meta-popover');
    expect(popover.style.zIndex).toBe(String(Z_INDEX.workspaceMetaPopover));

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
