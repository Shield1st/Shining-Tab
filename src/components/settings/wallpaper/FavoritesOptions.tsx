import { thumbFrameClass } from '../ui/styles';
import { Heart } from 'lucide-react';
import clsx from 'clsx';
import { useWallpaperRuntime } from '../../../wallpaper/runtime';
import { metaTitle } from '../../../wallpaper/presentation';
import type { WallpaperMeta } from '../../../wallpaper/types';
import { WallpaperThumb } from '../WallpaperThumb';
import { HintText } from '../ui/HintText';

export function FavoritesOptions({ favorites }: { favorites: WallpaperMeta[] }) {
  const show = useWallpaperRuntime((state) => state.show);
  const toggleFavorite = useWallpaperRuntime((state) => state.toggleFavorite);

  return (
    <>
      <HintText>按最久未显示的顺序轮换</HintText>
      {favorites.length === 0 ? (
        <HintText>还没有收藏。看到喜欢的壁纸，点右下角 ♡ 收藏</HintText>
      ) : (
        <div data-testid="favorites-grid" className="grid grid-cols-3 gap-2">
          {favorites.map((meta) => (
            <div
              key={meta.id}
              data-testid="favorite-tile"
              className={`group aspect-video overflow-hidden rounded-[10px] ${thumbFrameClass()}`}
            >
              <button
                type="button"
                onClick={() => void show(meta.id)}
                title={metaTitle(meta)}
                className="h-full w-full"
              >
                <WallpaperThumb id={meta.id} alt={metaTitle(meta)} className="h-full w-full" />
              </button>
              <button
                type="button"
                title="取消收藏"
                aria-label="取消收藏"
                onClick={() => void toggleFavorite(meta.id, false)}
                className={clsx(
                  'absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded-full bg-black/55 text-rose-400 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--accent)]',
                )}
              >
                <Heart size={12} fill="currentColor" />
              </button>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
