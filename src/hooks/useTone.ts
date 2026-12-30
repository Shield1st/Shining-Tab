import { useEffect } from 'react';
import { useLayoutStore } from '../store/layoutStore';
import { useWallpaperRuntime } from '../wallpaper/runtime';
import { computePageTone } from '../wallpaper/pageTone';

const HINT_KEY = 'shining_wallpaper_hint';

/** Applies the resolved text tone to <html> and keeps the first-paint hint in sync. */
export function useTone() {
  const wallpaper = useLayoutStore((state) => state.wallpaper);
  const appearance = useLayoutStore((state) => state.appearance);
  const current = useWallpaperRuntime((state) => state.current);
  const status = useWallpaperRuntime((state) => state.status);

  useEffect(() => {
    const isAdaptive = appearance.labelStyle === 'auto' || appearance.labelStyle === 'pill';
    if (!current && wallpaper.source !== 'color' && isAdaptive) {
      if (status === 'loading') return;
      if (status === 'idle' && document.documentElement.dataset.tone) return;
    }
    const pageTone = computePageTone(wallpaper, appearance, current);
    const root = document.documentElement;
    root.dataset.tone = pageTone.tone;
    root.dataset.labelPill = pageTone.pill ? 'true' : 'false';
    root.classList.toggle('dark', pageTone.isDark);
    root.style.setProperty('--fg', pageTone.fg);
    root.style.setProperty('--fg-muted', pageTone.fgMuted);
    root.style.setProperty('--text-halo', pageTone.textHalo);
    root.style.backgroundColor = pageTone.avgColor;
    try {
      localStorage.setItem(
        HINT_KEY,
        JSON.stringify({
          avgColor: pageTone.avgColor,
          tone: pageTone.tone,
          isDark: pageTone.isDark,
        }),
      );
    } catch {
      // Hint is best effort.
    }
  }, [wallpaper, appearance, current, status]);
}
