import { useEffect, useState } from 'react';
import { useLayoutStore } from '../../store/layoutStore';
import { engineConfigFrom, wallpaperEngine } from '../../wallpaper';
import { sourceKeyOf } from '../../wallpaper/types';
import { useWallpaperRuntime } from '../../wallpaper/runtime';
import { toast } from '../../store/toastStore';
import { useWallpaperLibrary } from './useWallpaperLibrary';
import { CurrentWallpaperCard } from './wallpaper/CurrentWallpaperCard';
import { RecentStrip } from './wallpaper/RecentStrip';
import { SourceGrid } from './wallpaper/SourceGrid';
import { SourceOptionsSection } from './wallpaper/SourceOptionsSection';
import { RotationSection } from './wallpaper/RotationSection';
import { EffectsSection } from './wallpaper/EffectsSection';
import { StorageSection } from './wallpaper/StorageSection';
import { SettingsSection } from './ui/SettingsSection';

export function WallpaperTab() {
  const wallpaper = useLayoutStore((state) => state.wallpaper);
  const setWallpaperSettings = useLayoutStore((state) => state.setWallpaperSettings);
  const current = useWallpaperRuntime((state) => state.current);
  const libraryVersion = useWallpaperRuntime((state) => state.libraryVersion);
  const show = useWallpaperRuntime((state) => state.show);
  const refillSource = useWallpaperRuntime((state) => state.refillSource);
  const { locals, favorites, recent, stats, refresh } = useWallpaperLibrary();
  const [prepared, setPrepared] = useState(0);

  const source = wallpaper.source;
  const sourceKey = source === 'color' ? null : sourceKeyOf(engineConfigFrom(wallpaper));
  const refilling = useWallpaperRuntime(
    (state) => Boolean(sourceKey && state.refilling[sourceKey]),
  );
  const failure = sourceKey ? stats.failures[sourceKey] : undefined;

  useEffect(() => {
    if (!sourceKey) return;
    let active = true;
    void wallpaperEngine
      .list({ sourceKey })
      .then((list) => {
        if (active) setPrepared(list.length);
      })
      .catch((error) => {
        console.warn('[WallpaperTab] failed to list prepared wallpapers', error);
        if (active) setPrepared(0);
      });
    return () => {
      active = false;
    };
  }, [sourceKey, libraryVersion]);

  const addLocalFiles = async (files: FileList | File[]) => {
    const images = Array.from(files).filter((file) => file.type.startsWith('image/'));
    if (images.length === 0) return;
    try {
      const added = await wallpaperEngine.addLocalImages(images);
      await refresh();
      if (source === 'local' && !current && added[0]) await show(added[0].id);
    } catch (error) {
      toast(`添加图片失败：${error instanceof Error ? error.message : String(error)}`, {
        tone: 'error',
      });
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <CurrentWallpaperCard />
      <RecentStrip recent={recent} />

      <SettingsSection title="来源" testId="wallpaper-section-sources">
        <SourceGrid favorites={favorites.length} locals={locals.length} />
      </SettingsSection>

      <SourceOptionsSection
        wallpaper={wallpaper}
        setWallpaper={setWallpaperSettings}
        prepared={prepared}
        failure={failure}
        refilling={refilling}
        onRetry={() => void refillSource()}
        favorites={favorites}
        locals={locals}
        addLocalFiles={addLocalFiles}
      />

      {source !== 'color' && <RotationSection />}
      {source !== 'color' && <EffectsSection />}

      <StorageSection count={stats.count} bytes={stats.bytes} refresh={refresh} />
    </div>
  );
}
