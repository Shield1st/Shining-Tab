// @vitest-environment jsdom
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render } from '@testing-library/react';
import { useLayoutStore } from './store/layoutStore';
import { useToastStore } from './store/toastStore';
import { useWallpaperRuntime } from './wallpaper/runtime';
import storage, { flushPending } from './utils/storage';

vi.mock('framer-motion', () => ({
  AnimatePresence: ({ children }: { children?: ReactNode }) => <>{children}</>,
  motion: {
    div: ({ children, className }: { children?: ReactNode; className?: string }) => (
      <div className={className}>{children}</div>
    ),
  },
  useReducedMotion: () => true,
}));

import App from './App';

const initialLayoutState = useLayoutStore.getState();

describe('App storage write error toast notification', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-30T08:00:00Z'));
    useLayoutStore.setState({ ...initialLayoutState, hasHydrated: true }, true);
    useToastStore.setState({ toasts: [] });
    vi.spyOn(useWallpaperRuntime.getState(), 'init').mockResolvedValue(undefined);
  });

  afterEach(async () => {
    cleanup();
    await flushPending().catch(() => undefined);
    useToastStore.setState({ toasts: [] });
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('shows a throttled Simplified Chinese error toast when background storage writes fail', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const setItemSpy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('Quota exceeded', 'QuotaExceededError');
    });

    render(<App />);

    // First failure triggers an error toast.
    await act(async () => {
      await storage.setItem('shining-layout-storage', JSON.stringify({ seq: 1 }));
      await flushPending().catch(() => undefined);
    });

    const toastsAfterFirst = useToastStore.getState().toasts;
    expect(toastsAfterFirst).toHaveLength(1);
    expect(toastsAfterFirst[0].tone).toBe('error');
    expect(toastsAfterFirst[0].message).toBe('保存更改失败，请检查浏览器存储空间后重试');

    // Immediate repeated failure within throttle window does not spam another toast.
    vi.advanceTimersByTime(1000);
    await act(async () => {
      await storage.setItem('shining-layout-storage', JSON.stringify({ seq: 2 }));
      await flushPending().catch(() => undefined);
    });
    expect(useToastStore.getState().toasts).toHaveLength(1);

    // After the throttle window elapses, a new failure shows a fresh toast.
    vi.advanceTimersByTime(5000);
    await act(async () => {
      await storage.setItem('shining-layout-storage', JSON.stringify({ seq: 3 }));
      await flushPending().catch(() => undefined);
    });
    const toastsAfterThrottle = useToastStore.getState().toasts;
    expect(toastsAfterThrottle).toHaveLength(1);
    expect(toastsAfterThrottle[0].tone).toBe('error');

    setItemSpy.mockRestore();
    warnSpy.mockRestore();
  });
});
