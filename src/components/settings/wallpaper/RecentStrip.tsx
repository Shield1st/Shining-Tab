import { thumbFrameClass } from '../ui/styles';
import { Heart } from 'lucide-react';
import clsx from 'clsx';
import { useWallpaperRuntime } from '../../../wallpaper/runtime';
import { metaTitle } from '../../../wallpaper/presentation';
import type { WallpaperMeta } from '../../../wallpaper/types';
import { SettingsSection } from '../ui/SettingsSection';
import { WallpaperThumb } from '../WallpaperThumb';

export function RecentStrip({ recent }: { recent: WallpaperMeta[] }) {
  const current = useWallpaperRuntime((state) => state.current);
  const show = useWallpaperRuntime((state) => state.show);
  const toggleFavorite = useWallpaperRuntime((state) => state.toggleFavorite);

  if (recent.length === 0) return null;

  return (
    <SettingsSection title="最近显示" testId="wallpaper-section-recent">
      <div data-testid="recent-strip" className="flex gap-2 overflow-x-auto pb-1">
        {recent.map((meta) => (
          <div
            key={meta.id}
            data-testid="recent-item"
            className={clsx(
              'group h-[68px] w-[120px] shrink-0 overflow-hidden rounded-[10px]',
              thumbFrameClass(current?.id === meta.id),
            )}
          >
            <button
              type="button"
              onClick={() => void show(meta.id)}
              className="h-full w-full"
              title={metaTitle(meta)}
            >
              <WallpaperThumb id={meta.id} alt={metaTitle(meta)} className="h-full w-full" />
            </button>
            <button
              type="button"
              title={meta.favorite ? '取消收藏' : '收藏'}
              aria-label={meta.favorite ? '取消收藏' : '收藏'}
              onClick={() => void toggleFavorite(meta.id, !meta.favorite)}
              className="absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded-full bg-black/55 text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--accent)]"
            >
              <Heart
                size={12}
                className={meta.favorite ? 'text-rose-400' : undefined}
                fill={meta.favorite ? 'currentColor' : 'none'}
              />
            </button>
          </div>
        ))}
      </div>
    </SettingsSection>
  );
}
