// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { act, cleanup, render, renderHook } from '@testing-library/react';
import { useLayoutStore } from '../store/layoutStore';
import { useToastStore } from '../store/toastStore';
import { useWallpaperRuntime } from '../wallpaper/runtime';
import { useTone } from './useTone';

const initialLayoutState = useLayoutStore.getState();
const initialRuntimeState = useWallpaperRuntime.getState();

function ToneHarness() {
  useTone();
  return null;
}

function resetState() {
  useToastStore.getState().toasts.forEach((item) => useToastStore.getState().remove(item.id));
  useToastStore.setState({ toasts: [] });
  useLayoutStore.setState(initialLayoutState, true);
  useWallpaperRuntime.setState(initialRuntimeState, true);
  const root = document.documentElement;
  root.removeAttribute('data-tone');
  root.removeAttribute('data-label-pill');
  root.classList.remove('dark');
  root.style.removeProperty('--fg');
  root.style.removeProperty('--fg-muted');
  root.style.removeProperty('--text-halo');
  root.style.removeProperty('background-color');
  localStorage.clear();
}

describe('useTone', () => {
  beforeEach(() => {
    resetState();
  });

  afterEach(() => {
    cleanup();
    resetState();
  });

  it('applies dark text and light UI theme on light color preset in pill mode', () => {
    useLayoutStore.setState({
      wallpaper: { ...initialLayoutState.wallpaper, source: 'color', colorId: 'mist', customColor: '' },
      appearance: { ...initialLayoutState.appearance, labelStyle: 'pill' },
    });

    render(<ToneHarness />);

    const root = document.documentElement;
    expect(root.dataset.tone).toBe('dark');
    expect(root.dataset.labelPill).toBe('true');
    expect(root.classList.contains('dark')).toBe(false);
    expect(root.style.getPropertyValue('--fg')).toBe('#18181b');
  });

  it('applies light text and dark UI theme on dark color preset in pill mode', () => {
    useLayoutStore.setState({
      wallpaper: { ...initialLayoutState.wallpaper, source: 'color', colorId: 'midnight', customColor: '' },
      appearance: { ...initialLayoutState.appearance, labelStyle: 'pill' },
    });

    render(<ToneHarness />);

    const root = document.documentElement;
    expect(root.dataset.tone).toBe('light');
    expect(root.dataset.labelPill).toBe('true');
    expect(root.classList.contains('dark')).toBe(true);
    expect(root.style.getPropertyValue('--fg')).toBe('#ffffff');
  });

  it('preserves first-paint tone hint while remote wallpaper loads in pill mode', () => {
    const root = document.documentElement;
    root.dataset.tone = 'light';
    root.classList.add('dark');

    useLayoutStore.setState({
      wallpaper: { ...initialLayoutState.wallpaper, source: 'bing', dim: 0 },
      appearance: { ...initialLayoutState.appearance, labelStyle: 'pill' },
    });
    useWallpaperRuntime.setState({
      current: null,
      status: 'loading',
    });

    render(<ToneHarness />);

    // Should keep the first-paint dark-background hint without flashing to fallback mist tone.
    expect(root.dataset.tone).toBe('light');
    expect(root.classList.contains('dark')).toBe(true);

    // Once bright wallpaper metadata arrives, page tone updates to dark text while pill stays enabled.
    act(() => {
      useWallpaperRuntime.setState({
        current: {
          id: 'bing:20261229',
          origin: 'bing',
          sourceKey: 'bing:zh-CN',
          width: 1920,
          height: 1080,
          avgColor: '#f4f6f8',
          lumaCenter: 0.85,
          addedAt: Date.now(),
          lastShownAt: Date.now(),
          favorite: false,
          banned: false,
          hasBlob: true,
        },
        status: 'ready',
      });
    });

    expect(root.dataset.tone).toBe('dark');
    expect(root.dataset.labelPill).toBe('true');
    expect(root.classList.contains('dark')).toBe(false);
    expect(root.style.getPropertyValue('--fg')).toBe('#18181b');
  });

  it('preserves first-paint tone hint when idle with existing data-tone in pill mode', () => {
    const root = document.documentElement;
    root.dataset.tone = 'light';
    root.classList.add('dark');

    useLayoutStore.setState({
      wallpaper: { ...initialLayoutState.wallpaper, source: 'wallhaven', dim: 0 },
      appearance: { ...initialLayoutState.appearance, labelStyle: 'pill' },
    });
    useWallpaperRuntime.setState({
      current: null,
      status: 'idle',
    });

    render(<ToneHarness />);

    expect(root.dataset.tone).toBe('light');
    expect(root.classList.contains('dark')).toBe(true);
  });

  it('resolves tone, CSS variables, and localStorage hint via renderHook across labelStyle modes', () => {
    useLayoutStore.setState({
      wallpaper: {
        ...initialLayoutState.wallpaper,
        source: 'color',
        colorId: 'mist',
        customColor: '#111827',
      },
      appearance: { ...initialLayoutState.appearance, labelStyle: 'auto' },
    });

    const { unmount } = renderHook(() => useTone());

    const root = document.documentElement;
    expect(root.dataset.tone).toBe('light');
    expect(root.dataset.labelPill).toBe('false');
    expect(root.classList.contains('dark')).toBe(true);
    expect(root.style.getPropertyValue('--fg')).toBe('#ffffff');
    expect(root.style.getPropertyValue('--fg-muted')).toBe('rgba(255,255,255,.78)');
    expect(root.style.getPropertyValue('--text-halo')).toContain('rgba(0,0,0,.55)');
    expect(JSON.parse(localStorage.getItem('shining_wallpaper_hint') ?? '{}')).toEqual({
      avgColor: '#111827',
      tone: 'light',
      isDark: true,
    });

    // Switching labelStyle to forced 'dark' text updates attributes and hint reactively
    act(() => {
      useLayoutStore.setState({
        appearance: { ...initialLayoutState.appearance, labelStyle: 'dark' },
      });
    });

    expect(root.dataset.tone).toBe('dark');
    expect(root.dataset.labelPill).toBe('false');
    expect(root.classList.contains('dark')).toBe(false);
    expect(root.style.getPropertyValue('--fg')).toBe('#18181b');
    expect(JSON.parse(localStorage.getItem('shining_wallpaper_hint') ?? '{}')).toEqual({
      avgColor: '#111827',
      tone: 'dark',
      isDark: false,
    });

    // Switching labelStyle to forced 'light' text on a light custom background
    act(() => {
      useLayoutStore.setState({
        wallpaper: {
          ...initialLayoutState.wallpaper,
          source: 'color',
          customColor: '#f8fafc',
        },
        appearance: { ...initialLayoutState.appearance, labelStyle: 'light' },
      });
    });

    expect(root.dataset.tone).toBe('light');
    expect(root.dataset.labelPill).toBe('false');
    expect(root.classList.contains('dark')).toBe(true);
    expect(root.style.getPropertyValue('--fg')).toBe('#ffffff');

    unmount();
  });
});
