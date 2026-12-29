/**
 * Default wallpaper engine wiring for pages and the background service worker.
 *
 * Everything with environment dependencies (fetch timeout, Web Locks, BroadcastChannel) is bound
 * here; the engine itself stays injectable for tests.
 */
import { analyzeImage } from './analyze';
import { openWallpaperDb } from './db';
import { createWallpaperEngine, webLocks } from './engine';
import { bingProvider } from './providers/bing';
import { unsplashProvider } from './providers/unsplash';
import { wallhavenProvider } from './providers/wallhaven';
import type { EngineConfig } from './types';
import { resolveEngineQuery, type WallpaperSettings } from '../store/migrations';

export * from './types';
export { reportUnsplashDownload } from './providers/unsplash';
export { resolveTone } from './tone';
export { isNewBrowserSession } from './session';

const DOWNLOAD_TIMEOUT_MS = 60_000;

/** Downloads with the 60 s budget from DESIGN §4; never leaves the engine waiting on a dead socket. */
const fetchBlob = async (url: string, signal?: AbortSignal): Promise<Blob> => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), DOWNLOAD_TIMEOUT_MS);
  const forwardAbort = () => controller.abort();
  signal?.addEventListener('abort', forwardAbort, { once: true });
  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) throw new Error(`下载失败（HTTP ${response.status}）`);
    return await response.blob();
  } catch (error) {
    if (controller.signal.aborted && !signal?.aborted) throw new Error('下载超时');
    throw error;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', forwardAbort);
  }
};

const channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('shining-wallpaper');

export const wallpaperEngine = createWallpaperEngine({
  db: openWallpaperDb(),
  providers: { bing: bingProvider, unsplash: unsplashProvider, wallhaven: wallhavenProvider },
  analyze: analyzeImage,
  fetchBlob,
  withLock: webLocks,
  broadcast: (message) => {
    channel?.postMessage(message);
  },
});

/**
 * Maps persisted settings to engine config. `color` never calls the engine; when it is passed
 * anyway we fall back to Bing so the required `ImageSourceId` stays valid.
 */
export function engineConfigFrom(settings: WallpaperSettings): EngineConfig {
  const source = settings.source === 'color' ? 'bing' : settings.source;
  return {
    source,
    // "固定这张" suspends automatic rotation (DESIGN §12.2).
    rotation: settings.paused ? 'manual' : settings.rotation,
    query: resolveEngineQuery({ ...settings, source }),
    apiKey: source === 'unsplash' ? settings.unsplashKey || undefined : undefined,
  };
}
