import { useLayoutStore } from '../../../store/layoutStore';
import { useWallpaperRuntime } from '../../../wallpaper/runtime';
import { SettingsRow } from '../ui/SettingsRow';
import { SettingsSection } from '../ui/SettingsSection';
import { Select } from '../ui/Select';

const ROTATIONS = [
  { id: 'tab', name: '每次打开新标签页' },
  { id: 'session', name: '每次启动浏览器' },
  { id: 'hourly', name: '每小时' },
  { id: 'daily', name: '每天' },
  { id: 'manual', name: '不自动更换' },
] as const;

export function RotationSection() {
  const wallpaper = useLayoutStore((state) => state.wallpaper);
  const setWallpaperSettings = useLayoutStore((state) => state.setWallpaperSettings);
  const togglePaused = useWallpaperRuntime((state) => state.togglePaused);

  return (
    <SettingsSection title="更换" testId="wallpaper-section-rotation">
      {wallpaper.paused && (
        <div
          data-testid="paused-banner"
          className="flex min-h-9 items-center justify-between gap-2 rounded-[10px] bg-indigo-500/10 px-3 py-2 text-xs text-indigo-600 dark:text-indigo-300"
        >
          <span>已固定当前壁纸</span>
          <button
            type="button"
            onClick={() => void togglePaused()}
            className="rounded-md bg-indigo-600 px-2 py-1 text-white"
          >
            取消固定
          </button>
        </div>
      )}
      <SettingsRow
        label="更换频率"
        htmlFor="rotation-select"
        control={
          <Select
            id="rotation-select"
            testId="rotation-select"
            value={wallpaper.rotation}
            disabled={wallpaper.paused}
            onChange={(value) =>
              setWallpaperSettings({ rotation: value as typeof wallpaper.rotation })
            }
          >
            {ROTATIONS.map((rotation) => (
              <option key={rotation.id} value={rotation.id}>
                {rotation.name}
              </option>
            ))}
          </Select>
        }
      />
    </SettingsSection>
  );
}
