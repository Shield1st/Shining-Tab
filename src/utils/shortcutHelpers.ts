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

async function isUsableIconBlob(blob: Blob): Promise<boolean> {
  if (!blob.type.startsWith('image/')) return false;
  if (blob.size < 50) return false;

  const objectUrl = URL.createObjectURL(blob);

  try {
    return Boolean(await preloadImageSource(objectUrl, 8));
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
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
  if (!siteUrl) return null;

  try {
    return `https://t2.gstatic.com/faviconV2?client=SOCIAL&type=FAVICON&fallback_opts=TYPE,SIZE,URL&url=${encodeURIComponent(siteUrl)}&size=128`;
  } catch {
    return null;
  }
}

export function getDirectFaviconUrl(siteUrl: string): string | null {
  if (!siteUrl) return null;

  try {
    const urlObject = new URL(siteUrl);
    return `${urlObject.origin}/favicon.ico`;
  } catch {
    return null;
  }
}

export function getShortcutIconCandidates(siteUrl?: string, preferredIconUrl?: string): string[] {
  const candidates = new Set<string>();

  if (preferredIconUrl) {
    candidates.add(preferredIconUrl);
  }

  if (siteUrl) {
    const googleFavicon = getGoogleFaviconUrl(siteUrl);
    const directFavicon = getDirectFaviconUrl(siteUrl);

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
    const resolved = await preloadImageSource(candidate, 8);
    if (resolved) {
      return resolved;
    }
  }

  return null;
}

export async function fetchBestShortcutIcon(siteUrl: string, preferredIconUrl?: string): Promise<string | null> {
  const candidates = getShortcutIconCandidates(siteUrl, preferredIconUrl);

  for (const candidate of candidates) {
    try {
      const response = await fetch(candidate);
      if (!response.ok) {
        continue;
      }

      const blob = await response.blob();
      const isUsable = await isUsableIconBlob(blob);
      if (!isUsable) {
        continue;
      }

      const dataUrl = await readBlobAsDataUrl(blob);
      if (dataUrl) {
        return dataUrl;
      }
    } catch {
      // Try the next candidate.
    }
  }

  return null;
}
