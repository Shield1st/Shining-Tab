import { useCallback, useEffect, useState } from 'react';
import { wallpaperEngine } from '../../wallpaper';
import { useWallpaperRuntime } from '../../wallpaper/runtime';
import type { WallpaperMeta } from '../../wallpaper/types';

interface LibraryStats {
  count: number;
  bytes: number;
  failures: Record<string, { message: string; lastAt: number }>;
}

export function useWallpaperLibrary() {
  const [locals, setLocals] = useState<WallpaperMeta[]>([]);
  const [favorites, setFavorites] = useState<WallpaperMeta[]>([]);
  const [recent, setRecent] = useState<WallpaperMeta[]>([]);
  const [stats, setStats] = useState<LibraryStats>({ count: 0, bytes: 0, failures: {} });
  const libraryVersion = useWallpaperRuntime((state) => state.libraryVersion);

  const refresh = useCallback(async () => {
    const [localList, favoriteList, recentList, nextStats] = await Promise.all([
      wallpaperEngine.list({ origin: 'local' }),
      wallpaperEngine.list({ favorite: true }),
      wallpaperEngine.list({ recent: true, limit: 20 }),
      wallpaperEngine.stats(),
    ]);
    setLocals(localList);
    setFavorites(favoriteList);
    setRecent(recentList);
    setStats(nextStats);
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => void refresh(), 0);
    const channel =
      typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('shining-wallpaper');
    const onMessage = () => void refresh();
    channel?.addEventListener('message', onMessage);
    return () => {
      window.clearTimeout(timer);
      channel?.removeEventListener('message', onMessage);
      channel?.close();
    };
  }, [refresh, libraryVersion]);

  return { locals, favorites, recent, stats, refresh };
}
