// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useLayoutStore } from '../../store/layoutStore';
import { GEOCODE_TIMEOUT_MS, WidgetsTab } from './WidgetsTab';

const initialLayoutState = useLayoutStore.getState();

describe('WidgetsTab CitySearch', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useLayoutStore.setState(initialLayoutState, true);
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('exits 搜索中… and displays 搜索失败，请重试 when Open-Meteo geocoding times out', async () => {
    vi.useFakeTimers();
    let receivedSignal: AbortSignal | undefined;
    const fetchMock = vi.fn(
      (_input: string, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          receivedSignal = init?.signal ?? undefined;
          receivedSignal?.addEventListener(
            'abort',
            () => reject(new DOMException('Aborted', 'AbortError')),
            { once: true },
          );
        }),
    );
    vi.stubGlobal('fetch', fetchMock);

    render(<WidgetsTab />);
    const input = screen.getByTestId('weather-city-input');
    fireEvent.change(input, { target: { value: '杭州' } });

    expect(screen.getByText('搜索中…')).toBeTruthy();

    // Advance past debounce (300ms) so fetch starts.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(300);
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(screen.getByText('搜索中…')).toBeTruthy();

    // Advance past timeout budget.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(GEOCODE_TIMEOUT_MS);
    });

    expect(receivedSignal?.aborted).toBe(true);
    expect(screen.queryByText('搜索中…')).toBeNull();
    expect(screen.getByText('搜索失败，请重试')).toBeTruthy();
  });

  it('renders geocoding results on valid JSON and ignores aborted prior search on new input', async () => {
    vi.useFakeTimers();
    const signals: AbortSignal[] = [];
    const fetchMock = vi
      .fn((_input: string, init?: RequestInit) => {
        if (init?.signal) signals.push(init.signal);
        return new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener(
            'abort',
            () => reject(new DOMException('Aborted', 'AbortError')),
            { once: true },
          );
        });
      })
      .mockImplementationOnce((_input: string, init?: RequestInit) => {
        if (init?.signal) signals.push(init.signal);
        return new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener(
            'abort',
            () => reject(new DOMException('Aborted', 'AbortError')),
            { once: true },
          );
        });
      })
      .mockImplementationOnce(async (_input: string, init?: RequestInit) => {
        if (init?.signal) signals.push(init.signal);
        return new Response(
          JSON.stringify({
            results: [{ name: '杭州', latitude: 30.27, longitude: 120.15, admin1: '浙江', country: '中国' }],
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      });
    vi.stubGlobal('fetch', fetchMock);

    render(<WidgetsTab />);
    const input = screen.getByTestId('weather-city-input');

    fireEvent.change(input, { target: { value: '北京' } });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(300);
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Typing a new query aborts the in-flight request without showing failure.
    fireEvent.change(input, { target: { value: '杭州' } });
    expect(signals[0]?.aborted).toBe(true);
    expect(screen.queryByText('搜索失败，请重试')).toBeNull();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(300);
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(screen.queryByText('搜索中…')).toBeNull();
    expect(screen.getByTestId('weather-city-result-0').textContent).toContain('杭州 · 浙江 · 中国');
  });

  it('defaults 画布专注条 to off and toggles widgets.showFocusGlance', () => {
    render(<WidgetsTab />);

    const toggle = screen.getByTestId('widgets-show-focus-glance-switch') as HTMLInputElement;
    expect(toggle.checked).toBe(false);
    expect(useLayoutStore.getState().widgets.showFocusGlance).toBe(false);

    fireEvent.click(toggle);
    expect(toggle.checked).toBe(true);
    expect(useLayoutStore.getState().widgets.showFocusGlance).toBe(true);

    fireEvent.click(toggle);
    expect(toggle.checked).toBe(false);
    expect(useLayoutStore.getState().widgets.showFocusGlance).toBe(false);
  });
});
