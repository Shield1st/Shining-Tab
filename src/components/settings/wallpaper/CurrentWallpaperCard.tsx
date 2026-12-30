import { thumbFrameClass } from '../ui/styles';
import { useEffect, useRef, useState } from 'react';
import { ChevronRight, Heart, Lock, LockOpen, MoreHorizontal } from 'lucide-react';
import { useLayoutStore } from '../../../store/layoutStore';
import { useWallpaperRuntime } from '../../../wallpaper/runtime';
import { getColorPreset } from '../../../wallpaper/colorPresets';
import { cardSubtitle, dislikeLabel, mainInfo } from '../../../wallpaper/presentation';
import { SettingsSection } from '../ui/SettingsSection';
import { WallpaperThumb } from '../WallpaperThumb';
import { markEscapeEventHandled } from '../../../utils/overlayGuard';

const buttonClass =
  'flex items-center gap-1.5 rounded-[10px] bg-white/70 px-3 py-2 text-xs text-zinc-700 hover:bg-white disabled:cursor-default disabled:opacity-40 dark:bg-white/10 dark:text-zinc-200 dark:hover:bg-white/15';

export function CurrentWallpaperCard() {
  const wallpaper = useLayoutStore((state) => state.wallpaper);
  const {
    current,
    status,
    togglePaused,
    toggleFavorite,
    next,
    downloadOriginal,
    dislikeCurrent,
  } = useWallpaperRuntime();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const moreButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onMouseDown = (event: MouseEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) setMenuOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        markEscapeEventHandled(event);
        setMenuOpen(false);
        moreButtonRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', onMouseDown);
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [menuOpen]);

  if (wallpaper.source === 'color') {
    const custom = wallpaper.customColor.trim();
    const preset = getColorPreset(wallpaper.colorId);
    const name = custom ? '自定义颜色' : preset.name;
    return (
      <SettingsSection title="当前壁纸" testId="wallpaper-section-current">
        <div
          data-testid="current-wallpaper"
          className={`aspect-video w-full rounded-[10px] ${thumbFrameClass()}`}
          style={custom ? { backgroundColor: custom } : { background: preset.css }}
        />
        <p className="truncate text-sm font-medium text-zinc-800 dark:text-zinc-100">{name}</p>
      </SettingsSection>
    );
  }

  return (
    <SettingsSection title="当前壁纸" testId="wallpaper-section-current">
      {current ? (
        <>
          <div className={`aspect-video w-full overflow-hidden rounded-[10px] ${thumbFrameClass()}`}>
            <WallpaperThumb id={current.id} alt={mainInfo(current).text} className="h-full w-full" />
          </div>
          <div className="space-y-1">
            <p data-testid="current-wallpaper-info" className="truncate text-sm font-medium text-zinc-800 dark:text-zinc-100">
              {mainInfo(current).text}
            </p>
            <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
              <span data-testid="current-wallpaper-meta" className="truncate">
                {cardSubtitle(current, wallpaper.source)}
              </span>
              {current.favorite && (
                <span
                  data-testid="badge-favorite"
                  className="rounded-full bg-rose-500/10 px-2 py-0.5 text-[11px] text-rose-500"
                >
                  已收藏
                </span>
              )}
              {wallpaper.paused && (
                <span
                  data-testid="badge-paused"
                  className="rounded-full bg-[var(--accent-soft)] px-2 py-0.5 text-[11px] text-[var(--accent)]"
                >
                  已固定
                </span>
              )}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void toggleFavorite(current.id, !current.favorite)}
              className={buttonClass}
            >
              <Heart
                size={14}
                className={current.favorite ? 'text-rose-400' : undefined}
                fill={current.favorite ? 'currentColor' : 'none'}
              />
              {current.favorite ? '取消收藏' : '收藏'}
            </button>
            <button type="button" onClick={() => void togglePaused()} className={buttonClass}>
              {wallpaper.paused ? <LockOpen size={14} /> : <Lock size={14} />}
              {wallpaper.paused ? '取消固定' : '固定'}
            </button>
            <button type="button" onClick={() => void next()} className={buttonClass}>
              <ChevronRight size={14} />
              下一张
            </button>
            <div ref={menuRef} className="relative">
              <button
                ref={moreButtonRef}
                type="button"
                title="更多"
                aria-label="更多"
                aria-haspopup="menu"
                aria-expanded={menuOpen}
                onClick={() => setMenuOpen((open) => !open)}
                className={buttonClass}
              >
                <MoreHorizontal size={14} />
              </button>
              {menuOpen && (
                <div
                  role="menu"
                  aria-label="当前壁纸更多操作"
                  className="absolute right-0 top-full z-10 mt-1 w-44 rounded-xl border border-black/5 bg-white/95 p-1 text-sm text-zinc-700 shadow-xl backdrop-blur-xl dark:border-white/10 dark:bg-zinc-900/95 dark:text-zinc-200"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      void downloadOriginal();
                    }}
                    className="block w-full rounded-lg px-3 py-2 text-left hover:bg-black/5 dark:hover:bg-white/10"
                  >
                    下载原图
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      void dislikeCurrent();
                    }}
                    className="block w-full rounded-lg px-3 py-2 text-left hover:bg-black/5 dark:hover:bg-white/10"
                  >
                    {dislikeLabel(wallpaper.source)}
                  </button>
                </div>
              )}
            </div>
          </div>
        </>
      ) : (
        <>
          <div
            className={`aspect-video w-full rounded-[10px] ${thumbFrameClass()}`}
            style={{ background: getColorPreset('mist').css }}
          />
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            {status === 'loading' ? '正在下载…' : '还没有可显示的壁纸'}
          </p>
        </>
      )}
    </SettingsSection>
  );
}
