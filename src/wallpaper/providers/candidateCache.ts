/**
 * Shared candidate cache for the remote wallpaper providers (docs/redesign/DESIGN.md §11.2, §12.1).
 *
 * One list request buys a whole page of candidates; they are kept per sourceKey for 24 h and
 * served before any request, so pagination never throws away unused images. Order inside the
 * cache is API order (= ranking order).
 */
import type { ProviderStateStore } from '../providerState';
import type { RemoteCandidate } from '../types';
import { isRecord } from '../../utils/record';

export const CANDIDATES_MAX = 90;
export const CANDIDATES_TTL_MS = 24 * 60 * 60 * 1000;

interface CandidateCache {
  fetchedAt: number;
  items: RemoteCandidate[];
}

export interface CandidateCacheStore {
  /** Cached candidates for `sourceKey`, oldest first; expired caches read as empty. */
  read(sourceKey: string): Promise<RemoteCandidate[]>;
  /**
   * Appends `fresh` (deduped by id), drops already-known ids from `excludeIds`, and trims the pool
   * to 90 without ever discarding the highest-ranked unconsumed candidates (the head of the list).
   */
  append(
    sourceKey: string,
    fresh: RemoteCandidate[],
    excludeIds?: Iterable<string>,
  ): Promise<RemoteCandidate[]>;
}

const isCandidate = (value: unknown): value is RemoteCandidate =>
  isRecord(value) && typeof value.id === 'string' && typeof value.downloadUrl === 'string';

export const createCandidateCache = (options: {
  state: ProviderStateStore;
  now: () => number;
  prefix: string;
}): CandidateCacheStore => {
  const read = async (sourceKey: string): Promise<RemoteCandidate[]> => {
    const cached = await options.state.get<CandidateCache>(options.prefix + sourceKey);
    if (!cached || typeof cached.fetchedAt !== 'number' || !Array.isArray(cached.items)) return [];
    if (options.now() - cached.fetchedAt > CANDIDATES_TTL_MS) return [];
    return cached.items.filter(isCandidate);
  };

  const append = async (
    sourceKey: string,
    fresh: RemoteCandidate[],
    excludeIds: Iterable<string> = [],
  ): Promise<RemoteCandidate[]> => {
    const seen = new Set<string>();
    let items: RemoteCandidate[] = [];
    for (const candidate of [...(await read(sourceKey)), ...fresh]) {
      if (seen.has(candidate.id)) continue;
      seen.add(candidate.id);
      items.push(candidate);
    }
    // Already downloaded / banned / known ids are the only safe eviction targets.
    const excluded = new Set(excludeIds);
    if (excluded.size > 0) items = items.filter((candidate) => !excluded.has(candidate.id));
    // A page always ranks below the cached pages before it, so keep the head: dropping the tail
    // never skips a higher-ranked image (DESIGN §12.1).
    if (items.length > CANDIDATES_MAX) items = items.slice(0, CANDIDATES_MAX);
    await options.state.set<CandidateCache>(options.prefix + sourceKey, {
      fetchedAt: options.now(),
      items,
    });
    return items;
  };

  return { read, append };
};
