import { useEffect, useRef } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useLayoutStore } from '../store/layoutStore';
import { useWallpaperRuntime } from '../wallpaper/runtime';
import { computePageTone } from '../wallpaper/pageTone';
import { applyThemeTokens, resolveThemeTokens } from '../theme/themePresets';
import { applyClockTypography } from '../widgets/clock/clockTypography';

const HINT_KEY = 'shining_wallpaper_hint';

/** Applies the resolved text tone and theme tokens to <html> and keeps the first-paint hint in sync. */
export function useTone() {
  const {
    wallpaperSource,
    wallpaperCustomColor,
    wallpaperColorId,
    wallpaperDim,
    labelStyle,
    themePreset,
    basePreset,
    glassBlur,
    glassOpacity,
    widgetRadius,
    accentColor,
    clockFontStyle,
    clockFontWeight,
  } = useLayoutStore(
    useShallow((state) => ({
      wallpaperSource: state.wallpaper.source,
      wallpaperCustomColor: state.wallpaper.customColor,
      wallpaperColorId: state.wallpaper.colorId,
      wallpaperDim: state.wallpaper.dim,
      labelStyle: state.appearance.labelStyle,
      themePreset: state.appearance.themePreset,
      basePreset: state.appearance.basePreset,
      glassBlur: state.appearance.glassBlur,
      glassOpacity: state.appearance.glassOpacity,
      widgetRadius: state.appearance.widgetRadius,
      accentColor: state.appearance.accentColor,
      clockFontStyle: state.widgets.clock.fontStyle,
      clockFontWeight: state.widgets.clock.fontWeight,
    })),
  );
  const current = useWallpaperRuntime((state) => state.current);
  const status = useWallpaperRuntime((state) => state.status);
  const lastWrittenHintRef = useRef<string | null>(null);

  useEffect(() => {
    applyClockTypography(document.documentElement, {
      fontStyle: clockFontStyle,
      fontWeight: clockFontWeight,
    });
  }, [clockFontStyle, clockFontWeight]);

  useEffect(() => {
    const root = document.documentElement;
    const themeAppearance = {
      themePreset,
      basePreset,
      glassBlur,
      glassOpacity,
      widgetRadius,
      accentColor,
    };
    const isAdaptive = labelStyle === 'auto' || labelStyle === 'pill';
    if (!current && wallpaperSource !== 'color' && isAdaptive) {
      if (status === 'loading' || (status === 'idle' && root.dataset.tone)) {
        applyThemeTokens(root, resolveThemeTokens(themeAppearance, root.classList.contains('dark')));
        return;
      }
    }
    const pageTone = computePageTone(
      {
        source: wallpaperSource,
        customColor: wallpaperCustomColor,
        colorId: wallpaperColorId,
        dim: wallpaperDim,
      },
      { labelStyle },
      current,
    );
    const tokens = resolveThemeTokens(themeAppearance, pageTone.isDark);
    root.dataset.tone = pageTone.tone;
    root.dataset.labelPill = pageTone.pill ? 'true' : 'false';
    root.classList.toggle('dark', pageTone.isDark);
    root.style.setProperty('--fg', pageTone.fg);
    root.style.setProperty('--fg-muted', pageTone.fgMuted);
    root.style.setProperty('--text-halo', pageTone.textHalo);
    applyThemeTokens(root, tokens);
    root.style.backgroundColor = pageTone.avgColor;
    const serializedHint = JSON.stringify({
      avgColor: pageTone.avgColor,
      tone: pageTone.tone,
      isDark: pageTone.isDark,
      tokens,
    });
    if (serializedHint !== lastWrittenHintRef.current) {
      try {
        localStorage.setItem(HINT_KEY, serializedHint);
        lastWrittenHintRef.current = serializedHint;
      } catch {
        // Hint is best effort.
      }
    }
  }, [
    wallpaperSource,
    wallpaperCustomColor,
    wallpaperColorId,
    wallpaperDim,
    labelStyle,
    themePreset,
    basePreset,
    glassBlur,
    glassOpacity,
    widgetRadius,
    accentColor,
    current,
    status,
  ]);
}
