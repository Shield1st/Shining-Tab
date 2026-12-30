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
  root.style.removeProperty('--glass-bg');
  root.style.removeProperty('--glass-bg-elevated');
  root.style.removeProperty('--glass-blur');
  root.style.removeProperty('--glass-border');
  root.style.removeProperty('--widget-radius');
  root.style.removeProperty('--accent');
  root.style.removeProperty('--accent-soft');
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
      tokens: {
        glassBg: 'rgba(12, 14, 24, 0.34)',
        glassBgElevated: 'rgba(20, 22, 34, 0.82)',
        glassBlur: '24px',
        glassBorder: 'rgba(255, 255, 255, 0.14)',
        widgetRadius: '32px',
        accent: '#615fff',
        accentSoft: 'rgba(97, 95, 255, 0.24)',
      },
    });
    expect(root.style.getPropertyValue('--glass-bg')).toBe('rgba(12, 14, 24, 0.34)');
    expect(root.style.getPropertyValue('--glass-bg-elevated')).toBe('rgba(20, 22, 34, 0.82)');
    expect(root.style.getPropertyValue('--glass-blur')).toBe('24px');
    expect(root.style.getPropertyValue('--glass-border')).toBe('rgba(255, 255, 255, 0.14)');
    expect(root.style.getPropertyValue('--widget-radius')).toBe('32px');
    expect(root.style.getPropertyValue('--accent')).toBe('#615fff');
    expect(root.style.getPropertyValue('--accent-soft')).toBe('rgba(97, 95, 255, 0.24)');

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
      tokens: {
        glassBg: 'rgba(255, 255, 255, 0.62)',
        glassBgElevated: 'rgba(255, 255, 255, 0.85)',
        glassBlur: '24px',
        glassBorder: 'rgba(255, 255, 255, 0.52)',
        widgetRadius: '32px',
        accent: '#615fff',
        accentSoft: 'rgba(97, 95, 255, 0.16)',
      },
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

  it('updates CSS theme tokens and hint snapshot when switching presets or custom appearance values', () => {
    useLayoutStore.setState({
      wallpaper: { ...initialLayoutState.wallpaper, source: 'color', colorId: 'mist', customColor: '' },
      appearance: {
        ...initialLayoutState.appearance,
        themePreset: 'jade',
        glassBlur: 28,
        widgetRadius: 'rounded',
        accentColor: 'emerald',
      },
    });

    render(<ToneHarness />);
    const root = document.documentElement;

    expect(root.style.getPropertyValue('--glass-bg')).toBe('rgba(236, 246, 242, 0.72)');
    expect(root.style.getPropertyValue('--glass-blur')).toBe('28px');
    expect(root.style.getPropertyValue('--widget-radius')).toBe('24px');
    expect(root.style.getPropertyValue('--accent')).toBe('#10b981');
    expect(root.style.getPropertyValue('--accent-soft')).toBe('rgba(16, 185, 129, 0.16)');

    act(() => {
      useLayoutStore.setState({
        appearance: {
          ...initialLayoutState.appearance,
          themePreset: 'custom',
          glassBlur: 8,
          widgetRadius: 'sharp',
          accentColor: 'rose',
        },
      });
    });

    expect(root.style.getPropertyValue('--glass-blur')).toBe('8px');
    expect(root.style.getPropertyValue('--widget-radius')).toBe('16px');
    expect(root.style.getPropertyValue('--accent')).toBe('#f43f5e');
    expect(JSON.parse(localStorage.getItem('shining_wallpaper_hint') ?? '{}').tokens).toEqual({
      glassBg: 'rgba(255, 255, 255, 0.62)',
      glassBgElevated: 'rgba(255, 255, 255, 0.85)',
      glassBlur: '8px',
      glassBorder: 'rgba(255, 255, 255, 0.52)',
      widgetRadius: '16px',
      accent: '#f43f5e',
      accentSoft: 'rgba(244, 63, 94, 0.16)',
    });
  });
});
