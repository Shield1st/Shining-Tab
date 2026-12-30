import { thumbFrameClass } from '../ui/styles';
import { useRef } from 'react';
import { Plus, X } from 'lucide-react';
import { useWallpaperRuntime } from '../../../wallpaper/runtime';
import { metaTitle } from '../../../wallpaper/presentation';
import type { WallpaperMeta } from '../../../wallpaper/types';
import { WallpaperThumb } from '../WallpaperThumb';
import { HintText } from '../ui/HintText';

interface LocalOptionsProps {
  locals: WallpaperMeta[];
  addLocalFiles: (files: FileList | File[]) => Promise<void>;
}

export function LocalOptions({ locals, addLocalFiles }: LocalOptionsProps) {
  const show = useWallpaperRuntime((state) => state.show);
  const removeImage = useWallpaperRuntime((state) => state.removeImage);
  const fileInputRef = useRef<HTMLInputElement>(null);

  return (
    <>
      <HintText>按最久未显示的顺序轮换</HintText>
      <div
        data-testid="local-grid"
        className="grid grid-cols-3 gap-2"
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => {
          event.preventDefault();
          void addLocalFiles(event.dataTransfer.files);
        }}
      >
        <button
          type="button"
          data-testid="local-add"
          onClick={() => fileInputRef.current?.click()}
          className="flex aspect-video flex-col items-center justify-center gap-1 rounded-[10px] border border-dashed border-zinc-300 text-xs text-zinc-500 transition-colors hover:border-[var(--accent)] hover:text-[var(--accent)] dark:border-white/20 dark:text-zinc-400"
        >
          <Plus size={18} />
          添加图片
        </button>
        {locals.map((meta) => (
          <div
            key={meta.id}
            data-testid="local-tile"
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
              title="删除"
              aria-label="删除本地图片"
              onClick={() => void removeImage(meta.id)}
              className="absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded-full bg-black/55 text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--accent)]"
            >
              <X size={12} />
            </button>
          </div>
        ))}
        <input
          ref={fileInputRef}
          data-testid="local-file-input"
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          onChange={(event) => {
            if (event.target.files) void addLocalFiles(event.target.files);
            event.target.value = '';
          }}
        />
        {locals.length === 0 && (
          <p className="col-span-3 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
            添加几张你喜欢的图片，将按更换频率轮换
          </p>
        )}
      </div>
    </>
  );
}
