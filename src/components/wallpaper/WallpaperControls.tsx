import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Heart, Loader2, Lock, LockOpen, MoreHorizontal } from 'lucide-react';
import clsx from 'clsx';
import { useLayoutStore } from '../../store/layoutStore';
import { useWallpaperRuntime } from '../../wallpaper/runtime';
import { controlInfo, dislikeLabel } from '../../wallpaper/presentation';
import { openSettingsTab } from '../settings/navigation';
import { useZenChromeVisibility } from '../../hooks/useZenChromeVisibility';
import { useOverlayEscape } from '../../utils/overlayGuard';

const idle =
  'opacity-60 transition-opacity duration-200 group-hover:opacity-100 group-has-[:focus-visible]:opacity-100';

export function WallpaperControls() {
  const wallpaperSource = useLayoutStore((state) => state.wallpaper.source);
  const paused = useLayoutStore((state) => state.wallpaper.paused);
  const isEditMode = useLayoutStore((state) => state.isEditMode);
  const isZenMode = useLayoutStore((state) => state.isZenMode);
  const current = useWallpaperRuntime((state) => state.current);
  const status = useWallpaperRuntime((state) => state.status);
  const busy = useWallpaperRuntime((state) => state.busy);
  const refilling = useWallpaperRuntime((state) => state.refilling);
  const canGoBack = useWallpaperRuntime((state) => state.canGoBack);
  const next = useWallpaperRuntime((state) => state.next);
  const previous = useWallpaperRuntime((state) => state.previous);
  const togglePaused = useWallpaperRuntime((state) => state.togglePaused);
  const toggleFavorite = useWallpaperRuntime((state) => state.toggleFavorite);
  const dislikeCurrent = useWallpaperRuntime((state) => state.dislikeCurrent);
  const downloadOriginal = useWallpaperRuntime((state) => state.downloadOriginal);
  const refillSource = useWallpaperRuntime((state) => state.refillSource);
  const [menuOpen, setMenuOpen] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  const isVisibleBar = !isEditMode && wallpaperSource !== 'color';
  const isMenuActive = menuOpen && isVisibleBar;
  const isZenChromeVisible = useZenChromeVisibility(isZenMode, {
    pinned: isVisibleBar && (hovered || focused || isMenuActive),
  });

  useOverlayEscape('wallpaper-menu', isMenuActive, () => setMenuOpen(false));

  useEffect(() => {
    if (!menuOpen) return;
    const close = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setMenuOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => {
      document.removeEventListener('mousedown', close);
    };
  }, [menuOpen]);

  if (!isVisibleBar) return null;

  const loading = status === 'loading' && !current;
  const failed = status === 'error' && !current;
  const isRefilling = Object.keys(refilling).length > 0;
  const info = current ? controlInfo(current) : null;

  return (
    <div
      ref={rootRef}
      data-testid="wallpaper-controls"
      onPointerEnter={() => setHovered(true)}
      onPointerLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setFocused(false);
        }
      }}
      className={clsx(
        'group fixed bottom-4 right-4 z-50 flex items-center gap-1 rounded-full bg-black/25 p-1.5 text-white shadow-sm backdrop-blur-md',
        isZenMode &&
          clsx(
            'transition-opacity duration-200 hover:opacity-100 focus-within:opacity-100 motion-reduce:transition-none',
            isZenChromeVisible ? 'opacity-100' : 'opacity-0',
          ),
      )}
    >
      {loading ? (
        <div
          data-testid="wallpaper-status"
          className="flex items-center gap-2 px-3 py-1 text-xs text-white/85"
        >
          <Loader2 size={14} className="animate-spin" />
          <span>壁纸下载中…</span>
        </div>
      ) : failed ? (
        <div data-testid="wallpaper-status" className="flex items-center gap-2 px-2 py-1 text-xs">
          <span className="px-1 text-white/90">壁纸获取失败</span>
          <button
            type="button"
            data-testid="wallpaper-retry"
            disabled={isRefilling}
            onClick={() => void refillSource()}
            className="rounded-full bg-white/15 px-2.5 py-1 text-white transition-colors hover:bg-white/25 disabled:cursor-default disabled:opacity-50"
          >
            重试
          </button>
        </div>
      ) : (
        <>
          {info && (
            <span
              data-testid="wallpaper-info"
              title={info.tooltip}
              className={clsx('max-w-[420px] truncate px-3 text-xs text-white/90', idle)}
            >
              {info.text}
            </span>
          )}

          <button
            type="button"
            title="上一张"
            disabled={!canGoBack}
            onClick={() => void previous()}
            className={clsx(
              'flex h-8 w-8 items-center justify-center rounded-full transition-colors hover:bg-white/15 disabled:cursor-default disabled:opacity-35',
              idle,
            )}
          >
            <ChevronLeft size={16} />
          </button>
          <button
            type="button"
            title="下一张"
            onClick={() => void next()}
            className={clsx(
              'flex h-8 w-8 items-center justify-center rounded-full transition-colors hover:bg-white/15',
              idle,
            )}
          >
            {busy ? <Loader2 size={16} className="animate-spin" /> : <ChevronRight size={16} />}
          </button>
          <button
            type="button"
            data-testid="wallpaper-lock"
            title={paused ? '取消固定' : '固定这张壁纸'}
            disabled={!current}
            onClick={() => void togglePaused()}
            className={clsx(
              'flex h-8 w-8 items-center justify-center rounded-full transition-colors hover:bg-white/15 disabled:cursor-default disabled:opacity-35',
              paused ? 'opacity-100' : idle,
            )}
          >
            {paused ? (
              <Lock size={16} fill="currentColor" />
            ) : (
              <LockOpen size={16} />
            )}
          </button>
          <button
            type="button"
            title={current?.favorite ? '取消收藏' : '收藏'}
            disabled={!current}
            onClick={() => current && void toggleFavorite(current.id, !current.favorite)}
            className={clsx(
              'flex h-8 w-8 items-center justify-center rounded-full transition-colors hover:bg-white/15 disabled:cursor-default disabled:opacity-35',
              current?.favorite ? clsx('text-rose-400', idle) : idle,
            )}
          >
            <Heart size={16} fill={current?.favorite ? 'currentColor' : 'none'} />
          </button>
          <div className="relative">
            <button
              type="button"
              title="更多"
              disabled={!current}
              onClick={() => setMenuOpen((open) => !open)}
              className={clsx(
                'flex h-8 w-8 items-center justify-center rounded-full transition-colors hover:bg-white/15 disabled:cursor-default disabled:opacity-35',
                idle,
              )}
            >
              <MoreHorizontal size={16} />
            </button>
            {menuOpen && (
              <div
                role="menu"
                data-overlay-layer="wallpaper-menu"
                className="absolute bottom-full right-0 mb-2 w-44 rounded-xl border border-white/60 bg-white/85 p-1 text-sm text-zinc-700 shadow-2xl backdrop-blur-2xl dark:border-white/10 dark:bg-zinc-900/80 dark:text-zinc-100"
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
                  {dislikeLabel(wallpaperSource)}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    openSettingsTab('wallpaper');
                  }}
                  className="block w-full rounded-lg px-3 py-2 text-left hover:bg-black/5 dark:hover:bg-white/10"
                >
                  壁纸设置…
                </button>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
