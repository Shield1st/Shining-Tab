import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  MAX_SHORTCUT_ICON_BYTES,
  SAFE_RASTER_ICON_ACCEPT,
  SAFE_RASTER_ICON_MIME_TYPES,
  isAllowedRasterIconMime,
  normalizeShortcutUrl,
  openExternalUrl,
  sanitizeHttpUrl,
  sanitizeRasterIconDataUrl,
  validateCustomIconFile,
} from './safeUrl';

describe('safeUrl', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  describe('sanitizeHttpUrl', () => {
    it('accepts valid http and https URLs and trims surrounding whitespace', () => {
      expect(sanitizeHttpUrl('  https://github.com  ')).toBe('https://github.com');
      expect(sanitizeHttpUrl('HTTP://localhost:3000/dashboard?a=1#top')).toBe(
        'http://localhost:3000/dashboard?a=1#top',
      );
      expect(sanitizeHttpUrl('https://example.com/path/to/page')).toBe(
        'https://example.com/path/to/page',
      );
    });

    it('rejects unsafe schemes, control characters, and malformed URLs', () => {
      expect(sanitizeHttpUrl('javascript:alert(1)')).toBeNull();
      expect(sanitizeHttpUrl('JAVASCRIPT:void(0)')).toBeNull();
      expect(sanitizeHttpUrl('data:text/html,<script>alert(1)</script>')).toBeNull();
      expect(sanitizeHttpUrl('file:///etc/passwd')).toBeNull();
      expect(sanitizeHttpUrl('ftp://example.com/file.txt')).toBeNull();
      expect(sanitizeHttpUrl('vbscript:msgbox(1)')).toBeNull();
      expect(sanitizeHttpUrl('https://example.com\n/evil')).toBeNull();
      expect(sanitizeHttpUrl('https://')).toBeNull();
      expect(sanitizeHttpUrl('not a url')).toBeNull();
      expect(sanitizeHttpUrl('')).toBeNull();
      expect(sanitizeHttpUrl(undefined)).toBeNull();
      expect(sanitizeHttpUrl(null)).toBeNull();
    });
  });

  describe('normalizeShortcutUrl', () => {
    it('prepends https:// to bare domains and preserves explicit http/https URLs', () => {
      expect(normalizeShortcutUrl('  bilibili.com  ')).toBe('https://bilibili.com');
      expect(normalizeShortcutUrl('www.example.com/docs')).toBe('https://www.example.com/docs');
      expect(normalizeShortcutUrl('localhost:3000/app')).toBe('https://localhost:3000/app');
      expect(normalizeShortcutUrl('http://localhost:3000/dashboard')).toBe(
        'http://localhost:3000/dashboard',
      );
      expect(normalizeShortcutUrl('https://ci.internal.example/jobs')).toBe(
        'https://ci.internal.example/jobs',
      );
    });

    it('rejects unsafe schemes and invalid bare inputs', () => {
      expect(normalizeShortcutUrl('javascript:alert(1)')).toBeNull();
      expect(normalizeShortcutUrl('javascript:1234')).toBeNull();
      expect(normalizeShortcutUrl('data:text/html,hi')).toBeNull();
      expect(normalizeShortcutUrl('file:///etc/passwd')).toBeNull();
      expect(normalizeShortcutUrl('chrome://extensions')).toBeNull();
      expect(normalizeShortcutUrl('mailto:test@example.com')).toBeNull();
      expect(normalizeShortcutUrl('ftp://files.example.com')).toBeNull();
      expect(normalizeShortcutUrl('not a url')).toBeNull();
      expect(normalizeShortcutUrl('singleword')).toBeNull();
      expect(normalizeShortcutUrl('.example.com')).toBeNull();
      expect(normalizeShortcutUrl('example..com')).toBeNull();
      expect(normalizeShortcutUrl('   ')).toBeNull();
    });
  });

  describe('openExternalUrl', () => {
    it('opens valid http/https URLs with noopener,noreferrer and respects openInNewTab', () => {
      const openSpy = vi.fn();
      vi.stubGlobal('window', { open: openSpy });

      expect(openExternalUrl('https://github.com', true)).toBe(true);
      expect(openSpy).toHaveBeenCalledWith('https://github.com', '_blank', 'noopener,noreferrer');

      expect(openExternalUrl('http://localhost:3000', false)).toBe(true);
      expect(openSpy).toHaveBeenCalledWith('http://localhost:3000', '_self', 'noopener,noreferrer');
    });

    it('refuses to call window.open for unsafe or invalid URLs', () => {
      const openSpy = vi.fn();
      vi.stubGlobal('window', { open: openSpy });

      expect(openExternalUrl('javascript:alert(1)', true)).toBe(false);
      expect(openExternalUrl('data:text/html,hi', true)).toBe(false);
      expect(openExternalUrl('file:///etc/passwd', false)).toBe(false);
      expect(openExternalUrl('', true)).toBe(false);
      expect(openSpy).not.toHaveBeenCalled();
    });
  });

  describe('raster icon validation', () => {
    it('allows only safe raster MIME types and excludes SVG', () => {
      expect(SAFE_RASTER_ICON_ACCEPT).toBe(SAFE_RASTER_ICON_MIME_TYPES.join(','));
      for (const mime of SAFE_RASTER_ICON_MIME_TYPES) {
        expect(isAllowedRasterIconMime(mime)).toBe(true);
      }
      expect(isAllowedRasterIconMime('IMAGE/PNG; charset=utf-8')).toBe(true);
      expect(isAllowedRasterIconMime('image/svg+xml')).toBe(false);
      expect(isAllowedRasterIconMime('text/html')).toBe(false);
      expect(isAllowedRasterIconMime('application/octet-stream')).toBe(false);
      expect(isAllowedRasterIconMime('')).toBe(false);
    });

    it('sanitizes raster data URLs and rejects SVG or non-image data URLs', () => {
      expect(sanitizeRasterIconDataUrl('data:image/png;base64,iVBORw0KGgo=')).toBe(
        'data:image/png;base64,iVBORw0KGgo=',
      );
      expect(sanitizeRasterIconDataUrl('  data:image/webp;base64,UklGRg==  ')).toBe(
        'data:image/webp;base64,UklGRg==',
      );
      expect(sanitizeRasterIconDataUrl('data:image/x-icon;base64,AAABAAE=')).toBe(
        'data:image/x-icon;base64,AAABAAE=',
      );
      expect(
        sanitizeRasterIconDataUrl('data:image/svg+xml;base64,PHN2Zz48c2NyaXB0Lz48L3N2Zz4='),
      ).toBeNull();
      expect(sanitizeRasterIconDataUrl('data:text/html;base64,PGgxPmhpaTwvaDE+')).toBeNull();
      expect(sanitizeRasterIconDataUrl('https://example.com/icon.png')).toBeNull();
      expect(sanitizeRasterIconDataUrl('javascript:alert(1)')).toBeNull();
      expect(sanitizeRasterIconDataUrl('data:image/png;base64,')).toBeNull();
    });

    it('validates custom icon files against MIME allowlist and byte cap with Chinese errors', () => {
      expect(validateCustomIconFile({ type: 'image/png', size: 1024 })).toEqual({ ok: true });
      expect(validateCustomIconFile({ type: 'image/jpeg', size: MAX_SHORTCUT_ICON_BYTES })).toEqual(
        { ok: true },
      );

      const svgResult = validateCustomIconFile({ type: 'image/svg+xml', size: 512 });
      expect(svgResult.ok).toBe(false);
      if (!svgResult.ok) {
        expect(svgResult.error).toContain('SVG');
      }

      const nonImageResult = validateCustomIconFile({ type: 'text/plain', size: 128 });
      expect(nonImageResult.ok).toBe(false);
      if (!nonImageResult.ok) {
        expect(nonImageResult.error).toContain('PNG');
      }

      const emptyResult = validateCustomIconFile({ type: 'image/png', size: 0 });
      expect(emptyResult.ok).toBe(false);

      const oversizedResult = validateCustomIconFile({
        type: 'image/png',
        size: MAX_SHORTCUT_ICON_BYTES + 1,
      });
      expect(oversizedResult.ok).toBe(false);
      if (!oversizedResult.ok) {
        expect(oversizedResult.error).toContain('512 KB');
      }
    });
  });
});
