import { describe, expect, it, vi } from 'vitest';
import { createMemoryProviderState } from '../providerState';
import { createWallhavenProvider, WALLHAVEN_MAX_BYTES } from './wallhaven';

const item = (id: string, overrides: Record<string, unknown> = {}) => ({
  id,
  url: `https://wallhaven.cc/w/${id}`,
  path: `https://w.wallhaven.cc/full/${id}.jpg`,
  dimension_x: 3840,
  dimension_y: 2160,
  file_size: 4_000_000,
  ...overrides,
});

const jsonResponse = (body: unknown): Response =>
  new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  });

const pageResponse = (items: unknown[], lastPage = 1): Response =>
  jsonResponse({ data: items, meta: { last_page: lastPage } });

const context = (overrides: { query?: string; limit?: number; excludeIds?: Set<string> } = {}) => ({
  sourceKey: 'wallhaven:landscape|1m',
  query: overrides.query ?? 'landscape|1M',
  excludeIds: overrides.excludeIds ?? new Set<string>(),
  limit: overrides.limit ?? 10,
});

describe('createWallhavenProvider', () => {
  it('W-15 filters oversized files and requests 4K SFW toplist parameters', async () => {
    const requested: string[] = [];
    const provider = createWallhavenProvider({
      state: createMemoryProviderState(),
      fetch: async (input) => {
        requested.push(input);
        return pageResponse([
          item('good1'),
          item('too-big', { file_size: WALLHAVEN_MAX_BYTES + 1 }),
          item('good2'),
        ]);
      },
    });

    const candidates = await provider.listCandidates(context());

    expect(candidates.map((candidate) => candidate.id)).toEqual(['wh:good1', 'wh:good2']);
    expect(candidates[0]).toMatchObject({
      source: 'wallhaven',
      sourceKey: 'wallhaven:landscape|1m',
      width: 3840,
      height: 2160,
      bytes: 4_000_000,
    });
    expect(candidates[0].downloadUrl).toBe('https://w.wallhaven.cc/full/good1.jpg');
    expect(candidates[0].pageUrl).toBe('https://wallhaven.cc/w/good1');

    expect(requested).toHaveLength(1);
    const url = new URL(requested[0]);
    expect(url.searchParams.get('q')).toBe('landscape');
    expect(url.searchParams.get('atleast')).toBe('3840x2160');
    expect(url.searchParams.get('purity')).toBe('100');
    expect(url.searchParams.get('categories')).toBe('100');
    expect(url.searchParams.get('ratios')).toBe('16x9');
    expect(url.searchParams.get('sorting')).toBe('toplist');
    expect(url.searchParams.get('topRange')).toBe('1M');
    expect(url.searchParams.get('page')).toBe('1');
  });

  it('W-15 maps HTTP 429 and other errors to Chinese messages', async () => {
    const rateLimited = createWallhavenProvider({
      state: createMemoryProviderState(),
      fetch: async () => new Response('slow down', { status: 429 }),
    });
    await expect(rateLimited.listCandidates(context())).rejects.toThrow('Wallhaven 请求过于频繁');

    const failing = createWallhavenProvider({
      state: createMemoryProviderState(),
      fetch: async () => new Response('boom', { status: 500 }),
    });
    await expect(failing.listCandidates(context())).rejects.toThrow('Wallhaven 返回 500');
  });

  it('K-04 walks pages sequentially for the requested range without shuffling, then wraps', async () => {
    const requested: URL[] = [];
    const pages: Record<string, unknown[]> = { '1': [item('a1')], '2': [item('b1')] };
    const state = createMemoryProviderState();
    const provider = createWallhavenProvider({
      state,
      fetch: async (input) => {
        const url = new URL(input);
        requested.push(url);
        return pageResponse(pages[url.searchParams.get('page') ?? '1'] ?? [], 2);
      },
    });

    const first = await provider.listCandidates(context({ query: 'landscape|1w', limit: 1 }));
    expect(first.map((candidate) => candidate.id)).toEqual(['wh:a1']);

    // A fresh instance keeps the cursor: page 2 next.
    const replay = createWallhavenProvider({
      state,
      fetch: async (input) => {
        const url = new URL(input);
        requested.push(url);
        return pageResponse(pages[url.searchParams.get('page') ?? '1'] ?? [], 2);
      },
    });
    const second = await replay.listCandidates(
      context({ query: 'landscape|1w', limit: 1, excludeIds: new Set(['wh:a1']) }),
    );
    expect(second.map((candidate) => candidate.id)).toEqual(['wh:b1']);

    // Last page done → back to page 1 (both pages are excluded now, so it also tops up once).
    await replay.listCandidates(
      context({ query: 'landscape|1w', limit: 1, excludeIds: new Set(['wh:a1', 'wh:b1']) }),
    );

    expect(requested.map((url) => url.searchParams.get('page'))).toEqual(['1', '2', '1', '2']);
    for (const url of requested) {
      expect(url.searchParams.get('topRange')).toBe('1w');
      expect(url.searchParams.get('sorting')).toBe('toplist');
    }
  });

  it('K-04 tops up from the next page once when the first page cannot fill the limit', async () => {
    const requested: string[] = [];
    const provider = createWallhavenProvider({
      state: createMemoryProviderState(),
      fetch: async (input) => {
        const url = new URL(input);
        requested.push(url.searchParams.get('page') ?? '');
        return pageResponse(
          url.searchParams.get('page') === '1' ? [item('a1')] : [item('b1'), item('b2')],
          5,
        );
      },
    });

    const candidates = await provider.listCandidates(context({ limit: 3 }));

    expect(candidates.map((candidate) => candidate.id)).toEqual(['wh:a1', 'wh:b1', 'wh:b2']);
    expect(requested).toEqual(['1', '2']);
  });

  it('K-04b keeps a whole page in the candidate cache so refills do not skip ranked images', async () => {
    const requested: string[] = [];
    const pageItems = (start: number) =>
      Array.from({ length: 24 }, (_, index) => item(`w${start + index}`));
    const provider = createWallhavenProvider({
      state: createMemoryProviderState(),
      fetch: async (input) => {
        const url = new URL(input);
        const page = url.searchParams.get('page') ?? '1';
        requested.push(page);
        return pageResponse(page === '1' ? pageItems(1) : pageItems(25), 2);
      },
    });

    const excludeIds = new Set<string>();
    const batches: string[][] = [];
    for (let call = 0; call < 8; call += 1) {
      const candidates = await provider.listCandidates(context({ limit: 3, excludeIds }));
      for (const candidate of candidates) excludeIds.add(candidate.id);
      batches.push(candidates.map((candidate) => candidate.id));
    }

    expect(batches.flat()).toEqual(
      Array.from({ length: 24 }, (_, index) => `wh:w${index + 1}`),
    );
    expect(requested).toEqual(['1']);

    const ninth = await provider.listCandidates(context({ limit: 3, excludeIds }));
    expect(ninth.map((candidate) => candidate.id)).toEqual(['wh:w25', 'wh:w26', 'wh:w27']);
    expect(requested).toEqual(['1', '2']);
  });
});

describe('wallhaven network failure copy', () => {
  it('B13 reports a fetch-level failure as 网络不可用', async () => {
    const provider = createWallhavenProvider({
      state: createMemoryProviderState(),
      fetch: async () => {
        throw new TypeError('Failed to fetch');
      },
    });
    await expect(provider.listCandidates(context())).rejects.toThrow('网络不可用');
  });

  it('aborts a hung fetch within the 15s provider timeout budget and clears its timer', async () => {
    vi.useFakeTimers();
    try {
      let receivedSignal: AbortSignal | undefined;
      const provider = createWallhavenProvider({
        state: createMemoryProviderState(),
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

      const pending = provider.listCandidates(context());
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
});
