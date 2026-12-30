import { thumbFrameClass } from '../ui/styles';
import { Palette } from 'lucide-react';
import clsx from 'clsx';
import { COLOR_PRESETS } from '../../../wallpaper/colorPresets';
import type { SourceOptionsProps } from './optionsShared';

export function ColorOptions({ wallpaper, setWallpaper }: SourceOptionsProps) {
  const customColor = wallpaper.customColor.trim();
  return (
    <div className="grid grid-cols-4 gap-2">
      {COLOR_PRESETS.map((colorPreset) => {
        const selected =
          wallpaper.source === 'color' && wallpaper.colorId === colorPreset.id && !customColor;
        return (
          <button
            key={colorPreset.id}
            type="button"
            aria-pressed={selected}
            data-testid={`color-${colorPreset.id}`}
            onClick={() =>
              setWallpaper({ source: 'color', colorId: colorPreset.id, customColor: '' })
            }
            className={clsx(
              // Selection and hover stay inside the tile (no scale, no outer ring) so the grid edge lines up with the content margin.
              'aspect-square overflow-hidden rounded-[10px] transition-[filter] hover:brightness-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--accent)]',
              thumbFrameClass(selected),
            )}
            style={{ background: colorPreset.css }}
            title={colorPreset.name}
          >
            <span className="absolute bottom-1.5 left-1.5 rounded-md bg-black/45 px-1.5 py-px text-[11px] leading-4 text-white backdrop-blur-sm">
              {colorPreset.name}
            </span>
          </button>
        );
      })}
      <label
        className={clsx(
          'flex aspect-square cursor-pointer flex-col items-center justify-center gap-1 overflow-hidden rounded-[10px] bg-white/70 text-xs text-zinc-500 transition-colors hover:bg-white focus-within:ring-2 focus-within:ring-inset focus-within:ring-[var(--accent)] dark:bg-white/10 dark:text-zinc-300 dark:hover:bg-white/15',
          thumbFrameClass(wallpaper.source === 'color' && Boolean(customColor)),
        )}
      >
        <input
          type="color"
          data-testid="custom-color"
          aria-label="自定义颜色"
          value={customColor || '#888888'}
          onChange={(event) => setWallpaper({ source: 'color', customColor: event.target.value })}
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
        />
        <Palette size={16} />
        自定义
      </label>
    </div>
  );
}
