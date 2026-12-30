// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import {
  ZEN_CHROME_IDLE_MS,
  resetZenChromeVisibilityForTests,
  useZenChromeVisibility,
} from './useZenChromeVisibility';

function ZenChromeHarness({
  isZenMode,
  pinA = false,
  pinB = false,
}: {
  isZenMode: boolean;
  pinA?: boolean;
  pinB?: boolean;
}) {
  const visibleA = useZenChromeVisibility(isZenMode, { pinned: pinA });
  const visibleB = useZenChromeVisibility(isZenMode, { pinned: pinB });
  return (
    <div>
      <div data-testid="chrome-a" data-visible={String(visibleA)} />
      <div data-testid="chrome-b" data-visible={String(visibleB)} />
    </div>
  );
}

describe('useZenChromeVisibility', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    resetZenChromeVisibilityForTests();
  });

  afterEach(() => {
    cleanup();
    resetZenChromeVisibilityForTests();
    vi.useRealTimers();
  });

  it('reveals chrome immediately on entering Zen mode, fades after 2.5s idle, and wakes on pointermove/pointerdown', () => {
    const { rerender } = render(<ZenChromeHarness isZenMode={false} />);
    expect(screen.getByTestId('chrome-a').dataset.visible).toBe('true');

    // Enter Zen mode -> entry reveal is visible for 2.5s
    rerender(<ZenChromeHarness isZenMode={true} />);
    expect(screen.getByTestId('chrome-a').dataset.visible).toBe('true');
    expect(screen.getByTestId('chrome-b').dataset.visible).toBe('true');

    act(() => {
      vi.advanceTimersByTime(ZEN_CHROME_IDLE_MS - 1);
    });
    expect(screen.getByTestId('chrome-a').dataset.visible).toBe('true');
    expect(screen.getByTestId('chrome-b').dataset.visible).toBe('true');

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(screen.getByTestId('chrome-a').dataset.visible).toBe('false');
    expect(screen.getByTestId('chrome-b').dataset.visible).toBe('false');

    // Viewport pointermove wakes both controls and resets the 2.5s timer
    act(() => {
      fireEvent.pointerMove(window);
    });
    expect(screen.getByTestId('chrome-a').dataset.visible).toBe('true');
    expect(screen.getByTestId('chrome-b').dataset.visible).toBe('true');

    act(() => {
      vi.advanceTimersByTime(1500);
      fireEvent.pointerDown(window);
    });
    act(() => {
      vi.advanceTimersByTime(1500);
    });
    // Only 1.5s elapsed since pointerdown -> still visible
    expect(screen.getByTestId('chrome-a').dataset.visible).toBe('true');

    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(screen.getByTestId('chrome-a').dataset.visible).toBe('false');
    expect(screen.getByTestId('chrome-b').dataset.visible).toBe('false');
  });

  it('keeps both controls pinned while any consumer is pinned and fades 2.5s after unpinning', () => {
    const { rerender } = render(<ZenChromeHarness isZenMode={true} pinA={false} pinB={false} />);

    // Let initial entry reveal expire
    act(() => {
      vi.advanceTimersByTime(ZEN_CHROME_IDLE_MS);
    });
    expect(screen.getByTestId('chrome-a').dataset.visible).toBe('false');
    expect(screen.getByTestId('chrome-b').dataset.visible).toBe('false');

    // Pinning one control wakes and pins both
    rerender(<ZenChromeHarness isZenMode={true} pinA={true} pinB={false} />);
    expect(screen.getByTestId('chrome-a').dataset.visible).toBe('true');
    expect(screen.getByTestId('chrome-b').dataset.visible).toBe('true');

    act(() => {
      vi.advanceTimersByTime(ZEN_CHROME_IDLE_MS * 3);
    });
    expect(screen.getByTestId('chrome-a').dataset.visible).toBe('true');
    expect(screen.getByTestId('chrome-b').dataset.visible).toBe('true');

    // Unpinning starts a fresh 2.5s idle timer
    rerender(<ZenChromeHarness isZenMode={true} pinA={false} pinB={false} />);
    act(() => {
      vi.advanceTimersByTime(ZEN_CHROME_IDLE_MS - 1);
    });
    expect(screen.getByTestId('chrome-a').dataset.visible).toBe('true');

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(screen.getByTestId('chrome-a').dataset.visible).toBe('false');
    expect(screen.getByTestId('chrome-b').dataset.visible).toBe('false');
  });
});
