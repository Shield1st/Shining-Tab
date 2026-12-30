import {
  FetchAbortError,
  fetchWithTimeout,
  readBoundedImageBlob,
  type FetchLike,
} from './fetchResilience';
import {
  MAX_SHORTCUT_ICON_BYTES,
  isAllowedRasterIconMime,
  sanitizeHttpUrl,
  sanitizeRasterIconDataUrl,
} from './safeUrl';

export const SHORTCUT_ICON_TIMEOUT_MS = 5_000;
export const SHORTCUT_ICON_MAX_BYTES = MAX_SHORTCUT_ICON_BYTES;

export interface FetchShortcutIconOptions {
  signal?: AbortSignal;
  timeoutMs?: number;
  maxBytes?: number;
  fetchImpl?: FetchLike;
}

const TITLE_GRADIENTS = [
  'from-blue-400 to-indigo-500',
  'from-emerald-400 to-teal-500',
  'from-orange-400 to-pink-500',
  'from-purple-400 to-indigo-500',
  'from-cyan-400 to-blue-500',
  'from-rose-400 to-red-500',
  'from-amber-400 to-orange-500',
  'from-lime-400 to-green-500',
] as const;

export interface BadgeColorPreset {
  id: string;
  label: string;
  gradientClass: string;
  swatchStyle: string;
}

export const EMOJI_GLASS_BG_ID = 'glass';

export const BADGE_COLOR_PRESETS: readonly BadgeColorPreset[] = [
  {
    id: 'indigo',
    label: '靛蓝',
    gradientClass: 'from-indigo-500 to-violet-600',
    swatchStyle: 'linear-gradient(135deg, #6366f1, #7c3aed)',
  },
  {
    id: 'blue',
    label: '蔚蓝',
    gradientClass: 'from-blue-500 to-indigo-500',
    swatchStyle: 'linear-gradient(135deg, #3b82f6, #6366f1)',
  },
  {
    id: 'cyan',
    label: '青蓝',
    gradientClass: 'from-cyan-400 to-blue-500',
    swatchStyle: 'linear-gradient(135deg, #22d3ee, #3b82f6)',
  },
  {
    id: 'emerald',
    label: '翠绿',
    gradientClass: 'from-emerald-400 to-teal-500',
    swatchStyle: 'linear-gradient(135deg, #34d399, #14b8a6)',
  },
  {
    id: 'lime',
    label: '青柠',
    gradientClass: 'from-lime-400 to-green-500',
    swatchStyle: 'linear-gradient(135deg, #a3e635, #22c55e)',
  },
  {
    id: 'amber',
    label: '琥珀',
    gradientClass: 'from-amber-400 to-orange-500',
    swatchStyle: 'linear-gradient(135deg, #fbbf24, #f97316)',
  },
  {
    id: 'sunset',
    label: '日落',
    gradientClass: 'from-orange-400 to-pink-500',
    swatchStyle: 'linear-gradient(135deg, #fb923c, #ec4899)',
  },
  {
    id: 'rose',
    label: '玫红',
    gradientClass: 'from-rose-400 to-red-500',
    swatchStyle: 'linear-gradient(135deg, #fb7185, #ef4444)',
  },
  {
    id: 'purple',
    label: '紫罗兰',
    gradientClass: 'from-purple-500 to-fuchsia-500',
    swatchStyle: 'linear-gradient(135deg, #a855f7, #d946ef)',
  },
  {
    id: 'slate',
    label: '深灰',
    gradientClass: 'from-zinc-700 to-zinc-900',
    swatchStyle: 'linear-gradient(135deg, #3f3f46, #18181b)',
  },
] as const;

export const SHORTCUT_EMOJI_PRESETS: readonly string[] = [
  '🚀', '💻', '📚', '📝', '🎯', '⚡', '🔥', '🌟',
  '🎵', '🎬', '📧', '💬', '🛠️', '📊', '🎨', '🧠',
  '🌐', '🔒', '📅', '🛒', '☕', '🏠', '🎮', '📌',
] as const;

const HEX_COLOR_PATTERN = /^#[0-9a-fA-F]{3,8}$/;
const EMOJI_GLASS_BG_CLASS =
  'border border-white/35 bg-white/70 backdrop-blur-md dark:border-white/15 dark:bg-zinc-800/75';

export function clampBadgeText(text: string | undefined, maxLength = 4): string {
  if (!text) return '';
  const trimmed = text.trim();
  if (!trimmed) return '';
  const limit = Math.max(1, Math.min(4, Math.floor(maxLength)));
  return Array.from(trimmed).slice(0, limit).join('');
}

export function getShortcutBadgeText(iconText: string | undefined, title: string): string {
  const clamped = clampBadgeText(iconText, 4);
  if (clamped) return clamped;
  return getShortcutLetter(title);
}

export function clampShortcutEmoji(input: string | undefined): string {
  if (!input) return '';
  const trimmed = input.trim();
  if (!trimmed) return '';
  if (typeof Intl !== 'undefined' && 'Segmenter' in Intl) {
    const segmenter = new Intl.Segmenter('en', { granularity: 'grapheme' });
    const first = segmenter.segment(trimmed)[Symbol.iterator]().next();
    if (!first.done && first.value?.segment) {
      return first.value.segment;
    }
  }
  return Array.from(trimmed).slice(0, 2).join('');
}

export function resolveShortcutBg(
  iconBgColor: string | undefined,
  mode: 'text' | 'emoji',
  fallbackTitle: string,
): { className: string; style?: { backgroundColor: string } } {
  const trimmed = iconBgColor?.trim();

  if (mode === 'emoji' && (!trimmed || trimmed === EMOJI_GLASS_BG_ID)) {
    return { className: EMOJI_GLASS_BG_CLASS };
  }

  if (trimmed) {
    const preset = BADGE_COLOR_PRESETS.find((item) => item.id === trimmed);
    if (preset) {
      return { className: `bg-gradient-to-br ${preset.gradientClass}` };
    }
    if (trimmed.startsWith('from-')) {
      return { className: `bg-gradient-to-br ${trimmed}` };
    }
    if (HEX_COLOR_PATTERN.test(trimmed)) {
      return { className: '', style: { backgroundColor: trimmed } };
    }
  }

  if (mode === 'emoji') {
    return { className: EMOJI_GLASS_BG_CLASS };
  }

  return { className: `bg-gradient-to-br ${getGradientFromTitle(fallbackTitle || '?')}` };
}

function readBlobAsDataUrl(blob: Blob): Promise<string | null> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      resolve(typeof reader.result === 'string' ? reader.result : null);
    };
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(blob);
  });
}

function preloadImageSource(src: string, minimumSize: number): Promise<string | null> {
  return new Promise((resolve) => {
    const image = new Image();
    const timeoutId = window.setTimeout(() => {
      cleanup();
      resolve(null);
    }, 4000);

    const cleanup = () => {
      window.clearTimeout(timeoutId);
      image.onload = null;
      image.onerror = null;
    };

    image.onload = () => {
      const isValid = image.naturalWidth >= minimumSize && image.naturalHeight >= minimumSize;
      cleanup();
      resolve(isValid ? src : null);
    };

    image.onerror = () => {
      cleanup();
      resolve(null);
    };

    image.src = src;
  });
}

async function isUsableIconBlob(
  blob: Blob,
  maxBytes = SHORTCUT_ICON_MAX_BYTES,
): Promise<boolean> {
  if (!isAllowedRasterIconMime(blob.type)) return false;
  if (blob.size < 50 || blob.size > maxBytes) return false;

  const objectUrl = URL.createObjectURL(blob);

  try {
    return Boolean(await preloadImageSource(objectUrl, 8));
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function resolveShortcutDisplayTitle(title?: string, url?: string): string {
  const trimmedTitle = title?.trim();
  if (trimmedTitle) return trimmedTitle;

  const trimmedUrl = url?.trim();
  if (!trimmedUrl) return '';

  // Incomplete protocol-only input such as "http://" or "https://"
  if (/^https?:\/\/?$/i.test(trimmedUrl)) {
    return '';
  }

  const withoutProtocol = trimmedUrl.replace(/^https?:\/\//i, '');
  if (!withoutProtocol) return '';

  const rawHostSegment = withoutProtocol
    .split(/[/?#]/)[0]
    ?.replace(/^[^@]*@/, '')
    .replace(/:\d+$/, '')
    .replace(/^www\./i, '')
    .trim();

  try {
    const normalized = /^https?:\/\//i.test(trimmedUrl) ? trimmedUrl : `https://${trimmedUrl}`;
    const parsedHost = new URL(normalized).hostname.replace(/^www\./i, '');
    if (parsedHost) {
      // Preserve non-ASCII hostnames (e.g. Chinese text) instead of punycode "xn--..."
      if (parsedHost.startsWith('xn--') && rawHostSegment && !rawHostSegment.toLowerCase().startsWith('xn--')) {
        return rawHostSegment;
      }
      return parsedHost;
    }
  } catch {
    // Fall through to safe string extraction
  }

  return rawHostSegment || trimmedUrl;
}

export function getShortcutLetter(title: string): string {
  return title.trim().charAt(0).toUpperCase() || '?';
}

export function getGradientFromTitle(title: string): string {
  let hash = 0;
  for (let i = 0; i < title.length; i++) {
    hash = title.charCodeAt(i) + ((hash << 5) - hash);
  }
  return TITLE_GRADIENTS[Math.abs(hash) % TITLE_GRADIENTS.length];
}

export function getGoogleFaviconUrl(siteUrl: string): string | null {
  const safeSiteUrl = sanitizeHttpUrl(siteUrl);
  if (!safeSiteUrl) return null;

  try {
    return `https://t2.gstatic.com/faviconV2?client=SOCIAL&type=FAVICON&fallback_opts=TYPE,SIZE,URL&url=${encodeURIComponent(safeSiteUrl)}&size=128`;
  } catch {
    return null;
  }
}

export function getDirectFaviconUrl(siteUrl: string): string | null {
  const safeSiteUrl = sanitizeHttpUrl(siteUrl);
  if (!safeSiteUrl) return null;

  try {
    const urlObject = new URL(safeSiteUrl);
    return `${urlObject.origin}/favicon.ico`;
  } catch {
    return null;
  }
}

export function getShortcutIconCandidates(siteUrl?: string, preferredIconUrl?: string): string[] {
  const candidates = new Set<string>();

  const safePreferredIconUrl = sanitizeHttpUrl(preferredIconUrl);
  if (safePreferredIconUrl) {
    candidates.add(safePreferredIconUrl);
  }

  const safeSiteUrl = sanitizeHttpUrl(siteUrl);
  if (safeSiteUrl) {
    const googleFavicon = getGoogleFaviconUrl(safeSiteUrl);
    const directFavicon = getDirectFaviconUrl(safeSiteUrl);

    if (googleFavicon) {
      candidates.add(googleFavicon);
    }

    if (directFavicon) {
      candidates.add(directFavicon);
    }
  }

  return Array.from(candidates);
}

export async function preloadFirstValidShortcutIcon(candidates: string[]): Promise<string | null> {
  for (const candidate of candidates) {
    const safeCandidate = sanitizeHttpUrl(candidate);
    if (!safeCandidate) {
      continue;
    }

    const resolved = await preloadImageSource(safeCandidate, 8);
    if (resolved) {
      return resolved;
    }
  }

  return null;
}

export async function fetchBestShortcutIcon(
  siteUrl: string,
  preferredIconUrl?: string,
  signalOrOptions?: AbortSignal | FetchShortcutIconOptions,
): Promise<string | null> {
  const isAbortSignal = (value: AbortSignal | FetchShortcutIconOptions | undefined): value is AbortSignal =>
    typeof AbortSignal !== 'undefined' && value instanceof AbortSignal;
  const options: FetchShortcutIconOptions = isAbortSignal(signalOrOptions)
    ? { signal: signalOrOptions }
    : (signalOrOptions ?? {});
  const signal = options.signal;
  const timeoutMs = options.timeoutMs ?? SHORTCUT_ICON_TIMEOUT_MS;
  const maxBytes = options.maxBytes ?? SHORTCUT_ICON_MAX_BYTES;
  const fetchImpl = options.fetchImpl;

  if (signal?.aborted) {
    return null;
  }

  const candidates = getShortcutIconCandidates(siteUrl, preferredIconUrl);

  for (const candidate of candidates) {
    if (signal?.aborted) {
      return null;
    }

    try {
      const response = await fetchWithTimeout(candidate, { signal }, { timeoutMs, fetchImpl });
      if (signal?.aborted) {
        return null;
      }

      const blob = await readBoundedImageBlob(response, maxBytes);
      if (signal?.aborted) {
        return null;
      }

      const isUsable = await isUsableIconBlob(blob, maxBytes);
      if (!isUsable) {
        continue;
      }

      const dataUrl = sanitizeRasterIconDataUrl(await readBlobAsDataUrl(blob));
      if (signal?.aborted) {
        return null;
      }
      if (dataUrl) {
        return dataUrl;
      }
    } catch (error) {
      if (signal?.aborted || error instanceof FetchAbortError) {
        return null;
      }
      // Try the next candidate.
    }
  }

  return null;
}
