// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { Toaster } from './Toaster';
import { toast, useToastStore } from '../store/toastStore';

beforeEach(() => {
  vi.useFakeTimers();
  useToastStore.getState().toasts.forEach((item) => useToastStore.getState().remove(item.id));
});

afterEach(() => {
  cleanup();
  useToastStore.getState().toasts.forEach((item) => useToastStore.getState().remove(item.id));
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
});
