// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen } from '@testing-library/react';
import { useAnimatedPresence } from './useAnimatedPresence';

function mockMatchMedia(matches: boolean) {
  const listeners = new Set<() => void>();
  let currentMatches = matches;

  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    configurable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      get matches() {
        return query === '(prefers-reduced-motion: reduce)' ? currentMatches : false;
      },
      media: query,
      onchange: null,
      addEventListener: (_event: string, listener: () => void) => {
        listeners.add(listener);
      },
      removeEventListener: (_event: string, listener: () => void) => {
        listeners.delete(listener);
      },
      addListener: (listener: () => void) => {
        listeners.add(listener);
      },
      removeListener: (listener: () => void) => {
        listeners.delete(listener);
      },
      dispatchEvent: vi.fn(),
    })),
  });

  return {
    setMatches(next: boolean) {
      currentMatches = next;
      listeners.forEach((listener) => listener());
    },
  };
}

function Harness({ open, durationMs = 200 }: { open: boolean; durationMs?: number }) {
  const { shouldRender, isVisible, reducedMotion } = useAnimatedPresence(open, durationMs);
  if (!shouldRender) {
    return null;
  }
  return (
    <div
      data-testid="presence-node"
      data-visible={String(isVisible)}
      data-reduced-motion={String(reducedMotion)}
    />
  );
}

describe('useAnimatedPresence', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    mockMatchMedia(false);
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('stays unmounted when initially closed and transitions to visible after animation frames on open', () => {
    const { rerender } = render(<Harness open={false} />);
    expect(screen.queryByTestId('presence-node')).toBeNull();

    rerender(<Harness open={true} />);
    const node = screen.getByTestId('presence-node');
    expect(node.getAttribute('data-visible')).toBe('false');

    act(() => {
      vi.advanceTimersByTime(40);
    });
    expect(screen.getByTestId('presence-node').getAttribute('data-visible')).toBe('true');
  });

  it('delays unmount until durationMs elapses on close', () => {
    const { rerender } = render(<Harness open={true} durationMs={180} />);
    act(() => {
      vi.advanceTimersByTime(40);
    });
    expect(screen.getByTestId('presence-node').getAttribute('data-visible')).toBe('true');

    rerender(<Harness open={false} durationMs={180} />);
    const exitingNode = screen.getByTestId('presence-node');
    expect(exitingNode.getAttribute('data-visible')).toBe('false');

    act(() => {
      vi.advanceTimersByTime(179);
    });
    expect(screen.getByTestId('presence-node')).toBeTruthy();

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(screen.queryByTestId('presence-node')).toBeNull();
  });

  it('cancels pending unmount when re-opened before exit completes', () => {
    const { rerender } = render(<Harness open={true} durationMs={200} />);
    act(() => {
      vi.advanceTimersByTime(40);
    });

    rerender(<Harness open={false} durationMs={200} />);
    act(() => {
      vi.advanceTimersByTime(100);
    });
    expect(screen.getByTestId('presence-node').getAttribute('data-visible')).toBe('false');

    rerender(<Harness open={true} durationMs={200} />);
    act(() => {
      vi.advanceTimersByTime(250);
    });
    const node = screen.getByTestId('presence-node');
    expect(node).toBeTruthy();
    expect(node.getAttribute('data-visible')).toBe('true');
  });

  it('mounts and unmounts immediately when prefers-reduced-motion is enabled', () => {
    mockMatchMedia(true);
    const { rerender } = render(<Harness open={false} durationMs={240} />);
    expect(screen.queryByTestId('presence-node')).toBeNull();

    rerender(<Harness open={true} durationMs={240} />);
    const node = screen.getByTestId('presence-node');
    expect(node.getAttribute('data-visible')).toBe('true');
    expect(node.getAttribute('data-reduced-motion')).toBe('true');

    rerender(<Harness open={false} durationMs={240} />);
    expect(screen.queryByTestId('presence-node')).toBeNull();
  });
});
