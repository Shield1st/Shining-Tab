// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useLayoutStore } from '../../store/layoutStore';
import { AppearanceTab } from './AppearanceTab';

const initialState = useLayoutStore.getState();

describe('AppearanceTab', () => {
  beforeEach(() => {
    useLayoutStore.setState(initialState, true);
  });

  afterEach(() => {
    cleanup();
    useLayoutStore.setState(initialState, true);
  });

  it('renders all 4 theme presets and applies preset defaults on click', () => {
    render(<AppearanceTab />);

    expect(screen.getByTestId('theme-preset-aurora').getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByTestId('theme-preset-crystal').getAttribute('aria-pressed')).toBe('false');
    expect(screen.getByTestId('theme-preset-jade').getAttribute('aria-pressed')).toBe('false');
    expect(screen.getByTestId('theme-preset-warm-paper').getAttribute('aria-pressed')).toBe('false');

    fireEvent.click(screen.getByTestId('theme-preset-jade'));

    expect(useLayoutStore.getState().appearance).toMatchObject({
      themePreset: 'jade',
      glassBlur: 28,
      widgetRadius: 'rounded',
      accentColor: 'emerald',
    });
    expect(screen.getByTestId('theme-preset-jade').getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByTestId('accent-color-emerald').getAttribute('aria-pressed')).toBe('true');
  });

  it('switches to custom preset when tuning blur, radius, or accent and restores preset on click', () => {
    render(<AppearanceTab />);

    // Adjust glass blur slider
    const slider = screen.getByTestId('glass-blur-slider') as HTMLInputElement;
    fireEvent.change(slider, { target: { value: '10' } });
    expect(useLayoutStore.getState().appearance).toMatchObject({
      themePreset: 'custom',
      glassBlur: 10,
    });
    expect(screen.getByTestId('theme-preset-aurora').getAttribute('aria-pressed')).toBe('false');
    expect(screen.getByText(/当前为自定义参数/)).toBeTruthy();

    // Change widget corner radius
    fireEvent.click(screen.getByTestId('widget-radius-sharp'));
    expect(useLayoutStore.getState().appearance).toMatchObject({
      themePreset: 'custom',
      widgetRadius: 'sharp',
    });

    // Change accent color swatch
    fireEvent.click(screen.getByTestId('accent-color-rose'));
    expect(useLayoutStore.getState().appearance).toMatchObject({
      themePreset: 'custom',
      accentColor: 'rose',
    });
    expect(screen.getByTestId('accent-color-rose').getAttribute('aria-pressed')).toBe('true');

    // Clicking a curated preset restores its curated defaults
    fireEvent.click(screen.getByTestId('theme-preset-warm-paper'));
    expect(useLayoutStore.getState().appearance).toMatchObject({
      themePreset: 'warm-paper',
      glassBlur: 18,
      widgetRadius: 'sharp',
      accentColor: 'amber',
    });
    expect(screen.getByTestId('theme-preset-warm-paper').getAttribute('aria-pressed')).toBe('true');
    expect(screen.queryByText(/当前为自定义参数/)).toBeNull();
  });

  it('preserves existing text and icon controls', () => {
    render(<AppearanceTab />);

    fireEvent.click(screen.getByTestId('label-style-pill'));
    expect(useLayoutStore.getState().appearance.labelStyle).toBe('pill');

    fireEvent.click(screen.getByLabelText('显示快捷方式名称'));
    expect(useLayoutStore.getState().appearance.showLabels).toBe(false);

    fireEvent.click(screen.getByTestId('icon-size-lg'));
    expect(useLayoutStore.getState().appearance.iconSize).toBe('lg');

    fireEvent.click(screen.getByTestId('page-switcher-position-top'));
    expect(useLayoutStore.getState().appearance.pageSwitcherPosition).toBe('top');
  });

  it('tunes glassOpacity independently, preserves basePreset, and resets to 100 on preset switch without altering clock typography', () => {
    useLayoutStore.getState().setWidgetSettings({
      clock: { fontStyle: 'serif', fontWeight: 'bold' },
    });
    render(<AppearanceTab />);

    // Select jade preset first
    fireEvent.click(screen.getByTestId('theme-preset-jade'));
    const opacitySlider = screen.getByTestId('glass-opacity-slider') as HTMLInputElement;
    expect(opacitySlider.value).toBe('100');
    expect(screen.getByText('100%')).toBeTruthy();

    // Drag glass opacity to 130%
    fireEvent.change(opacitySlider, { target: { value: '130' } });
    expect(useLayoutStore.getState().appearance).toMatchObject({
      themePreset: 'custom',
      basePreset: 'jade',
      glassOpacity: 130,
    });
    expect(screen.getByText('130%')).toBeTruthy();
    expect(screen.getByText(/基于「墨玉深邃」/)).toBeTruthy();

    // Switching preset resets glassOpacity to 100 while preserving clock typography
    fireEvent.click(screen.getByTestId('theme-preset-crystal'));
    expect(useLayoutStore.getState().appearance).toMatchObject({
      themePreset: 'crystal',
      basePreset: 'crystal',
      glassOpacity: 100,
    });
    expect(useLayoutStore.getState().widgets.clock).toMatchObject({
      fontStyle: 'serif',
      fontWeight: 'bold',
    });
  });
});
