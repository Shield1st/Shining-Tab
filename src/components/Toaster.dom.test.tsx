// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useLayoutStore } from '../store/layoutStore';
import { Toaster } from './Toaster';
import { toast, useToastStore } from '../store/toastStore';

const initialLayoutState = useLayoutStore.getState();

beforeEach(() => {
  vi.useFakeTimers();
  useToastStore.getState().toasts.forEach((item) => useToastStore.getState().remove(item.id));
  useLayoutStore.setState(
    {
      ...initialLayoutState,
      isEditMode: false,
      isZenMode: false,
      pages: [[]],
      pageMeta: [{ name: '' }],
      appearance: { ...initialLayoutState.appearance, pageSwitcherPosition: 'bottom' },
    },
    true,
  );
});

afterEach(() => {
  cleanup();
  useToastStore.getState().toasts.forEach((item) => useToastStore.getState().remove(item.id));
  useLayoutStore.setState(initialLayoutState, true);
  vi.useRealTimers();
});

describe('Toaster', () => {
  it('renders plain toasts without an action button', () => {
    toast('已保存');
    render(<Toaster />);

    expect(screen.getByText('已保存')).toBeTruthy();
    expect(screen.queryByTestId('toast-action')).toBeNull();
  });

  it('renders an action button that runs onAction and removes the toast on click', () => {
    const onAction = vi.fn();
    toast('已删除「时钟」', { actionLabel: '撤销', onAction });
    render(<Toaster />);

    const button = screen.getByTestId('toast-action');
    expect(button.textContent).toBe('撤销');

    fireEvent.click(button);

    expect(onAction).toHaveBeenCalledTimes(1);
    expect(useToastStore.getState().toasts).toHaveLength(0);
    expect(screen.queryByTestId('toaster')).toBeNull();
  });

  it('uses bottom-6 when bottom PageIndicator is hidden and bottom-28 when visible', () => {
    toast('已保存');
    const { rerender } = render(<Toaster />);

    expect(screen.getByTestId('toaster').className).toContain('bottom-6');
    expect(screen.getByTestId('toaster').className).not.toContain('bottom-28');

    // Multiple pages show PageIndicator at the bottom
    useLayoutStore.setState({ pages: [[], []], pageMeta: [{ name: '' }, { name: '' }] });
    rerender(<Toaster />);
    expect(screen.getByTestId('toaster').className).toContain('bottom-28');

    // Moving PageIndicator to the top frees the bottom area
    useLayoutStore.setState({
      appearance: { ...useLayoutStore.getState().appearance, pageSwitcherPosition: 'top' },
    });
    rerender(<Toaster />);
    expect(screen.getByTestId('toaster').className).toContain('bottom-6');

    // Edit mode with bottom PageIndicator shifts toast up
    useLayoutStore.setState({
      pages: [[]],
      pageMeta: [{ name: '' }],
      isEditMode: true,
      appearance: { ...useLayoutStore.getState().appearance, pageSwitcherPosition: 'bottom' },
    });
    rerender(<Toaster />);
    expect(screen.getByTestId('toaster').className).toContain('bottom-28');

    // Zen mode hides PageIndicator
    useLayoutStore.setState({ isZenMode: true });
    rerender(<Toaster />);
    expect(screen.getByTestId('toaster').className).toContain('bottom-6');
  });
});
