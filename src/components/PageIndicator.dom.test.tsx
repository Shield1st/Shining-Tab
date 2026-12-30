// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MAX_PAGES, useLayoutStore, type LayoutItem } from '../store/layoutStore';
import { PageIndicator } from './PageIndicator';

const initialLayoutState = useLayoutStore.getState();

const PINNED_CLOCK: LayoutItem = {
  i: 'clock-1',
  x: 0,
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
  useLayoutStore.setState(
    {
      ...initialLayoutState,
      hasHydrated: true,
      isEditMode: false,
      isZenMode: false,
      isDeletePageDialogOpen: false,
      currentPage: 0,
      pages: [[PINNED_CLOCK]],
      ...overrides,
    },
    true,
  );
}

describe('PageIndicator', () => {
  beforeEach(() => {
    localStorage.clear();
    resetStore();
  });

  afterEach(() => {
    cleanup();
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

  it('returns null when only one page exists outside edit mode', () => {
    resetStore({
      isZenMode: false,
      isEditMode: false,
      pages: [[PINNED_CLOCK]],
    });

    const { container } = render(<PageIndicator />);
    expect(container.firstChild).toBeNull();
  });

  it('renders edit controls without page dots when single-page layout is in edit mode', () => {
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
    expect(container.querySelectorAll('button:not([title])')).toHaveLength(0);
  });

  it('updates currentPage in useLayoutStore when clicking page dots', () => {
    resetStore({
      isEditMode: false,
      currentPage: 0,
      pages: [
        [PINNED_CLOCK],
        [makeShortcut('sc-2', 'Page 2')],
        [makeShortcut('sc-3', 'Page 3')],
      ],
    });

    const { container } = render(<PageIndicator />);
    expect(screen.getByText('1 / 3')).toBeTruthy();

    const dots = container.querySelectorAll<HTMLButtonElement>('button:not([title])');
    expect(dots).toHaveLength(3);

    fireEvent.click(dots[2]);
    expect(useLayoutStore.getState().currentPage).toBe(2);
    expect(screen.getByText('3 / 3')).toBeTruthy();

    fireEvent.click(dots[1]);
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
    fireEvent.click(screen.getByText(`${MAX_PAGES} / ${MAX_PAGES}`).parentElement!.querySelectorAll('button:not([title])')[0]);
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
});
