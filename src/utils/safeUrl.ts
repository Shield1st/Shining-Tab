/**
 * Shared URL navigation and raster icon sanitization helpers.
 *
 * Centralizes:
 * - Strict `http:` / `https:` URL validation and normalization
 * - Safe external navigation via `window.open(..., 'noopener,noreferrer')`
 * - Raster icon MIME type, byte-size, and `data:` URL validation (excluding SVG)
 */

export const SAFE_RASTER_ICON_MIME_TYPES = [
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'image/x-icon',
  'image/vnd.microsoft.icon',
] as const;

export type SafeRasterIconMimeType = (typeof SAFE_RASTER_ICON_MIME_TYPES)[number];

const SAFE_RASTER_ICON_MIME_SET = new Set<string>(SAFE_RASTER_ICON_MIME_TYPES);

export const SAFE_WALLPAPER_MIME_TYPES = [
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'image/avif',
] as const;

export type SafeWallpaperMimeType = (typeof SAFE_WALLPAPER_MIME_TYPES)[number];

const SAFE_WALLPAPER_MIME_SET = new Set<string>(SAFE_WALLPAPER_MIME_TYPES);

export function isAllowedWallpaperMime(mime: string | null | undefined): mime is SafeWallpaperMimeType {
  if (typeof mime !== 'string') return false;
  const normalized = mime.split(';')[0].trim().toLowerCase();
  return SAFE_WALLPAPER_MIME_SET.has(normalized);
}

export const SAFE_RASTER_ICON_ACCEPT = SAFE_RASTER_ICON_MIME_TYPES.join(',');

export const MAX_SHORTCUT_ICON_BYTES = 512 * 1024;

// eslint-disable-next-line no-control-regex
const ASCII_CONTROL_CHAR_PATTERN = /[\u0000-\u001f\u007f]/;
const HTTP_SCHEME_PREFIX_PATTERN = /^https?:\/\//i;
const BLOCKED_SCHEME_PREFIX_PATTERN =
  /^(?:javascript|data|vbscript|file|blob|about|mailto|tel|ftp|chrome|edge):/i;
const GENERIC_SCHEME_WITH_SLASHES_PATTERN = /^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//;
const GENERIC_NON_PORT_SCHEME_PATTERN = /^[a-zA-Z][a-zA-Z0-9+.-]*:(?!\d+(?:[/?#]|$))/;

const RASTER_DATA_URL_PATTERN =
  /^data:(image\/(?:png|jpeg|webp|gif|x-icon|vnd\.microsoft\.icon));base64,([A-Za-z0-9+/=\s]+)$/i;

/**
 * Validates that `rawUrl` is a well-formed `http:` or `https:` URL.
 * Returns the trimmed URL (with lowercase scheme) or `null` if invalid/unsafe.
 */
export function sanitizeHttpUrl(rawUrl: string | null | undefined): string | null {
  if (typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed || ASCII_CONTROL_CHAR_PATTERN.test(trimmed)) return null;

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    if (!parsed.hostname) {
      return null;
    }
    return trimmed.replace(/^https?:/i, (scheme) => scheme.toLowerCase());
  } catch {
    return null;
  }
}

/**
 * Normalizes and validates user-entered shortcut URLs.
 * - Accepts explicit `http://` or `https://` URLs
 * - Rejects unsafe schemes (`javascript:`, `data:`, `file:`, etc.)
 * - Prepends `https://` to valid bare hostnames (`localhost`, IPv6, or dotted domains)
 */
export function normalizeShortcutUrl(rawInput: string | null | undefined): string | null {
  if (typeof rawInput !== 'string') return null;
  const trimmed = rawInput.trim();
  if (!trimmed || ASCII_CONTROL_CHAR_PATTERN.test(trimmed)) return null;

  if (HTTP_SCHEME_PREFIX_PATTERN.test(trimmed)) {
    return sanitizeHttpUrl(trimmed);
  }

  if (
    BLOCKED_SCHEME_PREFIX_PATTERN.test(trimmed) ||
    GENERIC_SCHEME_WITH_SLASHES_PATTERN.test(trimmed) ||
    GENERIC_NON_PORT_SCHEME_PATTERN.test(trimmed)
  ) {
    return null;
  }

  const candidate = `https://${trimmed}`;
  const sanitized = sanitizeHttpUrl(candidate);
  if (!sanitized) return null;

  try {
    const { hostname } = new URL(sanitized);
    const isLocalhost = hostname === 'localhost';
    const isIpv6 = hostname.startsWith('[') && hostname.endsWith(']');
    const isDottedHost =
      hostname.includes('.') &&
      !hostname.startsWith('.') &&
      !hostname.endsWith('.') &&
      !hostname.includes('..');

    if (!isLocalhost && !isIpv6 && !isDottedHost) {
      return null;
    }
    return sanitized;
  } catch {
    return null;
  }
}

/**
 * Safely opens an external `http:` or `https:` URL with `noopener,noreferrer`.
 * Returns `true` when navigation was initiated, `false` when the URL was rejected.
 */
export function openExternalUrl(
  rawUrl: string | null | undefined,
  openInNewTab: boolean,
): boolean {
  const safeUrl = sanitizeHttpUrl(rawUrl);
  if (!safeUrl) return false;
  if (typeof window === 'undefined' || typeof window.open !== 'function') return false;

  window.open(safeUrl, openInNewTab ? '_blank' : '_self', 'noopener,noreferrer');
  return true;
}

/**
 * Returns `true` if `mime` is in the safe raster icon MIME allowlist (excludes SVG).
 */
export function isAllowedRasterIconMime(mime: string | null | undefined): boolean {
  if (typeof mime !== 'string') return false;
  const normalized = mime.split(';')[0].trim().toLowerCase();
  return SAFE_RASTER_ICON_MIME_SET.has(normalized);
}

/**
 * Validates that `value` is a base64 `data:` URL for an allowed raster image MIME type.
 * Returns the trimmed data URL or `null` when invalid/unsafe (e.g. `data:image/svg+xml`).
 */
export function sanitizeRasterIconDataUrl(value: string | null | undefined): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;

  const match = RASTER_DATA_URL_PATTERN.exec(trimmed);
  if (!match) return null;

  const mime = match[1].toLowerCase();
  const payload = match[2].replace(/\s+/g, '');
  if (!isAllowedRasterIconMime(mime) || payload.length === 0) {
    return null;
  }

  return trimmed;
}

export type CustomIconValidationResult =
  | { ok: true }
  | { ok: false; error: string };

/**
 * Validates a user-uploaded custom shortcut icon file against raster MIME allowlist and byte cap.
 */
export function validateCustomIconFile(
  file: Pick<File, 'type' | 'size'>,
  maxBytes = MAX_SHORTCUT_ICON_BYTES,
): CustomIconValidationResult {
  const normalizedMime = (file.type ?? '').split(';')[0].trim().toLowerCase();

  if (normalizedMime === 'image/svg+xml') {
    return {
      ok: false,
      error: '不支持 SVG 图标，请上传 PNG、JPG、WebP、GIF 或 ICO 图片',
    };
  }

  if (!isAllowedRasterIconMime(normalizedMime)) {
    return {
      ok: false,
      error: '仅支持 PNG、JPG、WebP、GIF 或 ICO 格式的图片',
    };
  }

  if (file.size <= 0) {
    return {
      ok: false,
      error: '图标文件为空，请选择有效图片',
    };
  }

  if (file.size > maxBytes) {
    const limitKb = Math.round(maxBytes / 1024);
    return {
      ok: false,
      error: `图标文件过大，请选择不超过 ${limitKb} KB 的图片`,
    };
  }

  return { ok: true };
}
