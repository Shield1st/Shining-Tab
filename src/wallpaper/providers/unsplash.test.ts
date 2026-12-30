import { describe, expect, it, vi } from 'vitest';
import { createMemoryProviderState } from '../providerState';
import { sourceKeyOf } from '../types';
import {
  createUnsplashProvider,
  UNSPLASH_FORBIDDEN_MESSAGE,
  UNSPLASH_RATE_MESSAGE,
  UNSPLASH_RATE_WINDOW_MS,
} from './unsplash';

const NOW = 1_700_000_000_000;

const photo = (id: string, overrides: Record<string, unknown> = {}) => ({
  id,
  width: 3840,
  height: 2160,
  alt_description: `photo ${id}`,
  description: null,
  likes: 100,
  urls: { raw: `https://images.unsplash.com/${id}?ixid=abc` },
  links: {
    html: `https://unsplash.com/photos/${id}`,
    download_location: `https://api.unsplash.com/photos/${id}/download`,
  },
  user: { name: `Author ${id}` },
  ...overrides,
});

const photoBatch = (prefix: string, count: number) =>
  Array.from({ length: count }, (_, index) => photo(`${prefix}${String(index).padStart(2, '0')}`));

const topicResponse = (photos: unknown[], lastPage?: number): Response =>
  new Response(JSON.stringify(photos), {
    status: 200,
    headers: {
      'content-type': 'application/json',
      ...(lastPage
        ? { Link: `<https://api.unsplash.com/topics/wallpapers/photos?page=${lastPage}>; rel="last"` }
        : {}),
    },
  });

const searchResponse = (results: unknown[], totalPages = 1): Response =>
  new Response(JSON.stringify({ total: results.length, total_pages: totalPages, results }), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  });

const context = (
  query: string,
  overrides: { limit?: number; excludeIds?: Set<string>; apiKey?: string } = {},
) => ({
  sourceKey: sourceKeyOf({ source: 'unsplash', query }),
  query,
  apiKey: 'apiKey' in overrides ? overrides.apiKey : 'demo-key',
  excludeIds: overrides.excludeIds ?? new Set<string>(),
  limit: overrides.limit ?? 3,
});

describe('createUnsplashProvider', () => {
  it('U-01 requests topic and search endpoints with the documented parameters and headers', async () => {
    const seen: { url: URL; headers: Record<string, string> }[] = [];
    const provider = createUnsplashProvider({
      state: createMemoryProviderState(),
      now: () => NOW,
      fetch: async (input, init) => {
        const url = new URL(input);
        seen.push({ url, headers: (init?.headers ?? {}) as Record<string, string> });
        return url.pathname === '/search/photos'
          ? searchResponse([photo('s1')])
          : topicResponse([photo('t1')], 3);
      },
    });

    await provider.listCandidates(context('topic:wallpapers|popular'));
    await provider.listCandidates(context('search:mountain lake'));

    expect(seen).toHaveLength(2);
    const [topic, search] = seen;

    expect(topic.url.origin).toBe('https://api.unsplash.com');
    expect(topic.url.pathname).toBe('/topics/wallpapers/photos');
    expect(topic.url.searchParams.get('order_by')).toBe('popular');
    expect(topic.url.searchParams.get('orientation')).toBe('landscape');
    expect(topic.url.searchParams.get('content_filter')).toBe('high');
    expect(topic.url.searchParams.get('per_page')).toBe('30');
    expect(topic.url.searchParams.get('page')).toBe('1');
    expect(topic.headers.Authorization).toBe('Client-ID demo-key');
    expect(topic.headers['Accept-Version']).toBe('v1');

    expect(search.url.pathname).toBe('/search/photos');
    expect(search.url.search).toContain('query=mountain%20lake');
    expect(search.url.searchParams.get('order_by')).toBe('relevant');
    expect(search.url.searchParams.get('orientation')).toBe('landscape');
    expect(search.url.searchParams.get('content_filter')).toBe('high');
    expect(search.url.searchParams.get('per_page')).toBe('30');
    expect(search.url.searchParams.get('page')).toBe('1');
    expect(search.headers.Authorization).toBe('Client-ID demo-key');
    expect(search.headers['Accept-Version']).toBe('v1');
  });

  it('U-02 serves cached candidates in API order and only fetches once for five calls', async () => {
    const fetchMock = vi.fn(async () => topicResponse(photoBatch('p', 30), 5));
    const provider = createUnsplashProvider({
      fetch: fetchMock,
      state: createMemoryProviderState(),
      now: () => NOW,
    });

    const excludeIds = new Set<string>();
    const batches: string[][] = [];
    for (let call = 0; call < 5; call += 1) {
      const candidates = await provider.listCandidates(
        context('topic:wallpapers|popular', { limit: 3, excludeIds }),
      );
      for (const candidate of candidates) excludeIds.add(candidate.id);
      batches.push(candidates.map((candidate) => candidate.id));
    }

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const flat = batches.flat();
    const expected = Array.from({ length: 15 }, (_, index) => `us:p${String(index).padStart(2, '0')}`);
    expect(flat).toEqual(expected);
    expect(new Set(flat).size).toBe(15);
    expect(batches[0]).toEqual(['us:p00', 'us:p01', 'us:p02']);
  });

  it('U-03 refuses to fetch after 30 requests within the hour', async () => {
    const fetchMock = vi.fn(async () => topicResponse(photoBatch('p', 30), 5));
    const provider = createUnsplashProvider({
      fetch: fetchMock,
      state: createMemoryProviderState({
        unsplash_rate: {
          requests: Array.from({ length: 30 }, (_, index) => NOW - index * 1000),
        },
      }),
      now: () => NOW,
    });

    await expect(provider.listCandidates(context('topic:wallpapers|popular'))).rejects.toThrow(
      'Unsplash 请求接近每小时上限，稍后自动重试',
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('U-04 refuses to fetch while the last response reported fewer than 10 requests left', async () => {
    const fetchMock = vi.fn(async () => topicResponse(photoBatch('p', 30), 5));
    const reportedAt = NOW - 10 * 60 * 1000;
    const provider = createUnsplashProvider({
      fetch: fetchMock,
      state: createMemoryProviderState({
        unsplash_rate: { requests: [reportedAt], lastRemaining: 9, lastRemainingAt: reportedAt },
      }),
      now: () => NOW,
    });

    await expect(provider.listCandidates(context('topic:wallpapers|popular'))).rejects.toThrow(
      'Unsplash 请求接近每小时上限，稍后自动重试',
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('U-05 does not request anything without an Access Key', async () => {
    const fetchMock = vi.fn(async () => topicResponse([photo('t1')], 1));
    const provider = createUnsplashProvider({
      fetch: fetchMock,
      state: createMemoryProviderState(),
      now: () => NOW,
    });

    await expect(
      provider.listCandidates(context('topic:wallpapers|popular', { apiKey: '' })),
    ).rejects.toThrow('未填写 Unsplash Access Key');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('U-07 drops narrow and portrait photos and appends the 4K download parameters', async () => {
    const provider = createUnsplashProvider({
      fetch: async () =>
        topicResponse([
          photo('narrow', { width: 2000, height: 1000 }),
          photo('tall', { width: 3000, height: 2600 }),
          photo('ok'),
        ], 1),
      state: createMemoryProviderState(),
      now: () => NOW,
    });

    const candidates = await provider.listCandidates(context('topic:wallpapers|popular'));

    expect(candidates).toHaveLength(1);
    expect(candidates[0]).toMatchObject({
      id: 'us:ok',
      source: 'unsplash',
      sourceKey: 'unsplash:topic:wallpapers|popular',
      author: 'Author ok',
      title: 'Photo ok',
      pageUrl: 'https://unsplash.com/photos/ok',
      downloadLocation: 'https://api.unsplash.com/photos/ok/download',
      width: 3840,
      height: 2160,
    });
    expect(candidates[0].downloadUrl).toContain('https://images.unsplash.com/ok?ixid=abc&w=3840&q=85&fm=jpg&fit=max');
  });

  it('K-01 advances the persisted cursor to page 2 when page 1 is used up', async () => {
    const requested: string[] = [];
    const state = createMemoryProviderState();
    const fetchMock = async (input: string) => {
      const url = new URL(input);
      const page = url.searchParams.get('page') ?? '1';
      requested.push(page);
      return topicResponse(photoBatch(`p${page}-`, 30), 5);
    };

    const first = createUnsplashProvider({ fetch: fetchMock, state, now: () => NOW });
    const page1 = await first.listCandidates(
      context('topic:wallpapers|popular', { limit: 30 }),
    );
    expect(page1).toHaveLength(30);

    const replay = createUnsplashProvider({ fetch: fetchMock, state, now: () => NOW });
    const page2 = await replay.listCandidates(
      context('topic:wallpapers|popular', {
        limit: 3,
        excludeIds: new Set(page1.map((candidate) => candidate.id)),
      }),
    );

    expect(requested).toEqual(['1', '2']);
    expect(page2.map((candidate) => candidate.id)).toEqual(['us:p2-00', 'us:p2-01', 'us:p2-02']);
  });

  it('K-02 wraps back to page 1 after the last page', async () => {
    const requested: string[] = [];
    const provider = createUnsplashProvider({
      state: createMemoryProviderState({
        'wp_cursor:unsplash:topic:wallpapers|popular': { nextPage: 5, totalPages: 5 },
      }),
      now: () => NOW,
      fetch: async (input) => {
        requested.push(new URL(input).searchParams.get('page') ?? '');
        return topicResponse([], 5);
      },
    });

    await provider.listCandidates(context('topic:wallpapers|popular'));
    await provider.listCandidates(context('topic:wallpapers|popular'));

    expect(requested).toEqual(['5', '1']);
  });

  it('K-03 sorts search results by likes and drops photos below 20 likes', async () => {
    const provider = createUnsplashProvider({
      fetch: async () =>
        searchResponse([
          photo('low', { likes: 5 }),
          photo('top', { likes: 300 }),
          photo('mid', { likes: 40 }),
        ]),
      state: createMemoryProviderState(),
      now: () => NOW,
    });

    const candidates = await provider.listCandidates(context('search:mountain lake'));

    expect(candidates.map((candidate) => candidate.id)).toEqual(['us:top', 'us:mid']);
  });
});

describe('unsplash network failure copy', () => {
  it('B13 reports a fetch-level failure as 网络不可用', async () => {
    const provider = createUnsplashProvider({
      state: createMemoryProviderState(),
      fetch: async () => {
        throw new TypeError('Failed to fetch');
      },
      now: () => NOW,
    });
    await expect(provider.listCandidates(context('topic:wallpapers|popular'))).rejects.toThrow(
      '网络不可用',
    );
  });

  it('aborts a hung listCandidates fetch within the 15s timeout budget and clears its timer', async () => {
    vi.useFakeTimers();
    try {
      let receivedSignal: AbortSignal | undefined;
      const provider = createUnsplashProvider({
        state: createMemoryProviderState(),
        now: () => NOW,
        fetch: (_input, init) =>
          new Promise<Response>((_resolve, reject) => {
            receivedSignal = init?.signal ?? undefined;
            receivedSignal?.addEventListener(
              'abort',
              () => reject(new DOMException('Aborted', 'AbortError')),
              { once: true },
            );
          }),
      });

      const pending = provider.listCandidates(context('topic:wallpapers|popular'));
      const assertion = expect(pending).rejects.toThrow('请求超时');

      await vi.advanceTimersByTimeAsync(0);
      expect(receivedSignal).toBeDefined();
      expect(vi.getTimerCount()).toBe(1);

      await vi.advanceTimersByTimeAsync(15_000);
      await assertion;

      expect(receivedSignal?.aborted).toBe(true);
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it('aborts a hung reportDownload fetch within the 15s timeout budget silently and clears its timer', async () => {
    vi.useFakeTimers();
    try {
      let receivedSignal: AbortSignal | undefined;
      const provider = createUnsplashProvider({
        state: createMemoryProviderState(),
        now: () => NOW,
        fetch: (_input, init) =>
          new Promise<Response>((_resolve, reject) => {
            receivedSignal = init?.signal ?? undefined;
            receivedSignal?.addEventListener(
              'abort',
              () => reject(new DOMException('Aborted', 'AbortError')),
              { once: true },
            );
          }),
      });

      const pending = provider.reportDownload('https://api.unsplash.com/photos/p1/download', 'demo-key');

      await vi.advanceTimersByTimeAsync(0);
      expect(receivedSignal).toBeDefined();
      expect(vi.getTimerCount()).toBe(1);

      await vi.advanceTimersByTimeAsync(15_000);
      await expect(pending).resolves.toBeUndefined();

      expect(receivedSignal?.aborted).toBe(true);
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('unsplash failure modes, rate limiting, pagination, and download reporting', () => {
  it('maps HTTP 403, HTTP 5xx, and malformed JSON to localized errors', async () => {
    const forbidden = createUnsplashProvider({
      state: createMemoryProviderState(),
      now: () => NOW,
      fetch: async () => new Response('rate limited', { status: 403 }),
    });
    await expect(
      forbidden.listCandidates(context('topic:wallpapers|popular')),
    ).rejects.toThrow(UNSPLASH_FORBIDDEN_MESSAGE);

    const serverError = createUnsplashProvider({
      state: createMemoryProviderState(),
      now: () => NOW,
      fetch: async () => new Response('bad gateway', { status: 502 }),
    });
    await expect(
      serverError.listCandidates(context('topic:wallpapers|popular')),
    ).rejects.toThrow('Unsplash 返回 502');

    const malformed = createUnsplashProvider({
      state: createMemoryProviderState(),
      now: () => NOW,
      fetch: async () =>
        new Response('<html>oops</html>', {
          status: 200,
          headers: { 'content-type': 'text/html' },
        }),
    });
    await expect(
      malformed.listCandidates(context('topic:wallpapers|popular')),
    ).rejects.toThrow('Unsplash 接口不可用');
  });

  it('persists X-Ratelimit-Remaining and pauses subsequent fetches when below 10', async () => {
    const state = createMemoryProviderState();
    const fetchMock = vi.fn(async () =>
      new Response(JSON.stringify([photo('r1')]), {
        status: 200,
        headers: {
          'content-type': 'application/json',
          'X-Ratelimit-Remaining': '8',
        },
      }),
    );
    const provider = createUnsplashProvider({ state, fetch: fetchMock, now: () => NOW });

    const first = await provider.listCandidates(context('topic:wallpapers|popular', { limit: 1 }));
    expect(first.map((candidate) => candidate.id)).toEqual(['us:r1']);
    await expect(state.get('unsplash_rate')).resolves.toMatchObject({
      lastRemaining: 8,
      lastRemainingAt: NOW,
    });

    await expect(
      provider.listCandidates(
        context('topic:wallpapers|popular', { limit: 1, excludeIds: new Set(['us:r1']) }),
      ),
    ).rejects.toThrow(UNSPLASH_RATE_MESSAGE);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('falls back to X-Total header for pagination when Link header is absent', async () => {
    const state = createMemoryProviderState();
    const provider = createUnsplashProvider({
      state,
      now: () => NOW,
      fetch: async () =>
        new Response(JSON.stringify([photo('t1')]), {
          status: 200,
          headers: {
            'content-type': 'application/json',
            'X-Total': '95',
          },
        }),
    });

    await provider.listCandidates(context('topic:wallpapers|popular', { limit: 1 }));
    await expect(state.get('wp_cursor:unsplash:topic:wallpapers|popular')).resolves.toEqual({
      nextPage: 2,
      totalPages: 4,
    });
  });

  it('prunes request timestamps older than 1 hour from the rate window', async () => {
    const state = createMemoryProviderState({
      unsplash_rate: {
        requests: Array.from({ length: 30 }, (_, index) => NOW - UNSPLASH_RATE_WINDOW_MS - index * 1000),
      },
    });
    const fetchMock = vi.fn(async () => topicResponse([photo('fresh')], 1));
    const provider = createUnsplashProvider({ state, fetch: fetchMock, now: () => NOW });

    const candidates = await provider.listCandidates(context('topic:wallpapers|popular', { limit: 1 }));
    expect(candidates.map((candidate) => candidate.id)).toEqual(['us:fresh']);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const rate = await state.get<{ requests: number[] }>('unsplash_rate');
    expect(rate?.requests).toEqual([NOW]);
  });

  it('returns an empty list without calling fetch when limit <= 0', async () => {
    const fetchMock = vi.fn(async () => topicResponse([photo('p1')], 1));
    const provider = createUnsplashProvider({
      state: createMemoryProviderState(),
      fetch: fetchMock,
      now: () => NOW,
    });

    await expect(
      provider.listCandidates(context('topic:wallpapers|popular', { limit: 0, apiKey: '' })),
    ).resolves.toEqual([]);
    await expect(
      provider.listCandidates(context('topic:wallpapers|popular', { limit: -1 })),
    ).resolves.toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('reportDownload sends authorized request on success and swallows failures silently', async () => {
    const seen: { url: string; auth?: string }[] = [];
    const fetchMock = vi
      .fn(async (input: string, init?: RequestInit) => {
        const headers = (init?.headers ?? {}) as Record<string, string>;
        seen.push({ url: input, auth: headers.Authorization });
        return new Response(JSON.stringify({ url: 'https://images.unsplash.com/p1' }), { status: 200 });
      })
      .mockImplementationOnce(async (input: string, init?: RequestInit) => {
        const headers = (init?.headers ?? {}) as Record<string, string>;
        seen.push({ url: input, auth: headers.Authorization });
        return new Response(JSON.stringify({ url: 'https://images.unsplash.com/p1' }), { status: 200 });
      })
      .mockImplementationOnce(async () => new Response('boom', { status: 500 }))
      .mockImplementationOnce(async () => {
        throw new TypeError('Failed to fetch');
      });

    const provider = createUnsplashProvider({
      state: createMemoryProviderState(),
      fetch: fetchMock,
      now: () => NOW,
    });

    await expect(
      provider.reportDownload('https://api.unsplash.com/photos/p1/download', 'demo-key'),
    ).resolves.toBeUndefined();
    expect(seen).toEqual([
      { url: 'https://api.unsplash.com/photos/p1/download', auth: 'Client-ID demo-key' },
    ]);

    // HTTP 500 and network failure both stay silent.
    await expect(
      provider.reportDownload('https://api.unsplash.com/photos/p2/download', 'demo-key'),
    ).resolves.toBeUndefined();
    await expect(
      provider.reportDownload('https://api.unsplash.com/photos/p3/download', 'demo-key'),
    ).resolves.toBeUndefined();
    expect(fetchMock).toHaveBeenCalledTimes(3);

    // Empty downloadLocation or apiKey is a no-op.
    await provider.reportDownload('', 'demo-key');
    await provider.reportDownload('https://api.unsplash.com/photos/p4/download', '   ');
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('does not burn hourly quota slots when fetch fails offline or times out', async () => {
    const state = createMemoryProviderState();
    const provider = createUnsplashProvider({
      state,
      now: () => NOW,
      fetch: async () => {
        throw new TypeError('Failed to fetch');
      },
    });

    for (let attempt = 0; attempt < 5; attempt += 1) {
      await expect(provider.listCandidates(context('topic:wallpapers|popular'))).rejects.toThrow(
        '网络不可用',
      );
    }

    await expect(state.get('unsplash_rate')).resolves.toBeUndefined();
  });

  it('persists HTTP 429 Retry-After cooldown, blocks during cooldown, and resumes after expiry', async () => {
    let clock = NOW;
    const state = createMemoryProviderState();
    const fetchMock = vi
      .fn<() => Promise<Response>>()
      .mockResolvedValueOnce(
        new Response('rate limited', {
          status: 429,
          headers: { 'Retry-After': '120' },
        }),
      )
      .mockResolvedValueOnce(topicResponse([photo('after-cooldown')], 1));

    const provider = createUnsplashProvider({
      state,
      fetch: fetchMock,
      now: () => clock,
    });

    await expect(provider.listCandidates(context('topic:wallpapers|popular'))).rejects.toThrow(
      UNSPLASH_RATE_MESSAGE,
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await expect(state.get('unsplash_rate')).resolves.toMatchObject({
      requests: [NOW],
      cooldownUntil: NOW + 120_000,
    });

    // Still inside cooldown -> blocked without calling fetch.
    clock = NOW + 60_000;
    await expect(provider.listCandidates(context('topic:wallpapers|popular'))).rejects.toThrow(
      UNSPLASH_RATE_MESSAGE,
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // After cooldown expires -> fetch resumes.
    clock = NOW + 120_001;
    const candidates = await provider.listCandidates(context('topic:wallpapers|popular', { limit: 1 }));
    expect(candidates.map((c) => c.id)).toEqual(['us:after-cooldown']);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
