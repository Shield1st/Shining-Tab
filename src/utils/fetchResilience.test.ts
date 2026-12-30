import { describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_RETRY_AFTER_MS,
  FetchAbortError,
  FetchStatusError,
  FetchTimeoutError,
  fetchWithTimeout,
  InvalidContentTypeError,
  InvalidJsonError,
  MAX_RETRY_AFTER_MS,
  MIN_RETRY_AFTER_MS,
  parseRetryAfterMs,
  readBoundedBytes,
  readBoundedImageBlob,
  readBoundedJson,
  readBoundedText,
  ResponseTooLargeError,
} from './fetchResilience';

const createChunkedResponse = (
  chunks: Uint8Array[],
  init: ResponseInit = { status: 200 },
): Response => {
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks) {
        controller.enqueue(chunk);
      }
      controller.close();
    },
  });
  return new Response(stream, init);
};

describe('fetchWithTimeout', () => {
  it('resolves when fetch completes before timeout and clears timer', async () => {
    vi.useFakeTimers();
    try {
      const response = await fetchWithTimeout(
        'https://example.com/ok',
        {},
        {
          timeoutMs: 5_000,
          fetchImpl: async () => new Response('ok', { status: 200 }),
        },
      );
      expect(response.status).toBe(200);
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it('aborts hung request with FetchTimeoutError and clears timer', async () => {
    vi.useFakeTimers();
    try {
      let receivedSignal: AbortSignal | undefined;
      const pending = fetchWithTimeout(
        'https://example.com/slow',
        {},
        {
          timeoutMs: 2_000,
          fetchImpl: (_input, init) =>
            new Promise<Response>((_resolve, reject) => {
              receivedSignal = init?.signal ?? undefined;
              receivedSignal?.addEventListener(
                'abort',
                () => reject(new DOMException('Aborted', 'AbortError')),
                { once: true },
              );
            }),
        },
      );

      const assertion = expect(pending).rejects.toBeInstanceOf(FetchTimeoutError);
      await vi.advanceTimersByTimeAsync(2_000);
      await assertion;

      expect(receivedSignal?.aborted).toBe(true);
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it('throws FetchAbortError when caller signal is already aborted or aborts mid-flight', async () => {
    const preAborted = new AbortController();
    preAborted.abort();
    const fetchMock = vi.fn(async () => new Response('ok'));

    await expect(
      fetchWithTimeout('https://example.com/pre', { signal: preAborted.signal }, { fetchImpl: fetchMock }),
    ).rejects.toBeInstanceOf(FetchAbortError);
    expect(fetchMock).not.toHaveBeenCalled();

    const caller = new AbortController();
    let receivedSignal: AbortSignal | undefined;
    const pending = fetchWithTimeout(
      'https://example.com/mid',
      { signal: caller.signal },
      {
        timeoutMs: 10_000,
        fetchImpl: (_input, init) =>
          new Promise<Response>((_resolve, reject) => {
            receivedSignal = init?.signal ?? undefined;
            receivedSignal?.addEventListener(
              'abort',
              () => reject(new DOMException('Aborted', 'AbortError')),
              { once: true },
            );
          }),
      },
    );

    caller.abort();
    await expect(pending).rejects.toBeInstanceOf(FetchAbortError);
    expect(receivedSignal?.aborted).toBe(true);
  });
});

describe('bounded body readers', () => {
  it('rejects non-OK responses with FetchStatusError', async () => {
    await expect(readBoundedBytes(new Response('nope', { status: 503 }), 1024)).rejects.toMatchObject({
      name: 'FetchStatusError',
      status: 503,
    });
    await expect(readBoundedText(new Response('not found', { status: 404 }), 1024)).rejects.toBeInstanceOf(
      FetchStatusError,
    );
    await expect(readBoundedJson(new Response('{}', { status: 500 }), 1024)).rejects.toBeInstanceOf(
      FetchStatusError,
    );
    await expect(
      readBoundedImageBlob(new Response('err', { status: 403, headers: { 'content-type': 'image/png' } }), 1024),
    ).rejects.toBeInstanceOf(FetchStatusError);
  });

  it('rejects oversized Content-Length before streaming', async () => {
    const response = new Response('small', {
      status: 200,
      headers: { 'content-length': '2048' },
    });
    await expect(readBoundedText(response, 1024)).rejects.toBeInstanceOf(ResponseTooLargeError);
  });

  it('rejects oversized chunked streams without Content-Length', async () => {
    const response = createChunkedResponse([new Uint8Array(600), new Uint8Array(600)]);
    await expect(readBoundedBytes(response, 1000)).rejects.toBeInstanceOf(ResponseTooLargeError);
  });

  it('reads valid text and JSON within bounds and throws InvalidJsonError on malformed JSON', async () => {
    const okText = await readBoundedText(new Response('hello world', { status: 200 }), 100);
    expect(okText).toBe('hello world');

    const okJson = await readBoundedJson<{ ok: boolean }>(
      new Response(JSON.stringify({ ok: true }), { status: 200 }),
      100,
    );
    expect(okJson).toEqual({ ok: true });

    await expect(
      readBoundedJson(new Response('<html>not json</html>', { status: 200 }), 100),
    ).rejects.toBeInstanceOf(InvalidJsonError);
  });

  it('readBoundedImageBlob enforces image Content-Type and byte cap', async () => {
    const pngBytes = new Uint8Array(128).fill(7);
    const blob = await readBoundedImageBlob(
      new Response(pngBytes, { status: 200, headers: { 'content-type': 'image/png; charset=binary' } }),
      256,
    );
    expect(blob.type).toBe('image/png');
    expect(blob.size).toBe(128);

    await expect(
      readBoundedImageBlob(
        new Response('<html>oops</html>', { status: 200, headers: { 'content-type': 'text/html' } }),
        256,
      ),
    ).rejects.toBeInstanceOf(InvalidContentTypeError);

    const oversizedImage = createChunkedResponse(
      [new Uint8Array(200), new Uint8Array(200)],
      { status: 200, headers: { 'content-type': 'image/webp' } },
    );
    await expect(readBoundedImageBlob(oversizedImage, 300)).rejects.toBeInstanceOf(ResponseTooLargeError);
  });
});

describe('parseRetryAfterMs', () => {
  const NOW = 1_700_000_000_000;

  it('parses delta-seconds and clamps to min and max bounds', () => {
    expect(parseRetryAfterMs('120', { now: NOW })).toBe(120_000);
    expect(parseRetryAfterMs('0', { now: NOW })).toBe(MIN_RETRY_AFTER_MS);
    expect(parseRetryAfterMs('-30', { now: NOW })).toBe(MIN_RETRY_AFTER_MS);
    expect(parseRetryAfterMs('999999', { now: NOW })).toBe(MAX_RETRY_AFTER_MS);
  });

  it('parses HTTP-date headers and clamps past or far-future dates', () => {
    const future = new Date(NOW + 90_000).toUTCString();
    expect(parseRetryAfterMs(future, { now: NOW })).toBe(90_000);

    const past = new Date(NOW - 10_000).toUTCString();
    expect(parseRetryAfterMs(past, { now: NOW })).toBe(MIN_RETRY_AFTER_MS);

    const farFuture = new Date(NOW + 24 * 60 * 60 * 1000).toUTCString();
    expect(parseRetryAfterMs(farFuture, { now: NOW })).toBe(MAX_RETRY_AFTER_MS);
  });

  it('returns default cooldown when header is absent or malformed', () => {
    expect(parseRetryAfterMs(null, { now: NOW })).toBe(DEFAULT_RETRY_AFTER_MS);
    expect(parseRetryAfterMs('', { now: NOW })).toBe(DEFAULT_RETRY_AFTER_MS);
    expect(parseRetryAfterMs('not-a-valid-date', { now: NOW })).toBe(DEFAULT_RETRY_AFTER_MS);
  });
});
