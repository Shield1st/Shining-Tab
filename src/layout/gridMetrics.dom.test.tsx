// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render } from '@testing-library/react';
import { useLayoutStore } from '../store/layoutStore';
import { computeGridMetrics, useGridMetrics, type GridMetrics } from './gridMetrics';

function MetricsConsumer({ onMetrics }: { onMetrics: (metrics: GridMetrics) => void }) {
  const metrics = useGridMetrics();
  onMetrics(metrics);
  return null;
}

describe('useGridMetrics singleton resize subscription', () => {
  const originalInnerWidth = window.innerWidth;
  const originalInnerHeight = window.innerHeight;

  beforeEach(() => {
    useLayoutStore.setState((state) => ({
      appearance: { ...state.appearance, iconSize: 'md' },
    }));
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1920 });
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 1080 });
  });

  afterEach(() => {
    cleanup();
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: originalInnerWidth });
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: originalInnerHeight });
    vi.restoreAllMocks();
  });

  it('registers a single window resize listener across four mounted consumers and cleans it up on unmount', () => {
    const addSpy = vi.spyOn(window, 'addEventListener');
    const removeSpy = vi.spyOn(window, 'removeEventListener');

    const rafCallbacks: FrameRequestCallback[] = [];
    const rafSpy = vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      rafCallbacks.push(cb);
      return rafCallbacks.length;
    });
    const cancelRafSpy = vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {});

    const received: Array<GridMetrics | null> = [null, null, null, null];

    const c1 = render(<MetricsConsumer onMetrics={(m) => (received[0] = m)} />);
    const c2 = render(<MetricsConsumer onMetrics={(m) => (received[1] = m)} />);
    const c3 = render(<MetricsConsumer onMetrics={(m) => (received[2] = m)} />);
    const c4 = render(<MetricsConsumer onMetrics={(m) => (received[3] = m)} />);

    const resizeAdds = addSpy.mock.calls.filter(([type]) => type === 'resize');
    expect(resizeAdds).toHaveLength(1);

    const expected1920 = computeGridMetrics(1920, 1080, 'md');
    for (const metrics of received) {
      expect(metrics).toEqual(expected1920);
    }

    // Multiple rapid resize events within a single frame schedule only one rAF
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1280 });
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 720 });
    window.dispatchEvent(new Event('resize'));
    window.dispatchEvent(new Event('resize'));
    window.dispatchEvent(new Event('resize'));

    expect(rafSpy).toHaveBeenCalledTimes(1);

    act(() => {
      const cb = rafCallbacks.shift();
      cb?.(16);
    });

    const expected1280 = computeGridMetrics(1280, 720, 'md');
    for (const metrics of received) {
      expect(metrics).toEqual(expected1280);
    }

    // Unmounting 3 of 4 keeps the resize listener attached
    c1.unmount();
    c2.unmount();
    c3.unmount();
    expect(removeSpy.mock.calls.filter(([type]) => type === 'resize')).toHaveLength(0);

    // Queue a pending rAF before final unmount to verify cancelAnimationFrame cleanup
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1440 });
    window.dispatchEvent(new Event('resize'));
    expect(rafSpy).toHaveBeenCalledTimes(2);

    c4.unmount();
    expect(removeSpy.mock.calls.filter(([type]) => type === 'resize')).toHaveLength(1);
    expect(cancelRafSpy).toHaveBeenCalledTimes(1);
  });
});
