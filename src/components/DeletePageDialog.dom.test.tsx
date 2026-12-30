// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useLayoutStore } from '../store/layoutStore';
import { useToastStore } from '../store/toastStore';
import { DeletePageDialog } from './DeletePageDialog';

const initialLayoutState = useLayoutStore.getState();

function resetStores() {
  useToastStore.getState().toasts.forEach((item) => useToastStore.getState().remove(item.id));
  useToastStore.setState({ toasts: [] });
  useLayoutStore.setState(
    {
      ...initialLayoutState,
      hasHydrated: true,
      isDeletePageDialogOpen: false,
      currentPage: 1,
      pages: [
        [{ i: 'clock-1', x: 0, y: 0, w: 2, h: 2, type: 'clock', pinned: true }],
        [{ i: 'shortcut-p2', x: 1, y: 1, w: 1, h: 1, type: 'shortcut', data: { title: 'P2' } }],
        [{ i: 'shortcut-p3', x: 2, y: 1, w: 1, h: 1, type: 'shortcut', data: { title: 'P3' } }],
      ],
    },
    true,
  );
  localStorage.clear();
}

describe('DeletePageDialog', () => {
  beforeEach(() => {
    resetStores();
  });

  afterEach(() => {
    cleanup();
    resetStores();
    vi.restoreAllMocks();
  });

  it('renders nothing when closed', () => {
    render(<DeletePageDialog />);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('renders confirmation prompt, warnings, and action buttons when open', () => {
    useLayoutStore.setState({ isDeletePageDialogOpen: true });

    render(<DeletePageDialog />);

    const dialog = screen.getByRole('dialog', { name: '删除页面' });
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    const panel = dialog.querySelector('[data-glass-modal-panel]') as HTMLElement;
    expect(panel).toBeTruthy();
    expect(panel.className).toContain('bg-[var(--glass-bg-elevated)]');
    expect(panel.className).toContain('border-[var(--glass-border)]');
    expect(panel.className).toContain('backdrop-blur-[length:var(--glass-blur)]');
    expect(panel.className).toContain('rounded-[min(var(--widget-radius),24px)]');
    expect(screen.getByText('删除「第 2 页」后，该页面上的所有组件都将被永久删除。')).toBeTruthy();
    expect(screen.getByText('此操作无法撤销。')).toBeTruthy();
    expect(screen.getByRole('button', { name: '取消' })).toBeTruthy();
    expect(screen.getByRole('button', { name: '删除' })).toBeTruthy();
    const closeButton = screen.getByRole('button', { name: '关闭' }) as HTMLButtonElement;
    expect(closeButton.type).toBe('button');
    expect(closeButton.getAttribute('title')).toBe('关闭');
  });

  it('displays custom workspace name and icon when deleting a named page', () => {
    useLayoutStore.setState({
      isDeletePageDialogOpen: true,
      currentPage: 1,
      pageMeta: [
        { name: '主页' },
        { name: '工作', icon: { type: 'lucide', name: 'briefcase' } },
        { name: '' },
      ],
    });

    render(<DeletePageDialog />);

    expect(screen.getByText('删除「工作」后，该页面上的所有组件都将被永久删除。')).toBeTruthy();
    const identity = screen.getByTestId('delete-page-identity');
    expect(identity.textContent).toContain('工作');
    expect(identity.querySelector('[data-workspace-icon="lucide:briefcase"]')).toBeTruthy();
  });

  it('closes without deleting the page when cancelled via 取消 button, header close button, or backdrop', () => {
    useLayoutStore.setState({ isDeletePageDialogOpen: true, currentPage: 1 });

    const { container, rerender } = render(<DeletePageDialog />);

    // 1. Cancel button
    fireEvent.click(screen.getByRole('button', { name: '取消' }));
    expect(useLayoutStore.getState().isDeletePageDialogOpen).toBe(false);
    expect(useLayoutStore.getState().pages).toHaveLength(3);

    // 2. Header close (X) button
    useLayoutStore.setState({ isDeletePageDialogOpen: true });
    rerender(<DeletePageDialog />);
    const closeButton = container.querySelector('h3')?.parentElement?.querySelector('button');
    expect(closeButton).not.toBeNull();
    fireEvent.click(closeButton!);
    expect(useLayoutStore.getState().isDeletePageDialogOpen).toBe(false);
    expect(useLayoutStore.getState().pages).toHaveLength(3);

    // 3. Backdrop click
    useLayoutStore.setState({ isDeletePageDialogOpen: true });
    rerender(<DeletePageDialog />);
    const backdrop = container.firstElementChild as HTMLElement;
    fireEvent.click(backdrop);
    expect(useLayoutStore.getState().isDeletePageDialogOpen).toBe(false);
    expect(useLayoutStore.getState().pages).toHaveLength(3);
  });

  it('deletes the active non-first page and closes the dialog on confirm', () => {
    useLayoutStore.setState({ isDeletePageDialogOpen: true, currentPage: 1 });

    render(<DeletePageDialog />);

    fireEvent.click(screen.getByRole('button', { name: '删除' }));

    const state = useLayoutStore.getState();
    expect(state.isDeletePageDialogOpen).toBe(false);
    expect(state.pages).toHaveLength(2);
    expect(state.pages[1][0].i).toBe('shortcut-p3');
    expect(state.currentPage).toBe(1);
  });

  it('does not delete page 0 when confirm is clicked on the first page', () => {
    useLayoutStore.setState({ isDeletePageDialogOpen: true, currentPage: 0 });

    render(<DeletePageDialog />);

    fireEvent.click(screen.getByRole('button', { name: '删除' }));

    const state = useLayoutStore.getState();
    expect(state.pages).toHaveLength(3);
    expect(state.pages[0][0].i).toBe('clock-1');
    expect(state.currentPage).toBe(0);
  });
});
