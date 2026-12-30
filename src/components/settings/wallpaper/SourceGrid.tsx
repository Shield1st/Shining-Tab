import { Camera, Heart, Image as ImageIcon, Monitor, Palette, Upload } from 'lucide-react';
import clsx from 'clsx';
import { useLayoutStore } from '../../../store/layoutStore';
import type { WallpaperSettings } from '../../../store/migrations';
import type { WallpaperSourceId } from '../../../wallpaper/types';

const SOURCES = [
  { id: 'bing', name: 'Bing 每日', icon: Monitor },
  { id: 'unsplash', name: 'Unsplash', icon: Camera },
  { id: 'wallhaven', name: '精选 4K', icon: ImageIcon },
  { id: 'favorites', name: '我的收藏', icon: Heart },
  { id: 'local', name: '本地图片', icon: Upload },
  { id: 'color', name: '纯色渐变', icon: Palette },
] as const;

const unsplashSubtitle = (wallpaper: WallpaperSettings): string => {
  if (wallpaper.unsplashTopic !== 'custom') {
    return wallpaper.unsplashOrder === 'latest' ? '摄影作品 · 最新' : '摄影作品 · 热门';
  }
  const keyword = wallpaper.unsplashCustom.trim();
  return keyword ? `摄影作品 · ${keyword}` : '摄影作品 · 热门';
};

export function SourceGrid({
  favorites,
  locals,
}: {
  favorites: number;
  locals: number;
}) {
  const wallpaper = useLayoutStore((state) => state.wallpaper);
  const setWallpaperSettings = useLayoutStore((state) => state.setWallpaperSettings);

  const subtitle = (id: WallpaperSourceId): string => {
    switch (id) {
      case 'bing':
        return '每日一图 · 4K';
      case 'unsplash':
        return unsplashSubtitle(wallpaper);
      case 'wallhaven':
        return '排行榜 · 4K+';
      case 'favorites':
        return `${favorites} 张`;
      case 'local':
        return `${locals} 张`;
      case 'color':
        return '12 款';
    }
  };

  return (
    <div data-testid="wallpaper-source-grid" className="grid grid-cols-3 gap-2">
      {SOURCES.map((item) => {
        const Icon = item.icon;
        const active = wallpaper.source === item.id;
        return (
          <button
            key={item.id}
            type="button"
            aria-pressed={active}
            data-testid={`wallpaper-source-${item.id}`}
            onClick={() => setWallpaperSettings({ source: item.id })}
            className={clsx(
              'flex min-w-0 flex-col gap-1 rounded-[10px] px-3 py-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset',
              active
                ? 'bg-[var(--accent)] text-white focus-visible:ring-white/80'
                : 'bg-white/70 text-zinc-700 hover:bg-white focus-visible:ring-[var(--accent)] dark:bg-white/10 dark:text-zinc-200 dark:hover:bg-white/15',
            )}
          >
            <Icon size={16} />
            <span className="truncate text-xs font-medium">{item.name}</span>
            <span
              className={clsx(
                'truncate text-[11px]',
                active ? 'text-white/75' : 'text-zinc-500 dark:text-zinc-400',
              )}
            >
              {subtitle(item.id)}
            </span>
          </button>
        );
      })}
    </div>
  );
}
