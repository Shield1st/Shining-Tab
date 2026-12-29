/**
 * Bounded per-request timeout wrapper for remote wallpaper providers.
 *
 * Combines an internal timer with an optional caller-provided AbortSignal and always
 * clears its timer and abort listener when the request settles.
 */
export const PROVIDER_FETCH_TIMEOUT_MS = 15_000;

export class FetchTimeoutError extends Error {
  constructor(message = '请求超时') {
    super(message);
    this.name = 'FetchTimeoutError';
  }
}

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export async function fetchWithTimeout(
  fetchImpl: FetchLike,
  input: string,
  init: RequestInit = {},
  timeoutMs: number = PROVIDER_FETCH_TIMEOUT_MS,
): Promise<Response> {
  const externalSignal = init.signal ?? undefined;
  if (externalSignal?.aborted) {
    throw new FetchTimeoutError();
  }

  const controller = new AbortController();
  let timedOut = false;

  const forwardAbort = () => controller.abort(externalSignal?.reason);
  externalSignal?.addEventListener('abort', forwardAbort, { once: true });

  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort(new FetchTimeoutError());
  }, timeoutMs);

  try {
    return await fetchImpl(input, { ...init, signal: controller.signal });
  } catch (error) {
    if (timedOut || externalSignal?.aborted) {
      throw new FetchTimeoutError();
    }
    throw error;
  } finally {
    clearTimeout(timer);
    externalSignal?.removeEventListener('abort', forwardAbort);
  }
}
