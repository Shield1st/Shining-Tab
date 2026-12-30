import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { toast, useToastStore } from './toastStore';

beforeEach(() => {
  vi.useFakeTimers();
  useToastStore.getState().toasts.forEach((item) => useToastStore.getState().remove(item.id));
});

afterEach(() => {
  useToastStore.getState().toasts.forEach((item) => useToastStore.getState().remove(item.id));
  vi.useRealTimers();
});

describe('toastStore', () => {
  it('auto-dismisses plain toasts after 3000ms', () => {
    toast('已保存');
    expect(useToastStore.getState().toasts).toHaveLength(1);
    expect(useToastStore.getState().toasts[0]).toMatchObject({
      message: '已保存',
      tone: 'info',
    });

    vi.advanceTimersByTime(2999);
    expect(useToastStore.getState().toasts).toHaveLength(1);

    vi.advanceTimersByTime(1);
    expect(useToastStore.getState().toasts).toHaveLength(0);
  });

  it('uses 6000ms default duration for actionable toasts and supports custom durationMs', () => {
    const onAction = vi.fn();
    toast('已删除「时钟」', { actionLabel: '撤销', onAction });

    expect(useToastStore.getState().toasts).toHaveLength(1);
    expect(useToastStore.getState().toasts[0]).toMatchObject({
      message: '已删除「时钟」',
      actionLabel: '撤销',
      onAction,
    });

    vi.advanceTimersByTime(5999);
    expect(useToastStore.getState().toasts).toHaveLength(1);

    vi.advanceTimersByTime(1);
    expect(useToastStore.getState().toasts).toHaveLength(0);

    toast('自定义时长', { durationMs: 1200 });
    vi.advanceTimersByTime(1199);
    expect(useToastStore.getState().toasts).toHaveLength(1);
    vi.advanceTimersByTime(1);
    expect(useToastStore.getState().toasts).toHaveLength(0);
  });

  it('clears pending timer when remove() is called early', () => {
    const clearTimeoutSpy = vi.spyOn(globalThis, 'clearTimeout');
    const id = toast('已删除「搜索栏」', { actionLabel: '撤销', onAction: vi.fn() });

    expect(vi.getTimerCount()).toBe(1);

    useToastStore.getState().remove(id);
    expect(clearTimeoutSpy).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
    expect(useToastStore.getState().toasts).toHaveLength(0);

    clearTimeoutSpy.mockRestore();
  });

  it('evicts oldest toasts beyond MAX_TOASTS and clears their timers', () => {
    const clearTimeoutSpy = vi.spyOn(globalThis, 'clearTimeout');
    toast('第一条');
    toast('第二条');
    toast('第三条');
    expect(vi.getTimerCount()).toBe(3);

    toast('第四条');
    expect(useToastStore.getState().toasts.map((item) => item.message)).toEqual([
      '第二条',
      '第三条',
      '第四条',
    ]);
    expect(clearTimeoutSpy).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(3);

    clearTimeoutSpy.mockRestore();
  });
});
