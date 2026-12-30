import { useEffect } from 'react';
import { useLayoutStore } from '../store/layoutStore';
import { useWallpaperRuntime } from '../wallpaper/runtime';
import { computePageTone } from '../wallpaper/pageTone';
import { applyThemeTokens, resolveThemeTokens } from '../theme/themePresets';
import { applyClockTypography } from '../widgets/clock/clockTypography';

const HINT_KEY = 'shining_wallpaper_hint';

/** Applies the resolved text tone and theme tokens to <html> and keeps the first-paint hint in sync. */
export function useTone() {
  const wallpaper = useLayoutStore((state) => state.wallpaper);
  const appearance = useLayoutStore((state) => state.appearance);
  const clockFontStyle = useLayoutStore((state) => state.widgets.clock.fontStyle);
  const clockFontWeight = useLayoutStore((state) => state.widgets.clock.fontWeight);
  const current = useWallpaperRuntime((state) => state.current);
  const status = useWallpaperRuntime((state) => state.status);

  useEffect(() => {
    applyClockTypography(document.documentElement, {
      fontStyle: clockFontStyle,
      fontWeight: clockFontWeight,
    });
  }, [clockFontStyle, clockFontWeight]);

  useEffect(() => {
    const root = document.documentElement;
    const isAdaptive = appearance.labelStyle === 'auto' || appearance.labelStyle === 'pill';
    if (!current && wallpaper.source !== 'color' && isAdaptive) {
      if (status === 'loading' || (status === 'idle' && root.dataset.tone)) {
        applyThemeTokens(root, resolveThemeTokens(appearance, root.classList.contains('dark')));
        return;
      }
    }
    const pageTone = computePageTone(wallpaper, appearance, current);
    const tokens = resolveThemeTokens(appearance, pageTone.isDark);
    root.dataset.tone = pageTone.tone;
    root.dataset.labelPill = pageTone.pill ? 'true' : 'false';
    root.classList.toggle('dark', pageTone.isDark);
    root.style.setProperty('--fg', pageTone.fg);
    root.style.setProperty('--fg-muted', pageTone.fgMuted);
    root.style.setProperty('--text-halo', pageTone.textHalo);
    applyThemeTokens(root, tokens);
    root.style.backgroundColor = pageTone.avgColor;
    try {
      localStorage.setItem(
        HINT_KEY,
        JSON.stringify({
          avgColor: pageTone.avgColor,
          tone: pageTone.tone,
          isDark: pageTone.isDark,
          tokens,
        }),
      );
    } catch {
      // Hint is best effort.
    }
  }, [wallpaper, appearance, current, status]);
}
