import { describe, expect, it } from 'vitest';
import { createMemoryProviderState } from '../providerState';
import type { RemoteCandidate } from '../types';
import { CANDIDATES_MAX, CANDIDATES_TTL_MS, createCandidateCache } from './candidateCache';

const NOW = 1_700_000_000_000;

const page = (pageNumber: number, size = 30): RemoteCandidate[] =>
  Array.from({ length: size }, (_, index) => ({
    id: `p${pageNumber}-${String(index).padStart(2, '0')}`,
    source: 'wallhaven',
    sourceKey: 'wallhaven:landscape|1m',
    downloadUrl: `https://example.test/p${pageNumber}-${index}.jpg`,
  }));

const createCache = () =>
  createCandidateCache({
    state: createMemoryProviderState(),
    now: () => NOW,
    prefix: 'test_candidates:',
  });

describe('candidate cache', () => {
  it('B5 keeps every unconsumed candidate from the first three pages after four appends', async () => {
    expect(CANDIDATES_MAX).toBe(90);
    const cache = createCache();
    const firstPage = page(1);
    const consumed = new Set(firstPage.slice(0, 10).map((candidate) => candidate.id));

    await cache.append('wallhaven:landscape|1m', firstPage, consumed);
    await cache.append('wallhaven:landscape|1m', page(2), consumed);
    await cache.append('wallhaven:landscape|1m', page(3), consumed);
    const pool = await cache.append('wallhaven:landscape|1m', page(4), consumed);

    expect(pool).toHaveLength(90);
    const ids = new Set(pool.map((candidate) => candidate.id));
    for (const candidate of firstPage.slice(10)) expect(ids.has(candidate.id)).toBe(true);
    for (const candidate of [...page(2), ...page(3)]) expect(ids.has(candidate.id)).toBe(true);
    for (const candidate of page(4).slice(0, 10)) expect(ids.has(candidate.id)).toBe(true);
    for (const id of consumed) expect(ids.has(id)).toBe(false);
  });

  it('B5 drops known ids even when the pool is below the cap', async () => {
    const cache = createCache();
    const first = page(1, 4);
    await cache.append('k', first, new Set([first[0].id, first[1].id]));
    expect((await cache.read('k')).map((candidate) => candidate.id)).toEqual([
      first[2].id,
      first[3].id,
    ]);
  });

  it('B5 dedupes by id and expires after 24 hours', async () => {
    const state = createMemoryProviderState();
    let now = NOW;
    const cache = createCandidateCache({ state, now: () => now, prefix: 'test_candidates:' });
    const first = page(1, 2);

    await cache.append('k', first);
    const deduped = await cache.append('k', [first[1], page(2, 1)[0]]);
    expect(deduped.map((candidate) => candidate.id)).toEqual([first[0].id, first[1].id, 'p2-00']);

    now += CANDIDATES_TTL_MS + 1;
    expect(await cache.read('k')).toEqual([]);
  });
});
