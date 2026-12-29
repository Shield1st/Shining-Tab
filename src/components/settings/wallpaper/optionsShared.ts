import type { WallpaperSettings } from '../../../store/migrations';

export interface SourceOptionsProps {
  wallpaper: WallpaperSettings;
  setWallpaper: (patch: Partial<WallpaperSettings>) => void;
  prepared: number;
  failure?: { message: string; lastAt: number };
  refilling: boolean;
  onRetry: () => void;
}
