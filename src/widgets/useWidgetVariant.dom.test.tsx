// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useLayoutStore, type LayoutItem } from '../store/layoutStore';
import { useWidgetVariant } from './useWidgetVariant';

const item = (id: string, data?: LayoutItem['data']): LayoutItem => ({
  i: id,
  x: 0,
  y: 0,
  w: 2,
  h: 2,
  type: 'clock',
  data,
});

describe('useWidgetVariant', () => {
  const initialPages = useLayoutStore.getState().pages;

  afterEach(() => {
    useLayoutStore.setState({ pages: initialPages });
  });

  it('finds widget variants across multiple pages', () => {
    useLayoutStore.setState({
      pages: [
        [item('clock-p0', { variant: 'analog' })],
        [item('weather-p1', { variant: 'minimal' })],
        [item('clock-p2', { variant: 'wide' })],
      ],
    });

    expect(renderHook(() => useWidgetVariant('clock-p0')).result.current).toBe('analog');
    expect(renderHook(() => useWidgetVariant('weather-p1')).result.current).toBe('minimal');
    expect(renderHook(() => useWidgetVariant('clock-p2')).result.current).toBe('wide');
  });

  it('returns the fallback for undefined or empty ids', () => {
    useLayoutStore.setState({
      pages: [[item('clock-1', { variant: 'analog' })]],
    });

    expect(renderHook(() => useWidgetVariant(undefined)).result.current).toBe('default');
    expect(renderHook(() => useWidgetVariant(undefined, 'card')).result.current).toBe('card');
    expect(renderHook(() => useWidgetVariant('', 'minimal')).result.current).toBe('minimal');
  });

  it('returns the fallback when the item is missing across all pages', () => {
    useLayoutStore.setState({
      pages: [[item('clock-1', { variant: 'analog' })], []],
    });

    expect(renderHook(() => useWidgetVariant('does-not-exist')).result.current).toBe('default');
    expect(renderHook(() => useWidgetVariant('does-not-exist', 'compact')).result.current).toBe(
      'compact',
    );
  });

  it('returns the fallback for missing data or non-string variants', () => {
    useLayoutStore.setState({
      pages: [
        [
          item('no-data'),
          item('undef-variant', {}),
          item('num-variant', { variant: 42 as unknown as string }),
          item('null-variant', { variant: null as unknown as string }),
          item('obj-variant', { variant: { name: 'wide' } as unknown as string }),
        ],
      ],
    });

    expect(renderHook(() => useWidgetVariant('no-data', 'card')).result.current).toBe('card');
    expect(renderHook(() => useWidgetVariant('undef-variant', 'card')).result.current).toBe('card');
    expect(renderHook(() => useWidgetVariant('num-variant', 'card')).result.current).toBe('card');
    expect(renderHook(() => useWidgetVariant('null-variant', 'card')).result.current).toBe('card');
    expect(renderHook(() => useWidgetVariant('obj-variant', 'card')).result.current).toBe('card');
  });

  it('reactively updates when the item variant changes in the layout store', () => {
    useLayoutStore.setState({
      pages: [[item('clock-1', { variant: 'default' })]],
    });

    const { result, unmount } = renderHook(() => useWidgetVariant('clock-1'));
    expect(result.current).toBe('default');

    act(() => {
      useLayoutStore.setState({
        pages: [[item('clock-1', { variant: 'wide' })]],
      });
    });
    expect(result.current).toBe('wide');

    unmount();
  });
});
