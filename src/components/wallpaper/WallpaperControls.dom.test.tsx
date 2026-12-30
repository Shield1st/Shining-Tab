// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useLayoutStore } from '../../store/layoutStore';
import { Z_INDEX, resetOverlayStackForTests } from '../../utils/overlayGuard';
import { useWallpaperRuntime } from '../../wallpaper/runtime';
import type { WallpaperMeta } from '../../wallpaper/types';
import {
  ZEN_CHROME_IDLE_MS,
  resetZenChromeVisibilityForTests,
} from '../../hooks/useZenChromeVisibility';
import { WallpaperControls } from './WallpaperControls';

const initialLayoutState = useLayoutStore.getState();

const sampleMeta: WallpaperMeta = {
  id: 'bing:20261116',
  origin: 'bing',
  sourceKey: 'bing:zh-cn',
  title: '雪山清晨',
  addedAt: 1,
  lastShownAt: 1,
  favorite: false,
  banned: false,
  hasBlob: true,
  avgColor: '#334455',
};

describe('WallpaperControls', () => {
  beforeEach(() => {
    resetOverlayStackForTests();
    resetZenChromeVisibilityForTests();
    useLayoutStore.setState(
      {
        ...initialLayoutState,
        isEditMode: false,
        wallpaper: {
          ...initialLayoutState.wallpaper,
          source: 'bing',
          paused: false,
        },
      },
      true,
    );
    useWallpaperRuntime.setState({
      current: sampleMeta,
      status: 'ready',
      error: null,
      busy: false,
      canGoBack: true,
      next: vi.fn().mockResolvedValue(undefined),
      previous: vi.fn().mockResolvedValue(undefined),
      togglePaused: vi.fn().mockResolvedValue(undefined),
      toggleFavorite: vi.fn().mockResolvedValue(undefined),
      dislikeCurrent: vi.fn().mockResolvedValue(undefined),
      downloadOriginal: vi.fn().mockResolvedValue(undefined),
      refillSource: vi.fn().mockResolvedValue(undefined),
    });
  });

  afterEach(() => {
    cleanup();
    resetOverlayStackForTests();
    resetZenChromeVisibilityForTests();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('reveals idle controls on keyboard focus (focus-visible)', () => {
    render(<WallpaperControls />);

    const info = screen.getByTestId('wallpaper-info');
    const prevButton = screen.getByTitle('上一张');
    const nextButton = screen.getByTitle('下一张');
    const lockButton = screen.getByTestId('wallpaper-lock');
    const favButton = screen.getByTitle('收藏');
    const moreButton = screen.getByTitle('更多');

    for (const el of [info, prevButton, nextButton, lockButton, favButton, moreButton]) {
      expect(el.className).toContain('group-has-[:focus-visible]:opacity-100');
    }
  });

  it('applies light and dark glass menu classes and closes on Escape and outside click', () => {
    render(
      <div>
        <div data-testid="outside">outside</div>
        <WallpaperControls />
      </div>,
    );

    const bar = screen.getByTestId('wallpaper-controls');
    expect(bar.style.zIndex).toBe(String(Z_INDEX.fixedChrome));
    expect(bar.className).not.toContain('z-50');

    const moreButton = screen.getByTitle('更多');
    fireEvent.click(moreButton);

    const downloadItem = screen.getByRole('button', { name: '下载原图' });
    const dislikeItem = screen.getByRole('button', { name: '不喜欢这张' });
    const settingsItem = screen.getByRole('button', { name: '壁纸设置…' });
    const menu = screen.getByTestId('wallpaper-controls-menu');
    expect(menu).toBe(downloadItem.parentElement);
    expect(menu.parentElement).toBe(document.body);
    expect(bar.contains(menu)).toBe(false);
    expect(menu.getAttribute('data-overlay-layer')).toBe('wallpaper-controls-menu');
    expect(menu.style.zIndex).toBe(String(Z_INDEX.popover));
    expect(menu.getAttribute('role')).toBe('menu');
    expect(menu.className).toContain('border-[var(--glass-border)]');
    expect(menu.className).toContain('bg-[var(--glass-bg-elevated)]');
    expect(menu.className).toContain('backdrop-blur-[length:var(--glass-blur)]');
    expect(menu.className).toContain('text-zinc-700');
    expect(menu.className).toContain('dark:text-zinc-100');
    expect(menu.className).not.toContain('bg-white/85');
    expect(menu.className).not.toContain('dark:bg-zinc-900/80');

    for (const item of [downloadItem, dislikeItem, settingsItem]) {
      expect(item.className).toContain('hover:bg-black/5');
      expect(item.className).toContain('dark:hover:bg-white/10');
    }

    // Escape closes the menu.
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('button', { name: '下载原图' })).toBeNull();

    // Reopen and close via outside mousedown.
    fireEvent.click(moreButton);
    expect(screen.getByRole('button', { name: '下载原图' })).toBeTruthy();
    fireEvent.mouseDown(screen.getByTestId('outside'));
    expect(screen.queryByRole('button', { name: '下载原图' })).toBeNull();
  });

  it('renders error retry button and switches to loading copy when status becomes loading', () => {
    const refillSource = vi.fn().mockImplementation(async () => {
      useWallpaperRuntime.setState({ status: 'loading', error: null });
    });
    useWallpaperRuntime.setState({
      current: null,
      status: 'error',
      error: '网络不可用',
      refillSource,
    });

    render(<WallpaperControls />);
    expect(screen.getByText('壁纸获取失败')).toBeTruthy();

    fireEvent.click(screen.getByTestId('wallpaper-retry'));
    expect(refillSource).toHaveBeenCalledTimes(1);
    expect(screen.getByText('壁纸下载中…')).toBeTruthy();
  });

  it('disables the retry button while a refill is already in flight', () => {
    const refillSource = vi.fn().mockResolvedValue(undefined);
    useWallpaperRuntime.setState({
      current: null,
      status: 'error',
      error: '网络不可用',
      refilling: { 'bing:zh-cn': 1 },
      refillSource,
    });

    render(<WallpaperControls />);
    const retryButton = screen.getByTestId('wallpaper-retry') as HTMLButtonElement;
    expect(retryButton.disabled).toBe(true);

    fireEvent.click(retryButton);
    expect(refillSource).not.toHaveBeenCalled();
  });

  it('reveals on Zen entry, fades to opacity-0 after 2.5s idle, wakes on pointer activity, and stays pinned on hover or open menu', () => {
    vi.useFakeTimers();
    useLayoutStore.setState({ isZenMode: true });
    render(<WallpaperControls />);

    const bar = screen.getByTestId('wallpaper-controls');
    // Entry reveal
    expect(bar.className).toContain('opacity-100');
    expect(bar.className).toContain('hover:opacity-100');
    expect(bar.className).toContain('focus-within:opacity-100');

    // Idle fade after 2.5s
    act(() => {
      vi.advanceTimersByTime(ZEN_CHROME_IDLE_MS);
    });
    expect(bar.className).toContain('opacity-0');
    expect(bar.className).not.toContain('opacity-15');

    // Pointer movement wakes the bar
    act(() => {
      fireEvent.pointerMove(window);
    });
    expect(bar.className).toContain('opacity-100');

    // Opening the menu pins the bar past the idle timeout
    fireEvent.click(screen.getByTitle('更多'));
    act(() => {
      vi.advanceTimersByTime(ZEN_CHROME_IDLE_MS * 2);
    });
    expect(bar.className).toContain('opacity-100');
    expect(bar.className).not.toContain('opacity-0');

    // Closing the menu via Escape allows the bar to fade after 2.5s
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('menu')).toBeNull();
    act(() => {
      vi.advanceTimersByTime(ZEN_CHROME_IDLE_MS);
    });
    expect(bar.className).toContain('opacity-0');
  });
});
