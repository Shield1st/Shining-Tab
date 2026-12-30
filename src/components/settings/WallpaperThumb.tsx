import { useEffect, useState } from 'react';
import clsx from 'clsx';
import { wallpaperEngine } from '../../wallpaper';

interface WallpaperThumbProps {
  id: string;
  className?: string;
  alt?: string;
}

interface PendingThumbRequest {
  resolve: (blob: Blob | null) => void;
  reject: (error: unknown) => void;
}

let pendingThumbRequests = new Map<string, PendingThumbRequest[]>();
let thumbFlushScheduled = false;

const flushThumbRequests = async () => {
  thumbFlushScheduled = false;
  const batch = pendingThumbRequests;
  pendingThumbRequests = new Map();
  const ids = [...batch.keys()];
  if (ids.length === 0) return;

  try {
    const blobs = await wallpaperEngine.getThumbs(ids);
    for (const [id, resolvers] of batch) {
      const blob = blobs.get(id) ?? null;
      for (const { resolve } of resolvers) resolve(blob);
    }
  } catch (error) {
    for (const resolvers of batch.values()) {
      for (const { reject } of resolvers) reject(error);
    }
  }
};

const requestThumbBlob = (id: string): Promise<Blob | null> =>
  new Promise((resolve, reject) => {
    const existing = pendingThumbRequests.get(id);
    if (existing) existing.push({ resolve, reject });
    else pendingThumbRequests.set(id, [{ resolve, reject }]);

    if (!thumbFlushScheduled) {
      thumbFlushScheduled = true;
      queueMicrotask(() => {
        void flushThumbRequests();
      });
    }
  });

export function WallpaperThumb({ id, className, alt }: WallpaperThumbProps) {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    let objectUrl: string | null = null;
    const load = async () => {
      try {
        const blob = await requestThumbBlob(id);
        if (!active || !blob) return;
        objectUrl = URL.createObjectURL(blob);
        setUrl(objectUrl);
      } catch {
        // Ignore thumbnail read errors so the placeholder remains visible.
      }
    };
    void load();
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      setUrl(null);
    };
  }, [id]);

  return (
    <div
      role="img"
      aria-label={alt}
      className={clsx('bg-zinc-200/70 dark:bg-zinc-800', className)}
      style={url ? { backgroundImage: `url(${url})`, backgroundSize: 'cover', backgroundPosition: 'center' } : undefined}
    />
  );
}
