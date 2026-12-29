import { useEffect, useState } from 'react';
import clsx from 'clsx';
import { wallpaperEngine } from '../../wallpaper';

interface WallpaperThumbProps {
  id: string;
  className?: string;
  alt?: string;
}

export function WallpaperThumb({ id, className, alt }: WallpaperThumbProps) {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    let objectUrl: string | null = null;
    const load = async () => {
      const blob = (await wallpaperEngine.getThumb(id)) ?? (await wallpaperEngine.getBlob(id));
      if (!active || !blob) return;
      objectUrl = URL.createObjectURL(blob);
      setUrl(objectUrl);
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
