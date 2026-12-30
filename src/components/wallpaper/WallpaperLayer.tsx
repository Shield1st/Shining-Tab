import { useEffect, useRef, useState } from 'react';
import { useLayoutStore } from '../../store/layoutStore';
import { releaseWallpaperUrl, useWallpaperRuntime } from '../../wallpaper/runtime';
import { getColorPreset, NOISE_DATA_URI } from '../../wallpaper/colorPresets';

const HINT_KEY = 'shining_wallpaper_hint';

/** Last wallpaper's average colour, written by the runtime / useTone on the previous visit. */
const readHintColor = (): string | null => {
  try {
    const hint = JSON.parse(localStorage.getItem(HINT_KEY) || 'null') as { avgColor?: string } | null;
    return typeof hint?.avgColor === 'string' && hint.avgColor ? hint.avgColor : null;
  } catch {
    return null;
  }
};

export function WallpaperLayer() {
  const wallpaper = useLayoutStore((state) => state.wallpaper);
  const url = useWallpaperRuntime((state) => state.url);
  const status = useWallpaperRuntime((state) => state.status);
  const [layers, setLayers] = useState<string[]>([]);
  const [hintColor] = useState(readHintColor);
  const prevLayersRef = useRef<string[]>([]);

  useEffect(() => {
    let fadeTimer = 0;
    const startTimer = window.setTimeout(() => {
      if (!url) {
        setLayers([]);
        return;
      }
      setLayers((previous) => [...previous.filter((entry) => entry !== url).slice(-1), url]);
      fadeTimer = window.setTimeout(() => setLayers([url]), 320);
    }, 0);
    return () => {
      window.clearTimeout(startTimer);
      window.clearTimeout(fadeTimer);
    };
  }, [url]);

  useEffect(() => {
    const previous = prevLayersRef.current;
    prevLayersRef.current = layers;
    for (const oldUrl of previous) {
      if (!layers.includes(oldUrl)) releaseWallpaperUrl(oldUrl);
    }
  }, [layers]);

  useEffect(() => {
    return () => {
      for (const oldUrl of prevLayersRef.current) releaseWallpaperUrl(oldUrl);
      prevLayersRef.current = [];
    };
  }, []);

  const isColor = wallpaper.source === 'color';
  const hasImage = Boolean(url);
  const showFallback = !isColor && !hasImage;
  const showColor = isColor || showFallback;
  const customColor = wallpaper.customColor.trim();
  const preset = getColorPreset(wallpaper.colorId);
  // While the first image is still loading, keep the previous visit's colour: only a confirmed
  // empty/failed pool falls back to 晨雾 (DESIGN §1.1, §5.6 / B2).
  const waitingForFirstImage =
    showFallback && (status === 'idle' || status === 'loading') && Boolean(hintColor);
  const solidColor = isColor ? customColor || null : waitingForFirstImage ? hintColor : null;
  const colorBackground = solidColor ?? (isColor ? preset.css : getColorPreset('mist').css);

  return (
    <div className="fixed inset-0 z-[-10] overflow-hidden" aria-hidden="true">
      {showColor && (
        <div
          data-testid="wallpaper-color"
          className="absolute inset-0"
          style={solidColor ? { backgroundColor: solidColor } : { background: colorBackground }}
        >
          <div
            className="absolute inset-0"
            style={{ backgroundImage: `url("${NOISE_DATA_URI}")`, opacity: 0.06, mixBlendMode: 'overlay' }}
          />
        </div>
      )}

      {!isColor &&
        layers.map((layer) => (
          <div
            key={layer}
            data-testid="wallpaper-image"
            data-wallpaper-url={layer}
            className="wallpaper-fade-in absolute inset-0"
            style={{
              backgroundImage: `url(${layer})`,
              backgroundSize: 'cover',
              backgroundPosition: 'center',
              filter: wallpaper.blur > 0 ? `blur(${wallpaper.blur}px)` : undefined,
              transform: wallpaper.blur > 0 ? 'scale(1.05)' : undefined,
            }}
          />
        ))}

      {hasImage && !isColor && (
        <div
          data-testid="wallpaper-mask"
          className="absolute inset-0 bg-black"
          style={{ opacity: wallpaper.dim / 100 }}
        />
      )}
    </div>
  );
}
