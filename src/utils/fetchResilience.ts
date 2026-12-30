/**
 * Shared fetch resilience helpers:
 * - Per-request timeout with caller AbortSignal composition
 * - Bounded body readers for bytes, text, JSON, and image blobs
 * - RFC 9110 Retry-After header parsing (delta-seconds and HTTP-date) with safe cooldown bounds
 */

export const DEFAULT_FETCH_TIMEOUT_MS = 15_000;
export const DEFAULT_RETRY_AFTER_MS = 60_000;
export const MIN_RETRY_AFTER_MS = 5_000;
export const MAX_RETRY_AFTER_MS = 60 * 60 * 1000;

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export class FetchTimeoutError extends Error {
  constructor(message = '请求超时') {
    super(message);
    this.name = 'FetchTimeoutError';
  }
}

export class FetchAbortError extends Error {
  constructor(message = '请求已取消') {
    super(message);
    this.name = 'FetchAbortError';
  }
}

export class FetchStatusError extends Error {
  readonly status: number;

  constructor(status: number, message = `请求失败（HTTP ${status}）`) {
    super(message);
    this.name = 'FetchStatusError';
    this.status = status;
  }
}

export class ResponseTooLargeError extends Error {
  readonly maxBytes: number;

  constructor(maxBytes: number, message = '响应内容过大') {
    super(message);
    this.name = 'ResponseTooLargeError';
    this.maxBytes = maxBytes;
  }
}

export class InvalidJsonError extends Error {
  constructor(message = '响应 JSON 解析失败') {
    super(message);
    this.name = 'InvalidJsonError';
  }
}

export class InvalidContentTypeError extends Error {
  readonly contentType: string;

  constructor(contentType: string, message = '响应内容类型不支持') {
    super(message);
    this.name = 'InvalidContentTypeError';
    this.contentType = contentType;
  }
}

export interface FetchWithTimeoutOptions {
  timeoutMs?: number;
  fetchImpl?: FetchLike;
}

const defaultFetchImpl: FetchLike = (input, init) => fetch(input, init);

/**
 * Wraps `fetch` with a per-request timeout and optional caller `AbortSignal`.
 * Always cleans up its timer and abort listener when the request settles.
 */
export async function fetchWithTimeout(
  input: string,
  init: RequestInit = {},
  options: FetchWithTimeoutOptions = {},
): Promise<Response> {
  const timeoutMs = options.timeoutMs ?? DEFAULT_FETCH_TIMEOUT_MS;
  const fetchImpl = options.fetchImpl ?? defaultFetchImpl;
  const externalSignal = init.signal ?? undefined;

  if (externalSignal?.aborted) {
    throw new FetchAbortError();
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
    if (timedOut) {
      throw new FetchTimeoutError();
    }
    if (externalSignal?.aborted) {
      throw new FetchAbortError();
    }
    throw error;
  } finally {
    clearTimeout(timer);
    externalSignal?.removeEventListener('abort', forwardAbort);
  }
}

const cancelBodyQuietly = (response: Response) => {
  void response.body?.cancel?.().catch(() => undefined);
};

const assertOkAndContentLength = (response: Response, maxBytes: number) => {
  if (!response.ok) {
    cancelBodyQuietly(response);
    throw new FetchStatusError(response.status);
  }

  const contentLength = response.headers.get('content-length');
  if (contentLength !== null && contentLength.trim() !== '') {
    const declared = Number(contentLength);
    if (Number.isFinite(declared) && declared > maxBytes) {
      cancelBodyQuietly(response);
      throw new ResponseTooLargeError(maxBytes);
    }
  }
};

/**
 * Reads a response body as `Uint8Array` while enforcing HTTP 2xx status,
 * `Content-Length` bounds, and a hard streaming byte cap.
 */
export async function readBoundedBytes(
  response: Response,
  maxBytes: number,
): Promise<Uint8Array<ArrayBuffer>> {
  assertOkAndContentLength(response, maxBytes);

  if (response.body && typeof response.body.getReader === 'function') {
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (!value || value.byteLength === 0) continue;

        total += value.byteLength;
        if (total > maxBytes) {
          await reader.cancel().catch(() => undefined);
          throw new ResponseTooLargeError(maxBytes);
        }
        chunks.push(value);
      }
    } finally {
      reader.releaseLock();
    }

    const merged = new Uint8Array(new ArrayBuffer(total));
    let offset = 0;
    for (const chunk of chunks) {
      merged.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return merged;
  }

  const buffer = await response.arrayBuffer();
  if (buffer.byteLength > maxBytes) {
    throw new ResponseTooLargeError(maxBytes);
  }
  return new Uint8Array(buffer);
}

/** Reads a response body as UTF-8 text within `maxBytes`. */
export async function readBoundedText(response: Response, maxBytes: number): Promise<string> {
  const bytes = await readBoundedBytes(response, maxBytes);
  return new TextDecoder().decode(bytes);
}

/** Reads and parses a JSON response body within `maxBytes`. */
export async function readBoundedJson<T = unknown>(
  response: Response,
  maxBytes: number,
): Promise<T> {
  const text = await readBoundedText(response, maxBytes);
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new InvalidJsonError();
  }
}

/**
 * Reads an image `Blob` within `maxBytes`, rejecting non-OK responses and
 * explicitly non-image `Content-Type` headers before streaming the body.
 */
export async function readBoundedImageBlob(response: Response, maxBytes: number): Promise<Blob> {
  assertOkAndContentLength(response, maxBytes);

  const rawContentType = response.headers.get('content-type') ?? '';
  const mime = rawContentType.split(';')[0].trim().toLowerCase();
  if (mime && !mime.startsWith('image/')) {
    cancelBodyQuietly(response);
    throw new InvalidContentTypeError(mime);
  }

  const bytes = await readBoundedBytes(response, maxBytes);
  return new Blob([bytes], { type: mime });
}

export interface ParseRetryAfterOptions {
  now?: number;
  defaultMs?: number;
  minMs?: number;
  maxMs?: number;
}

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

/**
 * Parses an HTTP `Retry-After` header (delta-seconds or HTTP-date) into a
 * bounded cooldown duration in milliseconds.
 */
export function parseRetryAfterMs(
  header: string | null | undefined,
  options: ParseRetryAfterOptions = {},
): number {
  const now = options.now ?? Date.now();
  const minMs = options.minMs ?? MIN_RETRY_AFTER_MS;
  const maxMs = Math.max(minMs, options.maxMs ?? MAX_RETRY_AFTER_MS);
  const defaultMs = clamp(options.defaultMs ?? DEFAULT_RETRY_AFTER_MS, minMs, maxMs);

  const trimmed = header?.trim() ?? '';
  if (!trimmed) {
    return defaultMs;
  }

  if (/^-?\d+(\.\d+)?$/.test(trimmed)) {
    const seconds = Number(trimmed);
    if (!Number.isFinite(seconds)) return defaultMs;
    return clamp(Math.round(seconds * 1000), minMs, maxMs);
  }

  const parsedDate = Date.parse(trimmed);
  if (Number.isFinite(parsedDate)) {
    return clamp(parsedDate - now, minMs, maxMs);
  }

  return defaultMs;
}
