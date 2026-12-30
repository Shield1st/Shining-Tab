import { useLayoutStore } from '../../../store/layoutStore';
import { SettingsBlock } from '../ui/SettingsBlock';
import { SettingsSection } from '../ui/SettingsSection';

export function EffectsSection() {
  const wallpaper = useLayoutStore((state) => state.wallpaper);
  const setWallpaperSettings = useLayoutStore((state) => state.setWallpaperSettings);

  return (
    <SettingsSection title="显示效果" testId="wallpaper-section-effects">
      <SettingsBlock label="遮罩暗度" htmlFor="dim-slider" labelRight={`${wallpaper.dim}%`}>
        <input
          id="dim-slider"
          data-testid="dim-slider"
          type="range"
          min={0}
          max={60}
          step={5}
          value={wallpaper.dim}
          onChange={(event) => setWallpaperSettings({ dim: Number(event.target.value) })}
          className="w-full accent-[var(--accent)]"
        />
      </SettingsBlock>
      <SettingsBlock label="模糊" htmlFor="blur-slider" labelRight={`${wallpaper.blur}px`}>
        <input
          id="blur-slider"
          data-testid="blur-slider"
          type="range"
          min={0}
          max={20}
          step={1}
          value={wallpaper.blur}
          onChange={(event) => setWallpaperSettings({ blur: Number(event.target.value) })}
          className="w-full accent-[var(--accent)]"
        />
      </SettingsBlock>
    </SettingsSection>
  );
}
