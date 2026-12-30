// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  BADGE_COLOR_PRESETS,
  EMOJI_GLASS_BG_ID,
  SHORTCUT_EMOJI_PRESETS,
  clampBadgeText,
  clampShortcutEmoji,
  fetchBestShortcutIcon,
  getGoogleFaviconUrl,
  getShortcutBadgeText,
  getShortcutIconCandidates,
  resolveShortcutBg,
  resolveShortcutDisplayTitle,
} from './shortcutHelpers';

const validIconBytes = new Uint8Array(128).fill(1);

const createImageResponse = (bytes: Uint8Array = validIconBytes, headers: HeadersInit = {}): Response =>
  new Response(bytes as BlobPart, {
    status: 200,
    headers: { 'content-type': 'image/png', ...headers },
  });

describe('shortcutHelpers', () => {
  beforeEach(() => {
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:icon-test');
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);

    class ValidIconImage {
      naturalWidth = 64;
      naturalHeight = 64;
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      set src(_value: string) {
        queueMicrotask(() => this.onload?.());
      }
    }
    vi.stubGlobal('Image', ValidIconImage);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('keeps Google Favicon as the primary candidate for a site URL', () => {
    const candidates = getShortcutIconCandidates('https://example.com/path');
    expect(candidates[0]).toBe(getGoogleFaviconUrl('https://example.com/path'));
    expect(candidates[1]).toBe('https://example.com/favicon.ico');
  });

  it('falls back to the next candidate when the first candidate stalls past timeout', async () => {
    vi.useFakeTimers();
    const seen: string[] = [];

    const fetchMock = vi.fn((input: string, init?: RequestInit) => {
      seen.push(input);
      if (seen.length === 1) {
        return new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener(
            'abort',
            () => reject(new DOMException('Aborted', 'AbortError')),
            { once: true },
          );
        });
      }
      return Promise.resolve(createImageResponse());
    });

    const pending = fetchBestShortcutIcon('https://example.com', undefined, {
      timeoutMs: 2_000,
      fetchImpl: fetchMock,
    });

    await vi.advanceTimersByTimeAsync(2_000);
    await vi.runAllTimersAsync();
    const result = await pending;

    expect(seen).toHaveLength(2);
    expect(seen[0]).toContain('t2.gstatic.com/faviconV2');
    expect(seen[1]).toBe('https://example.com/favicon.ico');
    expect(result).toMatch(/^data:image\/png;base64,/);
  });

  it('falls back to the next candidate when the first candidate exceeds the byte cap', async () => {
    const seen: string[] = [];
    const fetchMock = vi.fn(async (input: string) => {
      seen.push(input);
      if (seen.length === 1) {
        return createImageResponse(new Uint8Array(1024).fill(2), { 'content-length': '1024' });
      }
      return createImageResponse(validIconBytes);
    });

    const result = await fetchBestShortcutIcon('https://example.com', undefined, {
      maxBytes: 256,
      fetchImpl: fetchMock,
    });

    expect(seen).toHaveLength(2);
    expect(result).toMatch(/^data:image\/png;base64,/);
  });

  it('stops immediately without trying subsequent candidates when caller aborts', async () => {
    const controller = new AbortController();
    const seen: string[] = [];
    const fetchMock = vi.fn((input: string, init?: RequestInit) => {
      seen.push(input);
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener(
          'abort',
          () => reject(new DOMException('Aborted', 'AbortError')),
          { once: true },
        );
      });
    });

    const pending = fetchBestShortcutIcon('https://example.com', undefined, {
      signal: controller.signal,
      timeoutMs: 10_000,
      fetchImpl: fetchMock,
    });

    controller.abort();
    const result = await pending;

    expect(result).toBeNull();
    expect(seen).toHaveLength(1);
  });

  it('clamps badge text to 1-4 characters and falls back to title initial when empty', () => {
    expect(clampBadgeText('  CI/CD  ')).toBe('CI/C');
    expect(clampBadgeText('构建平台测试')).toBe('构建平台');
    expect(clampBadgeText('  ')).toBe('');
    expect(getShortcutBadgeText('OPS', 'Operations')).toBe('OPS');
    expect(getShortcutBadgeText('', 'GitHub')).toBe('G');
  });

  it('clamps custom emoji input to a single grapheme cluster and exposes curated presets', () => {
    expect(BADGE_COLOR_PRESETS.length).toBeGreaterThanOrEqual(8);
    expect(SHORTCUT_EMOJI_PRESETS.length).toBeGreaterThanOrEqual(16);
    expect(clampShortcutEmoji(' 🚀📚 ')).toBe('🚀');
    expect(clampShortcutEmoji('🛠️🔥')).toBe('🛠️');
    expect(clampShortcutEmoji('')).toBe('');
  });

  it('resolves preset gradients, hex colors, and emoji glass backdrop', () => {
    const emerald = resolveShortcutBg('emerald', 'text', 'Test');
    expect(emerald.className).toContain('bg-gradient-to-br');
    expect(emerald.className).toContain('from-emerald-400');

    const hex = resolveShortcutBg('#112233', 'text', 'Test');
    expect(hex.style).toEqual({ backgroundColor: '#112233' });

    const glass = resolveShortcutBg(EMOJI_GLASS_BG_ID, 'emoji', 'Test');
    expect(glass.className).toContain('backdrop-blur-md');

    const tintedEmoji = resolveShortcutBg('rose', 'emoji', 'Test');
    expect(tintedEmoji.className).toContain('from-rose-400');
  });

  it('skips non-http(s) preferredIconUrl and siteUrl in getShortcutIconCandidates', () => {
    expect(
      getShortcutIconCandidates('https://example.com', 'javascript:alert(1)'),
    ).toEqual([
      getGoogleFaviconUrl('https://example.com'),
      'https://example.com/favicon.ico',
    ]);

    expect(
      getShortcutIconCandidates('https://example.com', 'data:image/svg+xml;base64,PHN2Zy8+'),
    ).toEqual([
      getGoogleFaviconUrl('https://example.com'),
      'https://example.com/favicon.ico',
    ]);

    expect(getShortcutIconCandidates('javascript:alert(1)', 'file:///etc/passwd')).toEqual([]);
    expect(getGoogleFaviconUrl('javascript:alert(1)')).toBeNull();
  });

  it('rejects image/svg+xml blobs and falls back to the next raster icon candidate', async () => {
    const seen: string[] = [];
    const svgBytes = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');

    const fetchMock = vi.fn(async (input: string) => {
      seen.push(input);
      if (seen.length === 1) {
        return new Response(svgBytes, {
          status: 200,
          headers: { 'content-type': 'image/svg+xml' },
        });
      }
      return createImageResponse(validIconBytes);
    });

    const result = await fetchBestShortcutIcon('https://example.com', 'https://cdn.example.com/icon.svg', {
      fetchImpl: fetchMock,
    });

    expect(seen).toHaveLength(2);
    expect(seen[0]).toBe('https://cdn.example.com/icon.svg');
    expect(result).toMatch(/^data:image\/png;base64,/);
  });

  it('resolves hostname fallback display titles for URLs, bare domains, and invalid inputs', () => {
    expect(resolveShortcutDisplayTitle('GitHub', 'https://example.com')).toBe('GitHub');
    expect(resolveShortcutDisplayTitle('', 'https://github.com')).toBe('github.com');
    expect(resolveShortcutDisplayTitle('', 'https://www.bilibili.com/video/BV1')).toBe('bilibili.com');
    expect(resolveShortcutDisplayTitle('', 'https://www.example.com:8080/docs?q=1')).toBe('example.com');
    expect(resolveShortcutDisplayTitle('', 'github.com')).toBe('github.com');
    expect(resolveShortcutDisplayTitle('', 'www.example.com/path')).toBe('example.com');
    expect(resolveShortcutDisplayTitle('', '测试站点')).toBe('测试站点');
    expect(resolveShortcutDisplayTitle('', 'https://')).toBe('');
    expect(resolveShortcutDisplayTitle('', 'http://')).toBe('');
    expect(resolveShortcutDisplayTitle('', 'not a url')).toBe('not a url');
    expect(resolveShortcutDisplayTitle('', '   ')).toBe('');

    expect(getShortcutBadgeText('', resolveShortcutDisplayTitle('', 'https://github.com') || '?')).toBe('G');
    expect(getShortcutBadgeText('', resolveShortcutDisplayTitle('', 'https://www.bilibili.com') || '?')).toBe('B');
    expect(getShortcutBadgeText('', resolveShortcutDisplayTitle('', 'https://www.example.com') || '?')).toBe('E');
    expect(getShortcutBadgeText('', resolveShortcutDisplayTitle('', 'https://') || '?')).toBe('?');
  });
});
