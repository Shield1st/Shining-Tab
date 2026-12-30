/**
 * Bounded per-request timeout wrapper for remote wallpaper providers.
 * Delegates to the shared resilience utility in `src/utils/fetchResilience.ts`.
 */
import {
  DEFAULT_FETCH_TIMEOUT_MS,
  fetchWithTimeout as sharedFetchWithTimeout,
  FetchTimeoutError,
  type FetchLike,
} from '../../utils/fetchResilience';

export const PROVIDER_FETCH_TIMEOUT_MS = DEFAULT_FETCH_TIMEOUT_MS;
export { FetchTimeoutError, type FetchLike };

export function fetchWithTimeout(
  fetchImpl: FetchLike,
  input: string,
  init: RequestInit = {},
  timeoutMs: number = PROVIDER_FETCH_TIMEOUT_MS,
): Promise<Response> {
  return sharedFetchWithTimeout(input, init, { fetchImpl, timeoutMs });
}
