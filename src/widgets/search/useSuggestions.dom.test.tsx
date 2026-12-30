// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useLayoutStore } from '../../store/layoutStore';
import {
  SUGGESTION_LIMIT,
  SUGGESTION_TIMEOUT_MS,
  type SearchEngineId,
} from '../../utils/searchEngine';
import { useSuggestions } from './useSuggestions';

const textResponse = (body: string, status = 200) =>
  new Response(body, { status, headers: { 'content-type': 'application/json' } });

const setEngine = (searchEngine: SearchEngineId) =>
  useLayoutStore.setState((state) => ({
    general: { ...state.general, searchEngine },
  }));

const advance = async (ms: number) => {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
};

describe('useSuggestions', () => {
  const initialGeneral = useLayoutStore.getState().general;

  beforeEach(() => {
    vi.useFakeTimers();
    setEngine('google');
  });

  afterEach(() => {
    useLayoutStore.setState({ general: initialGeneral });
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('debounces requests by 150 ms and cancels superseded timers', async () => {
    const fetchMock = vi.fn<(input: string | URL | Request) => Promise<Response>>(async () =>
      textResponse('["react",["react","react router"]]'),
    );
    vi.stubGlobal('fetch', fetchMock);

    const { result, rerender, unmount } = renderHook(
      ({ query, enabled }) => useSuggestions(query, enabled),
      { initialProps: { query: 're', enabled: true } },
    );

    await advance(149);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(result.current).toEqual([]);

    // Updating query before 150 ms restarts the debounce window.
    rerender({ query: 'react', enabled: true });
    await advance(149);
    expect(fetchMock).not.toHaveBeenCalled();

    await advance(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]?.[0]).toContain('suggestqueries.google.com');
    expect(fetchMock.mock.calls[0]?.[0]).toContain('q=react');
    expect(result.current).toEqual(['react', 'react router']);

    unmount();
  });

  it('aborts after SUGGESTION_TIMEOUT_MS (1500 ms) and falls back from google to baidu', async () => {
    const signals: AbortSignal[] = [];
    const fetchMock = vi.fn((input: string | URL | Request, init?: RequestInit) => {
      const url = String(input);
      if (init?.signal) signals.push(init.signal);
      if (url.includes('suggestqueries.google.com')) {
        return new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            reject(new DOMException('Aborted', 'AbortError'));
          });
        });
      }
      return Promise.resolve(textResponse('["vite",["vite","vitest"]]'));
    });
    vi.stubGlobal('fetch', fetchMock);

    const { result, unmount } = renderHook(() => useSuggestions('vite', true));

    await advance(150);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(signals[0]?.aborted).toBe(false);

    await advance(SUGGESTION_TIMEOUT_MS - 1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(signals[0]?.aborted).toBe(false);

    await advance(1);
    expect(signals[0]?.aborted).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(String(fetchMock.mock.calls[1]?.[0])).toContain('suggestion.baidu.com');
    expect(result.current).toEqual(['vite', 'vitest']);

    unmount();
  });

  it('falls back from google to baidu on HTTP error and clears items when all providers fail', async () => {
    const fetchMock = vi.fn(async (input: string | URL | Request) => {
      const url = String(input);
      if (url.includes('suggestqueries.google.com')) {
        return textResponse('upstream error', 503);
      }
      return textResponse('["ts",["typescript","tsx"]]');
    });
    vi.stubGlobal('fetch', fetchMock);

    const { result, rerender, unmount } = renderHook(
      ({ query }) => useSuggestions(query, true),
      { initialProps: { query: 'ts' } },
    );

    await advance(150);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(result.current).toEqual(['typescript', 'tsx']);

    // When both google and baidu fail, suggestions resolve to empty.
    fetchMock.mockImplementation(async () => {
      throw new TypeError('network down');
    });
    rerender({ query: 'ts2' });
    await advance(150);
    expect(fetchMock).toHaveBeenCalledTimes(4);
    expect(result.current).toEqual([]);

    unmount();
  });

  it('suppresses out-of-order responses from earlier in-flight requests', async () => {
    const first = Promise.withResolvers<Response>();
    const second = Promise.withResolvers<Response>();
    const signals: AbortSignal[] = [];

    const fetchMock = vi.fn((input: string | URL | Request, init?: RequestInit) => {
      if (init?.signal) signals.push(init.signal);
      const url = String(input);
      if (url.includes('q=first')) return first.promise;
      return second.promise;
    });
    vi.stubGlobal('fetch', fetchMock);

    const { result, rerender, unmount } = renderHook(
      ({ query }) => useSuggestions(query, true),
      { initialProps: { query: 'first' } },
    );

    await advance(150);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(signals[0]?.aborted).toBe(false);

    // Switch query while first request is still in flight.
    rerender({ query: 'second' });
    expect(signals[0]?.aborted).toBe(true);

    await advance(150);
    expect(fetchMock).toHaveBeenCalledTimes(2);

    // Newer request resolves first.
    await act(async () => {
      second.resolve(textResponse('["second",["second-1","second-2"]]'));
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(result.current).toEqual(['second-1', 'second-2']);

    // Stale first request resolves later (even if fetch ignored abort): must not overwrite.
    await act(async () => {
      first.resolve(textResponse('["first",["stale-1"]]'));
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(result.current).toEqual(['second-1', 'second-2']);

    unmount();
  });

  it('slices results to SUGGESTION_LIMIT (8)', async () => {
    const twelve = Array.from({ length: 12 }, (_, index) => `item-${index + 1}`);
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => textResponse(JSON.stringify(['item', twelve]))),
    );

    const { result, unmount } = renderHook(() => useSuggestions('item', true));

    await advance(150);
    expect(result.current).toHaveLength(SUGGESTION_LIMIT);
    expect(result.current).toEqual(twelve.slice(0, SUGGESTION_LIMIT));

    unmount();
  });

  it('stays inactive for custom engine, empty/whitespace queries, and enabled=false', async () => {
    const fetchMock = vi.fn(async () => textResponse('["a",["alpha"]]'));
    vi.stubGlobal('fetch', fetchMock);

    // Empty / whitespace query
    const { result, rerender, unmount } = renderHook(
      ({ query, enabled }) => useSuggestions(query, enabled),
      { initialProps: { query: '   ', enabled: true } },
    );
    await advance(500);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(result.current).toEqual([]);

    // Disabled
    rerender({ query: 'alpha', enabled: false });
    await advance(500);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(result.current).toEqual([]);

    // Custom engine has no suggestion providers
    act(() => {
      setEngine('custom');
    });
    rerender({ query: 'alpha', enabled: true });
    await advance(500);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(result.current).toEqual([]);

    // Switching back to an active engine fetches, then disabling immediately hides results
    act(() => {
      setEngine('baidu');
    });
    await advance(150);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(result.current).toEqual(['alpha']);

    rerender({ query: 'alpha', enabled: false });
    expect(result.current).toEqual([]);

    unmount();
  });

  it('cleans up pending debounce timers and aborts in-flight requests on unmount', async () => {
    const signals: AbortSignal[] = [];
    const fetchMock = vi.fn((_input: string | URL | Request, init?: RequestInit) => {
      if (init?.signal) signals.push(init.signal);
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          reject(new DOMException('Aborted', 'AbortError'));
        });
      });
    });
    vi.stubGlobal('fetch', fetchMock);

    // Unmount during debounce: never calls fetch.
    const debouncing = renderHook(() => useSuggestions('cancel-me', true));
    await advance(100);
    debouncing.unmount();
    await advance(200);
    expect(fetchMock).not.toHaveBeenCalled();

    // Unmount while fetch is in flight: aborts signal and clears timeout.
    const inFlight = renderHook(() => useSuggestions('abort-me', true));
    await advance(150);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(signals[0]?.aborted).toBe(false);

    inFlight.unmount();
    expect(signals[0]?.aborted).toBe(true);
    await advance(0);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('strips built-in inline prefixes and suppresses suggestions for custom engine prefixes', async () => {
    const fetchMock = vi.fn(async (input: string | URL | Request) => {
      const url = String(input);
      if (url.includes('duckduckgo.com')) {
        return textResponse('["privacy",["privacy tools","privacy policy"]]');
      }
      return textResponse('["react",["react","react router"]]');
    });
    vi.stubGlobal('fetch', fetchMock);

    act(() => {
      useLayoutStore.setState((state) => ({
        general: {
          ...state.general,
          searchEngine: 'google',
          customSearchEngines: [
            {
              id: 'gh',
              name: 'GitHub',
              keyword: 'gh',
              template: 'https://github.com/search?q=%s',
            },
          ],
        },
      }));
    });

    const { result, rerender, unmount } = renderHook(
      ({ query }) => useSuggestions(query, true),
      { initialProps: { query: '!ddg privacy' } },
    );

    await advance(150);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain('duckduckgo.com/ac/?q=privacy');
    expect(result.current).toEqual(['privacy tools', 'privacy policy']);

    // Custom engine prefix with ! never sends suggestion requests
    rerender({ query: '!gh react' });
    await advance(300);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(result.current).toEqual([]);

    // Bare "g react" does NOT strip prefix and queries active engine normally
    rerender({ query: 'g react' });
    await advance(150);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(String(fetchMock.mock.calls[1]?.[0])).toContain('q=g%20react');

    unmount();
  });
});
