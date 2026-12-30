import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { toast, useToastStore } from './toastStore';

function clearToasts() {
  useToastStore.getState().toasts.forEach((item) => useToastStore.getState().remove(item.id));
}

beforeEach(() => {
  vi.useFakeTimers();
  clearToasts();
});

afterEach(() => {
  clearToasts();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('toastStore (jsdom)', () => {
  it('defaults tone to info and supports explicit error tone via options or string shorthand', () => {
    useToastStore.getState().push('默认提示');
    useToastStore.getState().push('字符串错误', 'error');
    toast('对象错误', { tone: 'error' });

    expect(useToastStore.getState().toasts.map(({ message, tone }) => ({ message, tone }))).toEqual([
      { message: '默认提示', tone: 'info' },
      { message: '字符串错误', tone: 'error' },
      { message: '对象错误', tone: 'error' },
    ]);
  });

  it('auto-dismisses standard toasts after 3000ms', () => {
    useToastStore.getState().push('三秒后消失');

    expect(useToastStore.getState().toasts).toHaveLength(1);
    vi.advanceTimersByTime(2999);
    expect(useToastStore.getState().toasts).toHaveLength(1);

    vi.advanceTimersByTime(1);
    expect(useToastStore.getState().toasts).toHaveLength(0);
  });

  it('enforces a FIFO cap of 3 toasts and cancels evicted toast timers', () => {
    const clearTimeoutSpy = vi.spyOn(globalThis, 'clearTimeout');

    useToastStore.getState().push('T1');
    vi.advanceTimersByTime(1000);
    useToastStore.getState().push('T2');
    vi.advanceTimersByTime(1000);
    useToastStore.getState().push('T3');

    expect(useToastStore.getState().toasts.map((item) => item.message)).toEqual(['T1', 'T2', 'T3']);
    expect(vi.getTimerCount()).toBe(3);

    useToastStore.getState().push('T4');
    expect(useToastStore.getState().toasts.map((item) => item.message)).toEqual(['T2', 'T3', 'T4']);
    expect(clearTimeoutSpy).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(3);

    // T2 was pushed at t=1000ms, so at t=4000ms (+2000ms from now) T2 expires while T3 and T4 stay.
    vi.advanceTimersByTime(2000);
    expect(useToastStore.getState().toasts.map((item) => item.message)).toEqual(['T3', 'T4']);
  });

  it('removes a toast immediately via manual remove() and clears its scheduled timer', () => {
    const clearTimeoutSpy = vi.spyOn(globalThis, 'clearTimeout');
    const firstId = useToastStore.getState().push('第一条');
    const secondId = useToastStore.getState().push('第二条');

    expect(vi.getTimerCount()).toBe(2);

    useToastStore.getState().remove(firstId);

    expect(clearTimeoutSpy).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(1);
    expect(useToastStore.getState().toasts.map((item) => item.id)).toEqual([secondId]);

    // Advancing past 3000ms cleanly dismisses the remaining toast without errors.
    vi.advanceTimersByTime(3000);
    expect(useToastStore.getState().toasts).toEqual([]);
  });
});
