import { useCallback, useEffect, useState } from 'react';
import { wallpaperEngine } from '../../wallpaper';
import { useWallpaperRuntime } from '../../wallpaper/runtime';
import type { WallpaperMeta, WallpaperStats } from '../../wallpaper/types';

export function useWallpaperLibrary() {
  const [locals, setLocals] = useState<WallpaperMeta[]>([]);
  const [favorites, setFavorites] = useState<WallpaperMeta[]>([]);
  const [recent, setRecent] = useState<WallpaperMeta[]>([]);
  const [stats, setStats] = useState<WallpaperStats>({ count: 0, bytes: 0, failures: {} });
  const libraryVersion = useWallpaperRuntime((state) => state.libraryVersion);

  const refresh = useCallback(async () => {
    try {
      const snapshot = await wallpaperEngine.getLibrarySnapshot();
      setLocals(snapshot.locals);
      setFavorites(snapshot.favorites);
      setRecent(snapshot.recent);
      setStats(snapshot.stats);
    } catch (error) {
      console.warn('[useWallpaperLibrary] failed to refresh wallpaper library', error);
    }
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
