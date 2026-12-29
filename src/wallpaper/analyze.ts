/**
 * Wallpaper image analysis (docs/redesign/DESIGN.md §7.2).
 *
 * Uses only ImageBitmap / OffscreenCanvas so it runs in pages and service workers alike.
 * `computeColorStats` is split out so the luma / average-color math is unit-testable.
 */
import type { ImageAnalysis } from './types';

export const STATS_WIDTH = 64;
export const STATS_HEIGHT = 36;
export const THUMB_WIDTH = 320;
export const THUMB_HEIGHT = 180;
export const THUMB_QUALITY = 0.8;

/** Center region used for luma: x ∈ [10%, 90%], y ∈ [15%, 85%]. */
const REGION_X_MIN = 0.1;
const REGION_X_MAX = 0.9;
const REGION_Y_MIN = 0.15;
const REGION_Y_MAX = 0.85;

export interface ColorStats {
  /** Average sRGB of the whole image, `#rrggbb`. */
  avgColor: string;
  /** Average perceived luma of the center region, 0–1. */
  lumaCenter: number;
}

const channelToHex = (value: number): string =>
  Math.min(255, Math.max(0, Math.round(value)))
    .toString(16)
    .padStart(2, '0');

const rgbToHex = (r: number, g: number, b: number): string => `#${channelToHex(r)}${channelToHex(g)}${channelToHex(b)}`;

/**
 * Computes average color + center luma from raw RGBA pixels.
 * Bounds are floor(start) … ceil(end) with an exclusive upper bound, so the center region
 * of a 64×36 image is x 6…57, y 5…30.
 */
export function computeColorStats(
  data: Uint8ClampedArray | Uint8Array,
  width: number,
  height: number,
): ColorStats {
  if (width <= 0 || height <= 0) throw new Error('图片尺寸无效');
  const pixelCount = width * height;
  const needed = pixelCount * 4;
  if (data.length < needed) throw new Error('像素数据长度不匹配');

  let sumR = 0;
  let sumG = 0;
  let sumB = 0;
  for (let i = 0; i < needed; i += 4) {
    sumR += data[i];
    sumG += data[i + 1];
    sumB += data[i + 2];
  }
  const avgColor = rgbToHex(sumR / pixelCount, sumG / pixelCount, sumB / pixelCount);

  const x0 = Math.min(width - 1, Math.max(0, Math.floor(width * REGION_X_MIN)));
  const x1 = Math.min(width, Math.max(x0 + 1, Math.ceil(width * REGION_X_MAX)));
  const y0 = Math.min(height - 1, Math.max(0, Math.floor(height * REGION_Y_MIN)));
  const y1 = Math.min(height, Math.max(y0 + 1, Math.ceil(height * REGION_Y_MAX)));

  let lumaSum = 0;
  let lumaCount = 0;
  for (let y = y0; y < y1; y += 1) {
    for (let x = x0; x < x1; x += 1) {
      const index = (y * width + x) * 4;
      lumaSum += 0.2126 * data[index] + 0.7152 * data[index + 1] + 0.0722 * data[index + 2];
      lumaCount += 1;
    }
  }

  return { avgColor, lumaCenter: lumaCount > 0 ? lumaSum / lumaCount / 255 : 0 };
}

const get2dContext = (canvas: OffscreenCanvas): OffscreenCanvasRenderingContext2D => {
  const context = canvas.getContext('2d');
  if (!context) throw new Error('无法分析图片');
  return context;
};

/** Source rectangle that covers the target box without distortion (center crop). */
const coverRect = (
  sourceWidth: number,
  sourceHeight: number,
  targetWidth: number,
  targetHeight: number,
): { sx: number; sy: number; sw: number; sh: number } => {
  const targetRatio = targetWidth / targetHeight;
  const sourceRatio = sourceWidth / sourceHeight;
  if (sourceRatio > targetRatio) {
    const sw = sourceHeight * targetRatio;
    return { sx: (sourceWidth - sw) / 2, sy: 0, sw, sh: sourceHeight };
  }
  const sh = sourceWidth / targetRatio;
  return { sx: 0, sy: (sourceHeight - sh) / 2, sw: sourceWidth, sh };
};

export async function analyzeImage(blob: Blob): Promise<ImageAnalysis> {
  const bitmap = await createImageBitmap(blob);
  try {
    const statsCanvas = new OffscreenCanvas(STATS_WIDTH, STATS_HEIGHT);
    const statsContext = get2dContext(statsCanvas);
    statsContext.drawImage(bitmap, 0, 0, STATS_WIDTH, STATS_HEIGHT);
    const stats = computeColorStats(
      statsContext.getImageData(0, 0, STATS_WIDTH, STATS_HEIGHT).data,
      STATS_WIDTH,
      STATS_HEIGHT,
    );

    const thumbCanvas = new OffscreenCanvas(THUMB_WIDTH, THUMB_HEIGHT);
    const thumbContext = get2dContext(thumbCanvas);
    const { sx, sy, sw, sh } = coverRect(bitmap.width, bitmap.height, THUMB_WIDTH, THUMB_HEIGHT);
    thumbContext.drawImage(bitmap, sx, sy, sw, sh, 0, 0, THUMB_WIDTH, THUMB_HEIGHT);
    const thumb = await thumbCanvas.convertToBlob({ type: 'image/webp', quality: THUMB_QUALITY });

    return {
      ...stats,
      thumb,
      width: bitmap.width,
      height: bitmap.height,
    };
  } finally {
    bitmap.close();
  }
}
