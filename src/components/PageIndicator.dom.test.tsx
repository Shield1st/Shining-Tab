// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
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
    const topSwitcher = screen.getByTestId('workspace-switcher');
    expect(topSwitcher.getAttribute('data-position')).toBe('top');
    expect(topSwitcher.className).toContain('min-w-0');
    expect(topSwitcher.className).toContain('max-w-full');
    expect(topSwitcher.className).not.toContain('fixed');
    expect(topSwitcher.className).not.toContain('top-6');
    expect(screen.getByTestId('workspace-tab-strip').className).toContain('overflow-x-auto');
    expect(screen.getByTestId('workspace-tab-0').className).toContain('shrink-0');
    expect(screen.getByTestId('workspace-tab-0').className).toContain('whitespace-nowrap');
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

    // Clicking add opens WorkspaceTemplatePopover; selecting blank until MAX_PAGES disables the add button
    while (useLayoutStore.getState().pages.length < MAX_PAGES) {
      fireEvent.click(addButton);
      fireEvent.click(screen.getByTestId('workspace-template-blank'));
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

  it('opens WorkspaceTemplatePopover on + click, supports Escape and outside-click dismissal, and creates templated workspaces', () => {
    resetStore({
      isEditMode: true,
      pages: [[PINNED_CLOCK]],
      pageMeta: [{ name: '' }],
      currentPage: 0,
    });

    render(<Harness />);

    const addButton = screen.getByTestId('add-workspace-page');
    fireEvent.click(addButton);

    const popover = screen.getByTestId('workspace-template-popover');
    expect(popover).toBeTruthy();
    expect(popover.parentElement).toBe(document.body);
    expect(popover.getAttribute('data-overlay-layer')).toBe('workspace-template-popover');
    expect(popover.style.zIndex).toBe(String(Z_INDEX.workspaceMetaPopover));
    expect(screen.getByTestId('workspace-template-blank').textContent).toContain('空白页');
    expect(screen.getByTestId('workspace-template-ai').textContent).toContain('AI 灵感');
    expect(screen.getByTestId('workspace-template-dev').textContent).toContain('研发工作台');
    expect(screen.getByTestId('workspace-template-study').textContent).toContain('专注学习');

    // Escape closes template popover without leaving edit mode
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByTestId('workspace-template-popover')).toBeNull();
    expect(useLayoutStore.getState().isEditMode).toBe(true);

    // Outside click closes template popover
    fireEvent.click(addButton);
    expect(screen.getByTestId('workspace-template-popover')).toBeTruthy();
    fireEvent.mouseDown(document.body);
    expect(screen.queryByTestId('workspace-template-popover')).toBeNull();

    // Selecting AI 灵感 creates populated page with preset metadata and switches to it
    fireEvent.click(addButton);
    fireEvent.click(screen.getByTestId('workspace-template-ai'));
    expect(screen.queryByTestId('workspace-template-popover')).toBeNull();

    const state = useLayoutStore.getState();
    expect(state.pages).toHaveLength(2);
    expect(state.currentPage).toBe(1);
    expect(state.pageMeta[1]).toEqual({
      name: 'AI 灵感',
      icon: { type: 'lucide', name: 'sparkles' },
    });
    expect(state.pages[1].length).toBeGreaterThan(0);
  });

  it('shows inline left/right move buttons in edit mode when totalPages > 1 and disables at boundaries', () => {
    resetStore({
      isEditMode: true,
      pages: [[PINNED_CLOCK]],
      pageMeta: [{ name: '主页' }],
      currentPage: 0,
    });

    const { rerender } = render(<PageIndicator />);
    expect(screen.queryByTestId('move-page-left')).toBeNull();
    expect(screen.queryByTestId('move-page-right')).toBeNull();

    resetStore({
      isEditMode: true,
      pages: [
        [PINNED_CLOCK, makeShortcut('sc-0', 'Home')],
        [makeShortcut('sc-1', 'Work')],
        [makeShortcut('sc-2', 'Dev')],
      ],
      pageMeta: [{ name: '主页' }, { name: '工作' }, { name: '开发' }],
      currentPage: 0,
    });
    rerender(<PageIndicator />);

    const leftBtn = screen.getByTestId('move-page-left') as HTMLButtonElement;
    const rightBtn = screen.getByTestId('move-page-right') as HTMLButtonElement;
    expect(leftBtn.disabled).toBe(true);
    expect(rightBtn.disabled).toBe(false);

    // Move page 0 right -> becomes index 1; pinned clock stays on pages[0]
    fireEvent.click(rightBtn);
    let state = useLayoutStore.getState();
    expect(state.currentPage).toBe(1);
    expect(state.pageMeta.map((m) => m.name)).toEqual(['工作', '主页', '开发']);
    expect(state.pages[0].some((item) => item.i === 'clock-1' && item.pinned)).toBe(true);
    expect((screen.getByTestId('move-page-left') as HTMLButtonElement).disabled).toBe(false);
    expect((screen.getByTestId('move-page-right') as HTMLButtonElement).disabled).toBe(false);

    // Move right again -> reaches end boundary
    fireEvent.click(screen.getByTestId('move-page-right'));
    state = useLayoutStore.getState();
    expect(state.currentPage).toBe(2);
    expect(state.pageMeta.map((m) => m.name)).toEqual(['工作', '开发', '主页']);
    expect((screen.getByTestId('move-page-right') as HTMLButtonElement).disabled).toBe(true);
  });

  it('shows 页面顺序 row in WorkspaceMetaPopover when totalPages > 1 and tracks the moved page index', () => {
    resetStore({
      isEditMode: true,
      pages: [[PINNED_CLOCK]],
      pageMeta: [{ name: '主页' }],
      currentPage: 0,
    });

    const { rerender } = render(<PageIndicator />);
    fireEvent.click(screen.getByTestId('edit-workspace-meta'));
    expect(screen.queryByTestId('workspace-meta-move-left')).toBeNull();
    expect(screen.queryByTestId('workspace-meta-move-right')).toBeNull();

    resetStore({
      isEditMode: true,
      pages: [
        [PINNED_CLOCK, makeShortcut('sc-0', 'Home')],
        [makeShortcut('sc-1', 'Work')],
      ],
      pageMeta: [{ name: '主页' }, { name: '工作' }],
      currentPage: 1,
    });
    rerender(<PageIndicator />);

    fireEvent.click(screen.getByTestId('edit-workspace-meta'));
    const moveLeft = screen.getByTestId('workspace-meta-move-left') as HTMLButtonElement;
    const moveRight = screen.getByTestId('workspace-meta-move-right') as HTMLButtonElement;
    expect(moveLeft.disabled).toBe(false);
    expect(moveRight.disabled).toBe(true);

    // Move page 1 left to index 0; popover stays open and tracks index 0
    fireEvent.click(moveLeft);
    const state = useLayoutStore.getState();
    expect(state.currentPage).toBe(0);
    expect(state.pageMeta.map((m) => m.name)).toEqual(['工作', '主页']);
    expect(state.pages[0].some((item) => item.i === 'clock-1' && item.pinned)).toBe(true);
    expect(screen.getByTestId('workspace-meta-popover')).toBeTruthy();
    expect((screen.getByTestId('workspace-meta-move-left') as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByTestId('workspace-meta-move-right') as HTMLButtonElement).disabled).toBe(false);

    // Editing name after moving still updates the moved page (now index 0)
    fireEvent.change(screen.getByTestId('workspace-name-input'), { target: { value: '主工作台' } });
    expect(useLayoutStore.getState().pageMeta[0].name).toBe('主工作台');
    expect(useLayoutStore.getState().pageMeta[1].name).toBe('主页');
  });

  it('keeps WorkspaceMetaPopover mounted when clearing single-page metadata outside edit mode, and hides on close if still empty', () => {
    resetStore({
      isEditMode: false,
      pages: [[PINNED_CLOCK]],
      pageMeta: [{ name: '开发空间', icon: { type: 'lucide', name: 'code' } }],
      currentPage: 0,
    });

    render(<Harness />);

    const tab0 = screen.getByTestId('workspace-tab-0');
    fireEvent.doubleClick(tab0);

    const popover = screen.getByTestId('workspace-meta-popover');
    const nameInput = screen.getByTestId('workspace-name-input') as HTMLInputElement;
    expect(popover).toBeTruthy();
    expect(document.activeElement).toBe(nameInput);

    // Clear both icon and name: switcher & popover must stay mounted while editing
    fireEvent.click(screen.getByTestId('workspace-clear-icon'));
    fireEvent.change(nameInput, { target: { value: '' } });

    expect(screen.getByTestId('workspace-switcher')).toBeTruthy();
    expect(screen.getByTestId('workspace-meta-popover')).toBeTruthy();
    expect(document.activeElement).toBe(nameInput);
    expect(useLayoutStore.getState().pageMeta[0]).toEqual({ name: '' });

    // Retype a new name and close -> switcher stays visible with new name
    fireEvent.change(nameInput, { target: { value: '设计空间' } });
    fireEvent.keyDown(nameInput, { key: 'Enter' });
    expect(screen.queryByTestId('workspace-meta-popover')).toBeNull();
    expect(screen.getByTestId('workspace-tab-0').textContent).toContain('设计空间');

    // Reopen, clear name completely, and close with Escape -> switcher hides
    fireEvent.doubleClick(screen.getByTestId('workspace-tab-0'));
    fireEvent.change(screen.getByTestId('workspace-name-input'), { target: { value: '' } });
    expect(screen.getByTestId('workspace-meta-popover')).toBeTruthy();

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByTestId('workspace-meta-popover')).toBeNull();
    expect(screen.queryByTestId('workspace-switcher')).toBeNull();
  });

  it('portals WorkspaceMetaPopover onto document.body at Z_INDEX.workspaceMetaPopover (420), clamps to viewport, and closes on outside mousedown', () => {
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1024 });
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 700 });

    resetStore({
      isEditMode: true,
      pages: [[], [], [], [], []],
      pageMeta: [
        { name: '工作区一' },
        { name: '工作区二' },
        { name: '工作区三' },
        { name: '工作区四' },
        { name: '工作区五' },
      ],
      currentPage: 0,
      appearance: { ...initialLayoutState.appearance, pageSwitcherPosition: 'top' },
    });

    render(
      <div>
        <button type="button" data-testid="outside-target">
          Outside
        </button>
        <PageIndicator />
      </div>,
    );

    const switcher = screen.getByTestId('workspace-switcher');
    const nav = screen.getByTestId('page-indicator');
    nav.getBoundingClientRect = () =>
      ({
        top: 24,
        bottom: 64,
        left: 10,
        right: 110,
        width: 100,
        height: 40,
        x: 10,
        y: 24,
        toJSON: () => ({}),
      }) as DOMRect;

    fireEvent.click(screen.getByTestId('edit-workspace-meta'));

    const popover = screen.getByTestId('workspace-meta-popover');
    expect(popover.parentElement).toBe(document.body);
    expect(switcher.contains(popover)).toBe(false);
    expect(popover.style.position).toBe('fixed');
    expect(popover.style.zIndex).toBe(String(Z_INDEX.workspaceMetaPopover));
    expect(popover.style.zIndex).toBe('420');

    // Trigger reposition with mocked popover dimensions -> clamped to viewport padding (12px)
    popover.getBoundingClientRect = () =>
      ({
        top: 0,
        bottom: 340,
        left: 0,
        right: 308,
        width: 308,
        height: 340,
        x: 0,
        y: 0,
        toJSON: () => ({}),
      }) as DOMRect;
    fireEvent(window, new Event('resize'));
    expect(popover.style.left).toBe('12px');
    expect(popover.style.top).toBe('76px');

    // Edit buttons remain pinned with shrink-0
    expect(screen.getByTestId('edit-workspace-meta').parentElement?.className).toContain('shrink-0');

    // Outside mousedown dismisses the portaled popover cleanly
    fireEvent.mouseDown(screen.getByTestId('outside-target'));
    expect(screen.queryByTestId('workspace-meta-popover')).toBeNull();
  });

  it('detects horizontal overflow via ResizeObserver and scroll events, rendering directional fade masks and scroll buttons', () => {
    let resizeCallback: ResizeObserverCallback | null = null;
    class MockResizeObserver {
      constructor(cb: ResizeObserverCallback) {
        resizeCallback = cb;
      }
      observe() {}
      unobserve() {}
      disconnect() {}
    }
    vi.stubGlobal('ResizeObserver', MockResizeObserver);

    resetStore({
      isEditMode: false,
      pages: [[], [], [], [], []],
      pageMeta: [
        { name: '日常高频工作台' },
        { name: '产品需求与排期' },
        { name: '设计灵感收藏夹' },
        { name: '研发监控与告警' },
        { name: '周末阅读与放松' },
      ],
      currentPage: 0,
      appearance: { ...initialLayoutState.appearance, pageSwitcherPosition: 'top' },
    });

    render(<PageIndicator />);
    const strip = screen.getByTestId('workspace-tab-strip');

    let clientWidth = 230;
    const scrollWidth = 650;
    let scrollLeft = 0;
    Object.defineProperty(strip, 'clientWidth', { configurable: true, get: () => clientWidth });
    Object.defineProperty(strip, 'scrollWidth', { configurable: true, get: () => scrollWidth });
    Object.defineProperty(strip, 'scrollLeft', {
      configurable: true,
      get: () => scrollLeft,
      set: (value: number) => {
        scrollLeft = value;
      },
    });

    // Trigger ResizeObserver -> right-only overflow at scrollLeft = 0
    expect(resizeCallback).not.toBeNull();
    act(() => {
      resizeCallback?.([], {} as ResizeObserver);
    });

    const leftBtn = screen.getByTestId('workspace-tab-scroll-left') as HTMLButtonElement;
    const rightBtn = screen.getByTestId('workspace-tab-scroll-right') as HTMLButtonElement;
    expect(leftBtn.getAttribute('aria-label')).toBe('向左滚动工作区');
    expect(rightBtn.getAttribute('aria-label')).toBe('向右滚动工作区');
    expect(leftBtn.disabled).toBe(true);
    expect(rightBtn.disabled).toBe(false);
    expect(strip.getAttribute('data-overflow-left')).toBe('false');
    expect(strip.getAttribute('data-overflow-right')).toBe('true');
    expect(strip.style.maskImage).toContain('linear-gradient');
    expect(strip.style.maskImage).toContain('transparent 100%');

    // Scroll into the middle -> both edges overflow and both buttons are enabled
    scrollLeft = 180;
    fireEvent.scroll(strip);
    expect((screen.getByTestId('workspace-tab-scroll-left') as HTMLButtonElement).disabled).toBe(
      false,
    );
    expect((screen.getByTestId('workspace-tab-scroll-right') as HTMLButtonElement).disabled).toBe(
      false,
    );
    expect(strip.getAttribute('data-overflow-left')).toBe('true');
    expect(strip.getAttribute('data-overflow-right')).toBe('true');
    expect(strip.style.maskImage).toContain('transparent 0%');
    expect(strip.style.maskImage).toContain('transparent 100%');

    // Scroll to the end -> left-only overflow
    scrollLeft = 420;
    fireEvent.scroll(strip);
    expect((screen.getByTestId('workspace-tab-scroll-left') as HTMLButtonElement).disabled).toBe(
      false,
    );
    expect((screen.getByTestId('workspace-tab-scroll-right') as HTMLButtonElement).disabled).toBe(
      true,
    );
    expect(strip.getAttribute('data-overflow-left')).toBe('true');
    expect(strip.getAttribute('data-overflow-right')).toBe('false');

    // Expand container so no overflow remains -> controls and fade mask disappear
    clientWidth = 700;
    scrollLeft = 0;
    fireEvent(window, new Event('resize'));
    expect(screen.queryByTestId('workspace-tab-scroll-left')).toBeNull();
    expect(screen.queryByTestId('workspace-tab-scroll-right')).toBeNull();
    expect(strip.style.maskImage).toBe('');
    vi.unstubAllGlobals();
  });

  it('scrolls horizontally on chevron clicks, respects prefers-reduced-motion, and scrolls active tab into view on page change', () => {
    let reducedMotion = false;
    const originalMatchMedia = window.matchMedia;
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      writable: true,
      value: vi.fn((query: string) => ({
        matches: query === '(prefers-reduced-motion: reduce)' ? reducedMotion : false,
        media: query,
        onchange: null,
        addListener: () => {},
        removeListener: () => {},
        addEventListener: () => {},
        removeEventListener: () => {},
        dispatchEvent: () => false,
      })),
    });

    try {
      resetStore({
        isEditMode: false,
        pages: [[], [], [], [], []],
        pageMeta: [
          { name: '工作区一' },
          { name: '工作区二' },
          { name: '工作区三' },
          { name: '工作区四' },
          { name: '工作区五' },
        ],
        currentPage: 0,
        appearance: { ...initialLayoutState.appearance, pageSwitcherPosition: 'top' },
      });

      const { rerender } = render(<PageIndicator />);
      const strip = screen.getByTestId('workspace-tab-strip');

      let scrollLeft = 100;
      Object.defineProperty(strip, 'clientWidth', { configurable: true, get: () => 220 });
      Object.defineProperty(strip, 'scrollWidth', { configurable: true, get: () => 620 });
      Object.defineProperty(strip, 'scrollLeft', {
        configurable: true,
        get: () => scrollLeft,
        set: (value: number) => {
          scrollLeft = value;
        },
      });
      const scrollByMock = vi.fn((options?: ScrollToOptions | number) => {
        if (typeof options === 'object' && typeof options?.left === 'number') {
          scrollLeft = Math.max(0, Math.min(400, scrollLeft + options.left));
        }
      });
      strip.scrollBy = scrollByMock as typeof strip.scrollBy;

      fireEvent(window, new Event('resize'));

      // Default motion -> smooth scroll right & left
      fireEvent.click(screen.getByTestId('workspace-tab-scroll-right'));
      expect(scrollByMock).toHaveBeenLastCalledWith({
        left: expect.any(Number),
        behavior: 'smooth',
      });
      expect((scrollByMock.mock.lastCall?.[0] as ScrollToOptions).left).toBeGreaterThan(0);

      fireEvent.click(screen.getByTestId('workspace-tab-scroll-left'));
      expect(scrollByMock).toHaveBeenLastCalledWith({
        left: expect.any(Number),
        behavior: 'smooth',
      });
      expect((scrollByMock.mock.lastCall?.[0] as ScrollToOptions).left).toBeLessThan(0);

      // Reduced motion -> auto behavior on button click and active tab scrollIntoView
      reducedMotion = true;
      const tab4 = screen.getByTestId('workspace-tab-4');
      const scrollIntoViewMock = vi.fn();
      tab4.scrollIntoView = scrollIntoViewMock;

      fireEvent.click(screen.getByTestId('workspace-tab-scroll-right'));
      expect(scrollByMock).toHaveBeenLastCalledWith({
        left: expect.any(Number),
        behavior: 'auto',
      });

      useLayoutStore.getState().setCurrentPage(4);
      rerender(<PageIndicator />);
      expect(scrollIntoViewMock).toHaveBeenCalledWith({
        behavior: 'auto',
        block: 'nearest',
        inline: 'nearest',
      });
    } finally {
      Object.defineProperty(window, 'matchMedia', {
        configurable: true,
        writable: true,
        value: originalMatchMedia,
      });
    }
  });

  it('renders page-counter inline inside page-indicator at top position and below the pill at bottom position', () => {
    resetStore({
      isEditMode: false,
      pages: [[], [], []],
      pageMeta: [{ name: '主页' }, { name: '工作' }, { name: '阅读' }],
      currentPage: 0,
      appearance: { ...initialLayoutState.appearance, pageSwitcherPosition: 'top' },
    });

    const { rerender } = render(<PageIndicator />);
    const topNav = screen.getByTestId('page-indicator');
    const topCounter = screen.getByTestId('page-counter');
    expect(topNav.contains(topCounter)).toBe(true);
    expect(topCounter.className).toContain('shrink-0');
    expect(topCounter.className).toContain('tabular-nums');
    expect(topCounter.textContent).toBe('1 / 3');

    fireEvent.click(screen.getByTestId('workspace-tab-2'));
    expect(screen.getByTestId('page-counter').textContent).toBe('3 / 3');

    // Switch to bottom -> counter moves below page-indicator with mt-1.5
    useLayoutStore.getState().setAppearance({ pageSwitcherPosition: 'bottom' });
    rerender(<PageIndicator />);
    const bottomNav = screen.getByTestId('page-indicator');
    const bottomCounter = screen.getByTestId('page-counter');
    expect(bottomNav.contains(bottomCounter)).toBe(false);
    expect(bottomCounter.className).toContain('mt-1.5');
    expect(bottomCounter.style.color).toBe('var(--fg-muted)');
  });
});
