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

  it('defaults 画布专注条 to off, renders guidance hint, and toggles widgets.showFocusGlance', () => {
    render(<WidgetsTab />);

    const toggle = screen.getByTestId('widgets-show-focus-glance-switch') as HTMLInputElement;
    expect(toggle.checked).toBe(false);
    expect(useLayoutStore.getState().widgets.showFocusGlance).toBe(false);
    expect(screen.getByTestId('widgets-focus-glance-hint').textContent).toContain('今日专注');

    fireEvent.click(toggle);
    expect(toggle.checked).toBe(true);
    expect(useLayoutStore.getState().widgets.showFocusGlance).toBe(true);

    fireEvent.click(toggle);
    expect(toggle.checked).toBe(false);
    expect(useLayoutStore.getState().widgets.showFocusGlance).toBe(false);
  });

  it('exposes 专注时长, 短休时长, and 长休时长 controls and updates widgets.pomodoro.longBreakMinutes', () => {
    render(<WidgetsTab />);

    expect(screen.getByTestId('pomodoro-focus-minutes-25')).toBeTruthy();
    expect(screen.getByTestId('pomodoro-short-break-minutes-5')).toBeTruthy();

    const longBreak15 = screen.getByTestId('pomodoro-long-break-minutes-15');
    const longBreak20 = screen.getByTestId('pomodoro-long-break-minutes-20');
    const longBreak30 = screen.getByTestId('pomodoro-long-break-minutes-30');
    expect(longBreak15.getAttribute('aria-pressed')).toBe('true');
    expect(useLayoutStore.getState().widgets.pomodoro.longBreakMinutes).toBe(15);

    fireEvent.click(longBreak20);
    expect(useLayoutStore.getState().widgets.pomodoro.longBreakMinutes).toBe(20);
    expect(longBreak20.getAttribute('aria-pressed')).toBe('true');

    fireEvent.click(longBreak30);
    expect(useLayoutStore.getState().widgets.pomodoro.longBreakMinutes).toBe(30);
    expect(longBreak30.getAttribute('aria-pressed')).toBe('true');
  });

  it('defaults 时段问候 and 每日一言 to off, reveals optional inputs when enabled, and updates clock settings', () => {
    render(<WidgetsTab />);

    const greetingSwitch = screen.getByTestId('clock-show-greeting-switch') as HTMLInputElement;
    const quoteSwitch = screen.getByTestId('clock-show-quote-switch') as HTMLInputElement;
    expect(greetingSwitch.checked).toBe(false);
    expect(quoteSwitch.checked).toBe(false);
    expect(screen.queryByTestId('clock-greeting-name-input')).toBeNull();
    expect(screen.queryByTestId('clock-custom-motto-input')).toBeNull();

    const greetingHint = screen
      .getByTestId('clock-show-greeting-block')
      .querySelector('[data-settings-hint]');
    const quoteHint = screen
      .getByTestId('clock-show-quote-block')
      .querySelector('[data-settings-hint]');
    expect(greetingHint?.textContent).toContain('极简、大字横幅与纯净壁纸');
    expect(quoteHint?.textContent).toContain('极简、大字横幅与纯净壁纸');

    fireEvent.click(greetingSwitch);
    expect(useLayoutStore.getState().widgets.clock.showGreeting).toBe(true);
    const nameInput = screen.getByTestId('clock-greeting-name-input') as HTMLInputElement;
    fireEvent.change(nameInput, { target: { value: '林深' } });
    expect(useLayoutStore.getState().widgets.clock.greetingName).toBe('林深');

    fireEvent.click(quoteSwitch);
    expect(useLayoutStore.getState().widgets.clock.showQuote).toBe(true);
    const mottoInput = screen.getByTestId('clock-custom-motto-input') as HTMLInputElement;
    fireEvent.change(mottoInput, { target: { value: '专注当下，稳步前行' } });
    expect(useLayoutStore.getState().widgets.clock.customMotto).toBe('专注当下，稳步前行');

    fireEvent.change(mottoInput, { target: { value: '' } });
    expect(useLayoutStore.getState().widgets.clock.customMotto).toBe('');
  });

  it('exposes 时钟字体 and 时钟字重 segmented controls and updates widgets.clock typography', () => {
    render(<WidgetsTab />);

    expect(screen.getByTestId('clock-font-style-sans').getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByTestId('clock-font-weight-thin').getAttribute('aria-pressed')).toBe('true');

    fireEvent.click(screen.getByTestId('clock-font-style-serif'));
    expect(useLayoutStore.getState().widgets.clock.fontStyle).toBe('serif');
    expect(screen.getByTestId('clock-font-style-serif').getAttribute('aria-pressed')).toBe('true');

    fireEvent.click(screen.getByTestId('clock-font-style-mono'));
    expect(useLayoutStore.getState().widgets.clock.fontStyle).toBe('mono');

    fireEvent.click(screen.getByTestId('clock-font-style-rounded'));
    expect(useLayoutStore.getState().widgets.clock.fontStyle).toBe('rounded');

    fireEvent.click(screen.getByTestId('clock-font-weight-regular'));
    expect(useLayoutStore.getState().widgets.clock.fontWeight).toBe('regular');
    expect(screen.getByTestId('clock-font-weight-regular').getAttribute('aria-pressed')).toBe(
      'true',
    );

    fireEvent.click(screen.getByTestId('clock-font-weight-bold'));
    expect(useLayoutStore.getState().widgets.clock.fontWeight).toBe('bold');
    expect(screen.getByTestId('clock-font-weight-bold').getAttribute('aria-pressed')).toBe('true');
  });

  it('omits empty footer wrapper in CitySearch when idle and renders failure via SettingsBlock warning hint', async () => {
    vi.useFakeTimers();
    const fetchMock = vi.fn().mockRejectedValueOnce(new Error('network down'));
    vi.stubGlobal('fetch', fetchMock);

    render(<WidgetsTab />);
    const weatherSection = screen.getByTestId('settings-section-weather');
    const block = weatherSection.querySelector('[data-settings-block]') as HTMLElement;
    expect(block).toBeTruthy();

    // Idle: no hint and no empty footer mt-1.5 wrapper
    expect(block.querySelector('[data-settings-hint]')).toBeNull();
    expect(block.querySelector('.mt-1\\.5')).toBeNull();

    const input = screen.getByTestId('weather-city-input');
    fireEvent.change(input, { target: { value: '杭州' } });
    expect(screen.getByText('搜索中…')).toBeTruthy();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(300);
    });

    const failureHint = block.querySelector('[data-settings-hint]');
    expect(failureHint?.textContent).toBe('搜索失败，请重试');
    expect(failureHint?.className).toContain('text-amber-600');
    // Still no empty footer wrapper when results.length === 0
    expect(block.querySelectorAll(':scope > div.mt-1\\.5')).toHaveLength(0);

    // Typing again shows loading immediately instead of stale failure
    fetchMock.mockImplementationOnce(() => new Promise<Response>(() => undefined));
    fireEvent.change(input, { target: { value: '上海' } });
    expect(screen.getByText('搜索中…')).toBeTruthy();
    expect(screen.queryByText('搜索失败，请重试')).toBeNull();
  });
});
