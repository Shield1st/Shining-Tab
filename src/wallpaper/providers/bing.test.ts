import { describe, expect, it, vi } from 'vitest';
import { createBingProvider } from './bing';

const jsonResponse = (body: unknown): Response =>
  new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  });

const image = (startdate: string, overrides: Record<string, unknown> = {}) => ({
  startdate,
  urlbase: `/th?id=OHR.${startdate}_ZH-CN`,
  copyright: `Copyright ${startdate} (© Author)`,
  copyrightlink: `https://www.bing.com/search?q=${startdate}`,
  ...overrides,
});

const context = (
  overrides: { query?: string; sourceKey?: string; excludeIds?: Set<string>; limit?: number } = {},
) => ({
  sourceKey: overrides.sourceKey ?? 'bing:zh-cn',
  query: overrides.query ?? 'zh-CN',
  excludeIds: overrides.excludeIds ?? new Set<string>(),
  limit: overrides.limit ?? 10,
});

const providerFor = (fetchMock: (input: string, init?: RequestInit) => Promise<Response>) =>
  createBingProvider({ fetch: fetchMock });

describe('bingProvider', () => {
  it('W-14 merges both windows, dedupes by startdate, sorts newest first', async () => {
    const windows: Record<string, unknown[]> = {
      '0': [image('20261116'), image('20261115', { title: '官方标题' })],
      '7': [image('20261115'), image('20261114', { title: '', copyright: '只到逗号，后面' })],
    };
    const fetchMock = vi.fn(async (input: string) => {
      const idx = new URL(input).searchParams.get('idx') ?? '0';
      return jsonResponse({ images: windows[idx] });
    });

    const candidates = await providerFor(fetchMock).listCandidates(context());

    expect(candidates.map((candidate) => candidate.id)).toEqual([
      'bing:20261116',
      'bing:20261115',
      'bing:20261114',
    ]);
    expect(candidates[0]).toMatchObject({
      source: 'bing',
      sourceKey: 'bing:zh-cn',
      publishedAt: '20261116',
      width: 3840,
      height: 2160,
    });
    expect(candidates[0].downloadUrl.endsWith('_UHD.jpg')).toBe(true);
    expect(candidates[0].pageUrl).toContain('bing.com/search');
    expect(candidates[0].title).toBe('Copyright 20261116');
    expect(candidates[1].title).toBe('官方标题');
    expect(candidates[2].title).toBe('只到逗号');

    expect(fetchMock).toHaveBeenCalledTimes(2);
    for (const call of fetchMock.mock.calls) {
      const url = new URL(call[0]);
      expect(url.searchParams.get('mkt')).toBe('zh-CN');
      expect(url.searchParams.get('n')).toBe('8');
    }
    const indexes = fetchMock.mock.calls.map((call) => new URL(call[0]).searchParams.get('idx'));
    expect(indexes.sort()).toEqual(['0', '7']);
  });

  it('W-14 applies excludeIds and limit after sorting', async () => {
    const fetchMock = vi.fn(async (input: string) => {
      const idx = new URL(input).searchParams.get('idx');
      return jsonResponse({
        images: idx === '0' ? [image('20261116'), image('20261115')] : [image('20261114')],
      });
    });

    const candidates = await providerFor(fetchMock).listCandidates(
      context({ excludeIds: new Set(['bing:20261116']), limit: 1 }),
    );

    expect(candidates).toHaveLength(1);
    expect(candidates[0].id).toBe('bing:20261115');
  });

  it('W-14 tolerates one failing window', async () => {
    const fetchMock = vi.fn(async (input: string) => {
      const idx = new URL(input).searchParams.get('idx');
      if (idx === '7') return new Response('boom', { status: 500 });
      return jsonResponse({ images: [image('20261116')] });
    });

    const candidates = await providerFor(fetchMock).listCandidates(context());
    expect(candidates.map((candidate) => candidate.id)).toEqual(['bing:20261116']);
  });

  it('W-14 reports 网络不可用 when both requests reject', async () => {
    const fetchMock = vi.fn(async () => {
      throw new TypeError('Failed to fetch');
    });

    await expect(providerFor(fetchMock).listCandidates(context())).rejects.toThrow('网络不可用');
  });

  it('W-14 reports Bing 接口不可用 when both responses are errors', async () => {
    const fetchMock = vi.fn(async () => new Response('nope', { status: 500 }));

    await expect(providerFor(fetchMock).listCandidates(context())).rejects.toThrow('Bing 接口不可用');
  });

  it('X-04 en-US reads www.bing.com and keeps the market in the id; zh-CN reads cn.bing.com', async () => {
    const requested: string[] = [];
    const fetchMock = async (input: string) => {
      requested.push(input);
      return jsonResponse({ images: [image('20261116'), image('20261115')] });
    };
    const provider = providerFor(fetchMock);

    const global = await provider.listCandidates(
      context({ query: 'en-US', sourceKey: 'bing:en-us' }),
    );
    expect(global.map((candidate) => candidate.id)).toEqual([
      'bing:en-US:20261116',
      'bing:en-US:20261115',
    ]);
    expect(global[0].sourceKey).toBe('bing:en-us');
    expect(global[0].downloadUrl).toBe('https://www.bing.com/th?id=OHR.20261116_ZH-CN_UHD.jpg');
    for (const url of requested) {
      const parsed = new URL(url);
      expect(parsed.origin).toBe('https://www.bing.com');
      expect(parsed.searchParams.get('mkt')).toBe('en-US');
    }

    requested.length = 0;
    const china = await provider.listCandidates(context());
    expect(china.map((candidate) => candidate.id)).toEqual(['bing:20261116', 'bing:20261115']);
    expect(china[0].downloadUrl).toBe('https://cn.bing.com/th?id=OHR.20261116_ZH-CN_UHD.jpg');
    for (const url of requested) {
      const parsed = new URL(url);
      expect(parsed.origin).toBe('https://cn.bing.com');
      expect(parsed.searchParams.get('mkt')).toBe('zh-CN');
    }
  });

  it('aborts a hung fetch within the 15s provider timeout budget and clears its timer', async () => {
    vi.useFakeTimers();
    try {
      const signals: AbortSignal[] = [];
      const fetchMock = vi.fn(
        (_input: string, init?: RequestInit) =>
          new Promise<Response>((_resolve, reject) => {
            const signal = init?.signal;
            if (signal) {
              signals.push(signal);
              signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), {
                once: true,
              });
            }
          }),
      );
      const provider = createBingProvider({ fetch: fetchMock });

      const pending = provider.listCandidates(context());
      const assertion = expect(pending).rejects.toThrow('请求超时');

      expect(signals).toHaveLength(2);
      expect(vi.getTimerCount()).toBe(2);

      await vi.advanceTimersByTimeAsync(15_000);
      await assertion;

      expect(signals.every((signal) => signal.aborted)).toBe(true);
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it('clears timeout timers immediately when fetch succeeds', async () => {
    vi.useFakeTimers();
    try {
      const fetchMock = vi.fn(async () => jsonResponse({ images: [image('20261116')] }));
      const provider = createBingProvider({ fetch: fetchMock });

      const candidates = await provider.listCandidates(context());
      expect(candidates).toHaveLength(1);
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it('reports Bing 接口不可用 when both windows return malformed JSON', async () => {
    const fetchMock = vi.fn(
      async () =>
        new Response('<html>502 Bad Gateway</html>', {
          status: 200,
          headers: { 'content-type': 'text/html' },
        }),
    );

    await expect(providerFor(fetchMock).listCandidates(context())).rejects.toThrow('Bing 接口不可用');
  });

  it('reports Bing 接口不可用 when both windows return non-array images', async () => {
    const fetchMock = vi.fn(async () => jsonResponse({ images: { bad: true } }));

    await expect(providerFor(fetchMock).listCandidates(context())).rejects.toThrow('Bing 接口不可用');
  });

  it('reports Bing 接口不可用 when one window fails with network error and the other fails with HTTP error', async () => {
    const fetchMock = vi.fn(async (input: string) => {
      const idx = new URL(input).searchParams.get('idx');
      if (idx === '0') throw new TypeError('Failed to fetch');
      return new Response('unavailable', { status: 503 });
    });

    await expect(providerFor(fetchMock).listCandidates(context())).rejects.toThrow('Bing 接口不可用');
  });

  it('skips entries missing startdate or urlbase and non-record items', async () => {
    const fetchMock = vi.fn(async (input: string) => {
      const idx = new URL(input).searchParams.get('idx');
      if (idx === '7') return jsonResponse({ images: [] });
      return jsonResponse({
        images: [
          null,
          'bad',
          { urlbase: '/th?id=missing-date' },
          { startdate: '20261116' },
          { startdate: '', urlbase: '/th?id=empty-date' },
          { startdate: '20261115', urlbase: '' },
          image('20261114'),
        ],
      });
    });

    const candidates = await providerFor(fetchMock).listCandidates(context());
    expect(candidates.map((candidate) => candidate.id)).toEqual(['bing:20261114']);
  });

  it('returns an empty list without calling fetch when limit <= 0', async () => {
    const fetchMock = vi.fn(async () => jsonResponse({ images: [image('20261116')] }));

    await expect(providerFor(fetchMock).listCandidates(context({ limit: 0 }))).resolves.toEqual([]);
    await expect(providerFor(fetchMock).listCandidates(context({ limit: -2 }))).resolves.toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
