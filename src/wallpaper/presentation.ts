/** Shared wallpaper copy for the page controls, context menu and settings (DESIGN §13.3/§13.4). */
import type { WallpaperMeta, WallpaperSourceId } from './types';

export const SOURCE_LABELS: Record<WallpaperSourceId, string> = {
  bing: 'Bing 每日',
  unsplash: 'Unsplash',
  wallhaven: '精选 4K',
  favorites: '我的收藏',
  local: '本地图片',
  color: '纯色渐变',
};

export const ORIGIN_LABELS: Record<WallpaperMeta['origin'], string> = {
  bing: 'Bing',
  unsplash: 'Unsplash',
  wallhaven: 'Wallhaven',
  local: '本地图片',
};

export interface WallpaperInfo {
  /** Control text without the ` · <origin>` suffix. */
  text: string;
  tooltip?: string;
}

const resolution = (meta: WallpaperMeta): string | undefined =>
  meta.width && meta.height ? `${meta.width}×${meta.height}` : undefined;

/** First line of the current-wallpaper card and the main part of the page control (§13.4). */
export const mainInfo = (meta: WallpaperMeta): WallpaperInfo => {
  switch (meta.origin) {
    case 'bing':
      return { text: meta.title || meta.copyright || 'Bing 每日', tooltip: meta.copyright };
    case 'unsplash':
      return { text: meta.author || meta.title || 'Unsplash' };
    case 'wallhaven':
      return { text: resolution(meta) || meta.title || 'Wallhaven', tooltip: meta.title };
    case 'local':
      return { text: meta.title || '本地图片' };
  }
};

/** Page control info: `<main info> · <origin name>`; never a link (§11.1, §13.3). */
export const controlInfo = (meta: WallpaperMeta): WallpaperInfo => {
  const info = mainInfo(meta);
  return { ...info, text: `${info.text} · ${ORIGIN_LABELS[meta.origin]}` };
};

/** Dislike wording per source (§13.3). */
export const dislikeLabel = (source: WallpaperSourceId): string => {
  if (source === 'favorites') return '移出收藏并换一张';
  if (source === 'local') return '从本地图库删除';
  return '不喜欢这张';
};

export const metaTitle = (meta: WallpaperMeta): string => mainInfo(meta).text;

/** Source label of an image itself (not the current setting), for the card's second line. */
const ORIGIN_SOURCE_LABELS: Record<WallpaperMeta['origin'], string> = {
  bing: SOURCE_LABELS.bing,
  unsplash: SOURCE_LABELS.unsplash,
  wallhaven: SOURCE_LABELS.wallhaven,
  local: SOURCE_LABELS.local,
};

/**
 * Card second line: `<来源名> · <宽>×<高>`, derived from the image's own origin so that a kept
 * old image (e.g. new source still downloading) is never mislabelled; the resolution is omitted
 * when it is already the first line (Wallhaven).
 */
export const cardSubtitle = (meta: WallpaperMeta, source: WallpaperSourceId): string => {
  const size = resolution(meta);
  // §5.6: while the favorites source shows a favorite, the card says 我的收藏.
  const label = source === 'favorites' && meta.favorite ? SOURCE_LABELS.favorites : ORIGIN_SOURCE_LABELS[meta.origin];
  return size && size !== mainInfo(meta).text ? `${label} · ${size}` : label;
};
