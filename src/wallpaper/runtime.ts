import { create } from 'zustand';
import { get, del } from 'idb-keyval';
import { engineConfigFrom, isNewBrowserSession, reportUnsplashDownload, wallpaperEngine } from './index';
import { sourceKeyOf, type Displayed, type EngineConfig, type WallpaperMeta } from './types';
import { computePageTone } from './pageTone';
import { resolveThemeTokens } from '../theme/themePresets';
import { useLayoutStore } from '../store/layoutStore';
import { toast } from '../store/toastStore';
import { UNSPLASH_MISSING_KEY_MESSAGE } from './providers/unsplash';

export type RuntimeStatus = 'idle' | 'loading' | 'ready' | 'error';

interface WallpaperRuntimeState {
  current: WallpaperMeta | null;
  url: string | null;
  status: RuntimeStatus;
  error: string | null;
  busy: boolean;
  canGoBack: boolean;
  /** In-flight refill/showFromSource calls per sourceKey (DESIGN §13.6 status line). */
  refilling: Record<string, number>;
  /** Bumped whenever the library or the current image changes; settings lists refresh on it. */
  libraryVersion: number;

  init: () => Promise<void>;
  onSettingsChanged: (
    previous: { source: string; query: string },
    next: { source: string; query: string },
  ) => Promise<void>;
  retrySource: () => Promise<void>;
  refillSource: () => Promise<void>;
  next: () => Promise<void>;
  previous: () => Promise<void>;
  togglePaused: () => Promise<void>;
  toggleFavorite: (id: string, favorite: boolean) => Promise<void>;
  dislikeCurrent: () => Promise<void>;
  downloadOriginal: () => Promise<void>;
  show: (id: string) => Promise<void>;
  removeImage: (id: string) => Promise<void>;
}

const LEGACY_KEY = 'local-wallpaper';
const LEGACY_MARKER = 'shining_legacy_wallpaper_migrated';
const HINT_KEY = 'shining_wallpaper_hint';

let activeUrl: string | null = null;
const pendingRevocations = new Map<string, number>();
const URL_REVOKE_FALLBACK_MS = 1500;
let requestToken = 0;
/** Display token: a slow decode must never paint over a newer image (B4). */
let applyToken = 0;
let initPromise: Promise<void> | null = null;

const currentSettings = () => useLayoutStore.getState().wallpaper;
const currentConfig = () => engineConfigFrom(currentSettings());

let favHintShown = false;
const HINT_SHOWN_KEY = 'shining_fav_hint_shown';

const hasShownFavHint = () => {
  if (favHintShown) return true;
  try {
    if (localStorage.getItem(HINT_SHOWN_KEY)) {
      favHintShown = true;
      return true;
    }
  } catch {
    // Private mode: fall back to the in-memory flag.
  }
  return false;
};

const markFavHintShown = () => {
  favHintShown = true;
  try {
    localStorage.setItem(HINT_SHOWN_KEY, '1');
  } catch {
    // Private mode: the in-memory flag still prevents repeats this session.
  }
};

const bumpLibrary = () =>
  useWallpaperRuntime.setState((state) => ({ libraryVersion: state.libraryVersion + 1 }));

const setRefilling = (key: string, delta: number) =>
  useWallpaperRuntime.setState((state) => {
    const count = (state.refilling[key] ?? 0) + delta;
    const refilling = { ...state.refilling };
    if (count > 0) refilling[key] = count;
    else delete refilling[key];
    return { refilling };
  });

const withRefilling = async <T>(key: string, run: () => Promise<T>): Promise<T> => {
  setRefilling(key, 1);
  try {
    return await run();
  } finally {
    setRefilling(key, -1);
  }
};

const clearActive = (status: RuntimeStatus = 'error', error: string | null = null) => {
  releaseUrl();
  useWallpaperRuntime.setState({ current: null, url: null, status, error });
  writeHint(null);
};

const emptyPoolMessage = (source: string): string => {
  if (source === 'local') return '本地图库为空';
  if (source === 'favorites') return '还没有收藏的壁纸';
  return '没有可用的壁纸';
};

const writeHint = (meta: WallpaperMeta | null) => {
  try {
    const { wallpaper, appearance } = useLayoutStore.getState();
    const pageTone = computePageTone(wallpaper, appearance, meta);
    const tokens = resolveThemeTokens(appearance, pageTone.isDark);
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
    // Hint is best effort; the page still applies the tone after hydration.
  }
};

const scheduleRevoke = (url: string) => {
  if (pendingRevocations.has(url)) return;
  const timer = window.setTimeout(() => {
    pendingRevocations.delete(url);
    if (url !== activeUrl) URL.revokeObjectURL(url);
  }, URL_REVOKE_FALLBACK_MS);
  pendingRevocations.set(url, timer);
};

/**
 * Called by WallpaperLayer after an outgoing layer unmounts from the DOM so its object URL
 * is revoked immediately without clipping the 320 ms crossfade.
 */
export const releaseWallpaperUrl = (url: string) => {
  const timer = pendingRevocations.get(url);
  if (timer === undefined) return;
  window.clearTimeout(timer);
  pendingRevocations.delete(url);
  if (url !== activeUrl) URL.revokeObjectURL(url);
};

const releaseUrl = () => {
  const previous = activeUrl;
  activeUrl = null;
  if (previous) scheduleRevoke(previous);
};

export const preload = (url: string) =>
  new Promise<void>((resolve, reject) => {
    const image = new Image();
    let settled = false;
    const cleanup = () => {
      image.onload = null;
      image.onerror = null;
    };
    const succeed = () => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve();
    };
    const failLoad = (error?: unknown) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(error instanceof Error ? error : new Error('壁纸图片解码失败'));
    };
    if (typeof image.decode === 'function') {
      image.onerror = () => failLoad();
      image.src = url;
      void image.decode().then(succeed, failLoad);
    } else {
      image.onload = succeed;
      image.onerror = () => failLoad();
      image.src = url;
    }
  });

const refreshCanGoBack = async () => {
  try {
    const state = await wallpaperEngine.getState();
    useWallpaperRuntime.setState({ canGoBack: state.back.length > 0 });
  } catch {
    useWallpaperRuntime.setState({ canGoBack: false });
  }
};

const apply = async (displayed: Displayed) => {
  const token = ++applyToken;
  const url = URL.createObjectURL(displayed.blob);
  try {
    await preload(url);
  } catch (error) {
    URL.revokeObjectURL(url);
    throw error;
  }
  if (token !== applyToken) {
    // A newer image was applied while this one was decoding: drop the stale result.
    URL.revokeObjectURL(url);
    return;
  }
  releaseUrl();
  activeUrl = url;
  useWallpaperRuntime.setState((state) => ({
    current: displayed.meta,
    url,
    status: 'ready',
    error: null,
    canGoBack: displayed.canGoBack ?? state.canGoBack,
  }));
  writeHint(displayed.meta);
  if (displayed.canGoBack === undefined) {
    void refreshCanGoBack();
  }
  bumpLibrary();
};

const fail = async (message?: string): Promise<string> => {
  const config = currentConfig();
  const key = sourceKeyOf(config);
  let error = message;
  if (!error) {
    try {
      const stats = await wallpaperEngine.stats();
      error = stats.failures[key]?.message;
    } catch {
      // Fall through to the pool message.
    }
  }
  const resolved = error ?? emptyPoolMessage(config.source);
  useWallpaperRuntime.setState({ status: 'error', error: resolved });
  return resolved;
};

const scheduleRefill = (finalize: boolean) => {
  const run = async () => {
    const settings = currentSettings();
    if (settings.source === 'color') return;
    const config = engineConfigFrom(settings);
    const sourceKey = sourceKeyOf(config);
    const token = ++requestToken;
    try {
      const result = await withRefilling(sourceKey, () => wallpaperEngine.refill(config));
      if (result.added.length > 0) bumpLibrary();
      if (!finalize || token !== requestToken) return;
      const latest = currentSettings();
      if (sourceKeyOf(engineConfigFrom(latest)) !== sourceKey) return;
      if (useWallpaperRuntime.getState().current) {
        useWallpaperRuntime.setState({ status: 'ready', error: null });
        return;
      }
      if (result.status === 'failed' || result.status === 'backoff') {
        await fail(result.message);
        bumpLibrary();
        return;
      }
      if (result.status === 'skipped') {
        await fail(emptyPoolMessage(config.source));
        bumpLibrary();
        return;
      }
      const displayed = await withRefilling(sourceKey, () => wallpaperEngine.showFromSource(config));
      if (displayed) {
        await apply(displayed);
      } else {
        await fail(result.message ?? emptyPoolMessage(config.source));
      }
    } catch (error) {
      if (finalize && token === requestToken && !useWallpaperRuntime.getState().current) {
        await fail(error instanceof Error ? error.message : undefined);
      }
    }
  };

  const idle = (window as Window & { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number })
    .requestIdleCallback;
  if (typeof idle === 'function') idle(() => void run(), { timeout: 2000 });
  else window.setTimeout(() => void run(), 1500);
};

const hasLegacyMarker = () => {
  try {
    return Boolean(localStorage.getItem(LEGACY_MARKER));
  } catch {
    return true;
  }
};

const markLegacyMigrated = () => {
  try {
    localStorage.setItem(LEGACY_MARKER, '1');
  } catch {
    // Ignore private-mode storage failures.
  }
};

/**
 * Imports the v0.1 single local wallpaper into the library exactly once.
 * Runs under a Web Lock and re-checks the marker inside it, so tabs restored together cannot
 * import the image twice. The marker is only set when there is nothing left to migrate, so a
 * failed import is retried on the next load (the old blob is kept until the import succeeds).
 */
const migrateLegacyLocalWallpaper = async () => {
  if (hasLegacyMarker()) return;

  const migrate = async () => {
    if (hasLegacyMarker()) return;
    try {
      const blob = await get<Blob>(LEGACY_KEY);
      if (!(blob instanceof Blob)) {
        markLegacyMigrated();
        return;
      }
      const meta = await wallpaperEngine.migrateLegacyLocalWallpaper(blob);
      if (!meta) {
        markLegacyMigrated();
        return;
      }
      await del(LEGACY_KEY);
      markLegacyMigrated();
      if (currentSettings().source === 'local') await wallpaperEngine.show(meta.id);
    } catch (error) {
      console.warn('[wallpaper] legacy local wallpaper migration failed', error);
    }
  };

  if (typeof navigator !== 'undefined' && navigator.locks) {
    await navigator.locks.request('shining-legacy-wallpaper', migrate);
  } else {
    await migrate();
  }
};

const inCurrentPool = (meta: WallpaperMeta) => {
  const settings = currentSettings();
  if (settings.source === 'local') return meta.origin === 'local';
  if (settings.source === 'favorites') return meta.favorite;
  if (settings.source === 'color') return false;
  return meta.sourceKey === sourceKeyOf(engineConfigFrom(settings));
};

const init = async (): Promise<void> => {
  if (initPromise) return initPromise;
  initPromise = (async () => {
    useWallpaperRuntime.setState({ status: 'loading', error: null });
    const settings = currentSettings();
    await migrateLegacyLocalWallpaper();

    if (settings.source === 'color') {
      clearActive('ready', null);
      void refreshCanGoBack();
      return;
    }

    const config = engineConfigFrom(currentSettings());
    const token = ++requestToken;
    let displayed: Displayed | null = null;
    try {
      displayed = await wallpaperEngine.resolveOnLoad(config, {
        isNewSession: config.rotation === 'session' ? await isNewBrowserSession() : false,
      });
    } catch (error) {
      await fail(error instanceof Error ? error.message : undefined);
      return;
    }
    if (token !== requestToken) return;

    if (!displayed) {
      useWallpaperRuntime.setState({ status: 'loading', error: null });
      try {
        displayed = await withRefilling(sourceKeyOf(config), () =>
          wallpaperEngine.showFromSource(config),
        );
      } catch (error) {
        await fail(error instanceof Error ? error.message : undefined);
        return;
      }
      if (token !== requestToken) return;
    }

    if (displayed) {
      try {
        await apply(displayed);
      } catch (error) {
        await fail(error instanceof Error ? error.message : undefined);
        return;
      }
      scheduleRefill(false);
      return;
    }

    useWallpaperRuntime.setState({ status: 'loading', error: null });
    scheduleRefill(true);
  })();
  return initPromise;
};

const loadFromSource = async (config: EngineConfig) => {
  const sourceKey = sourceKeyOf(config);
  const token = ++requestToken;
  useWallpaperRuntime.setState({ status: 'loading', error: null });
  let canGoBackUpdated = false;

  try {
    const displayed = await withRefilling(sourceKey, () => wallpaperEngine.showFromSource(config));
    if (token !== requestToken) return;
    const latest = currentSettings();
    if (latest.source === 'color') return;
    if (sourceKeyOf(engineConfigFrom(latest)) !== sourceKey) return;
    if (displayed) {
      await apply(displayed);
      canGoBackUpdated = displayed.canGoBack !== undefined;
    } else {
      const reason = await fail();
      notifyLibraryKept(reason);
      bumpLibrary();
    }
  } catch (error) {
    if (token === requestToken) {
      const reason = await fail(error instanceof Error ? error.message : undefined);
      notifyLibraryKept(reason);
      bumpLibrary();
    }
  }
  if (!canGoBackUpdated) void refreshCanGoBack();
};

/**
 * A user-initiated library switch keeps the old wallpaper on failure; background refills stay
 * silent (DESIGN §1.3).
 */
const notifyLibraryKept = (reason: string) => {
  // Empty local/favorites pools are not download failures (DESIGN §1.3).
  const source = currentSettings().source;
  if (source === 'local' || source === 'favorites') return;
  if (reason === UNSPLASH_MISSING_KEY_MESSAGE) return;
  if (!useWallpaperRuntime.getState().current) return;
  toast(`新壁纸下载失败：${reason}，已保留当前壁纸`, { tone: 'error' });
};

const onSettingsChanged: WallpaperRuntimeState['onSettingsChanged'] = async (previous, next) => {
  if (previous.source === next.source && previous.query === next.query) return;

  const settings = currentSettings();
  if (settings.source === 'color') {
    ++requestToken;
    clearActive('ready', null);
    useWallpaperRuntime.setState({ busy: false });
    void refreshCanGoBack();
    return;
  }

  await loadFromSource(engineConfigFrom(settings));
};

/** Unsplash key saved: only recover when there is no image or the last attempt failed (§13.6). */
const retrySource = async () => {
  const settings = currentSettings();
  if (settings.source !== 'unsplash') return;
  const runtime = useWallpaperRuntime.getState();
  if (runtime.current !== null && runtime.status !== 'error') return;
  await loadFromSource(engineConfigFrom(settings));
};

const refillSource = async () => {
  const settings = currentSettings();
  if (settings.source === 'color') return;
  const config = engineConfigFrom(settings);
  const sourceKey = sourceKeyOf(config);
  if ((useWallpaperRuntime.getState().refilling[sourceKey] ?? 0) > 0) return;
  const isEmptyRetry = useWallpaperRuntime.getState().current === null;
  const token = isEmptyRetry ? ++requestToken : null;
  if (isEmptyRetry) {
    useWallpaperRuntime.setState({ status: 'loading', error: null });
  }
  const isStillActiveEmptyRetry = () => {
    if (token === null || token !== requestToken) return false;
    if (useWallpaperRuntime.getState().current !== null) return false;
    const latest = currentSettings();
    return latest.source !== 'color' && sourceKeyOf(engineConfigFrom(latest)) === sourceKey;
  };
  try {
    const result = await withRefilling(sourceKey, () =>
      wallpaperEngine.refill(config, { manual: true }),
    );
    const latest = currentSettings();
    if (
      result.added.length > 0 &&
      useWallpaperRuntime.getState().current === null &&
      latest.source !== 'color' &&
      sourceKeyOf(engineConfigFrom(latest)) === sourceKey &&
      (token === null || token === requestToken)
    ) {
      await loadFromSource(engineConfigFrom(latest));
    } else {
      if (result.status === 'busy' && result.message) {
        toast(result.message);
      }
      if (isStillActiveEmptyRetry()) {
        await fail(result.message);
      }
    }
  } catch (error) {
    // The failure is recorded by the engine and shown in the source status line.
    if (isStillActiveEmptyRetry()) {
      await fail(error instanceof Error ? error.message : undefined);
    }
  } finally {
    bumpLibrary();
  }
};

const next = async () => {
  if (useWallpaperRuntime.getState().busy) return;
  const config = currentConfig();
  const token = ++requestToken;
  useWallpaperRuntime.setState({ busy: true });
  let canGoBackUpdated = false;
  try {
    const displayed = await withRefilling(sourceKeyOf(config), () => wallpaperEngine.next(config));
    if (token === requestToken && displayed) {
      await apply(displayed);
      canGoBackUpdated = displayed.canGoBack !== undefined;
    }
  } catch (error) {
    toast(`下一张壁纸获取失败：${error instanceof Error ? error.message : String(error)}`, {
      tone: 'error',
    });
  } finally {
    useWallpaperRuntime.setState({ busy: false });
    if (!canGoBackUpdated) void refreshCanGoBack();
  }
};

const previous = async () => {
  if (useWallpaperRuntime.getState().busy) return;
  useWallpaperRuntime.setState({ busy: true });
  let canGoBackUpdated = false;
  try {
    const displayed = await wallpaperEngine.previous();
    if (displayed) {
      await apply(displayed);
      canGoBackUpdated = displayed.canGoBack !== undefined;
    }
  } catch (error) {
    toast(`上一张壁纸加载失败：${error instanceof Error ? error.message : String(error)}`, {
      tone: 'error',
    });
  } finally {
    useWallpaperRuntime.setState({ busy: false });
    if (!canGoBackUpdated) void refreshCanGoBack();
  }
};

const togglePaused = async () => {
  const paused = currentSettings().paused;
  useLayoutStore.getState().setWallpaperSettings({ paused: !paused });
  toast(paused ? '已恢复自动更换' : '已固定这张壁纸，不会自动更换');
};

const toggleFavorite = async (id: string, favorite: boolean) => {
  const meta = await wallpaperEngine.setFavorite(id, favorite);
  if (!meta) return;
  if (useWallpaperRuntime.getState().current?.id === id) {
    useWallpaperRuntime.setState({ current: meta });
  }
  bumpLibrary();

  if (!favorite) {
    toast('已取消收藏');
    return;
  }
  if (hasShownFavHint()) {
    toast('已收藏');
    return;
  }
  markFavHintShown();
  toast('已收藏，可在 设置 → 壁纸 → 我的收藏 中查看');
};

const dislikeCurrent = async () => {
  const current = useWallpaperRuntime.getState().current;
  if (!current) return;
  const source = currentSettings().source;
  if (source === 'local') {
    await removeImage(current.id);
    return;
  }

  const config = currentConfig();
  const sourceKey = sourceKeyOf(config);
  await wallpaperEngine.ban(current.id);
  bumpLibrary();
  let failureMessage: string | undefined;
  try {
    const displayed = await withRefilling(sourceKey, () => wallpaperEngine.next(config));
    if (displayed) {
      await apply(displayed);
      toast('已隐藏这张壁纸');
      return;
    }
  } catch (error) {
    failureMessage = error instanceof Error && error.message ? error.message : undefined;
  }

  const resolvedError =
    source === 'favorites' ? '还没有收藏的壁纸' : (failureMessage ?? emptyPoolMessage(source));
  clearActive('error', resolvedError);
  toast(resolvedError);
  void refreshCanGoBack();
};

const downloadOriginal = async () => {
  const current = useWallpaperRuntime.getState().current;
  if (!current) return;
  try {
    const blob = await wallpaperEngine.getBlob(current.id);
    if (!blob) {
      toast('原图不可用', { tone: 'error' });
      return;
    }
    const mime = blob.type || current.mimeType || 'image/jpeg';
    const extension =
      mime === 'image/png'
        ? 'png'
        : mime === 'image/webp'
          ? 'webp'
          : mime === 'image/avif'
            ? 'avif'
            : mime === 'image/gif'
              ? 'gif'
              : 'jpg';
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    // Local images keep their own title (DESIGN §13.7); remote ids stay readable.
    const localName = current.origin === 'local' ? (current.title ?? '').trim() : '';
    const baseName =
      current.origin === 'local'
        ? localName.replace(/[\\/:*?"<>|]/g, '').trim() || 'shining-local'
        : `shining-${current.id.replaceAll(':', '-')}`;
    anchor.download = `${baseName}.${extension}`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 10_000);

    if (current.origin === 'unsplash' && current.downloadLocation) {
      void reportUnsplashDownload(current.downloadLocation, currentSettings().unsplashKey);
    }
  } catch (error) {
    toast(`下载原图失败：${error instanceof Error ? error.message : String(error)}`, {
      tone: 'error',
    });
  }
};

const show = async (id: string) => {
  try {
    const displayed = await wallpaperEngine.show(id);
    if (displayed) await apply(displayed);
  } catch (error) {
    toast(`壁纸加载失败：${error instanceof Error ? error.message : String(error)}`, { tone: 'error' });
  }
};

const removeImage = async (id: string) => {
  if (!window.confirm('从本地图库删除这张图片？')) return;
  const wasCurrent = useWallpaperRuntime.getState().current?.id === id;
  try {
    const displayed = await wallpaperEngine.remove(id, currentConfig());
    if (displayed && inCurrentPool(displayed.meta)) {
      await apply(displayed);
      toast('已从本地图库删除');
      return;
    }
    bumpLibrary();
    if (wasCurrent) {
      clearActive('error', null);
      toast('本地图库为空');
      return;
    }
    toast('已从本地图库删除');
  } catch (error) {
    toast(`删除图片失败：${error instanceof Error ? error.message : String(error)}`, { tone: 'error' });
  }
};

export const useWallpaperRuntime = create<WallpaperRuntimeState>()(() => ({
  current: null,
  url: null,
  status: 'idle',
  error: null,
  busy: false,
  canGoBack: false,
  refilling: {},
  libraryVersion: 0,
  init,
  onSettingsChanged,
  retrySource,
  refillSource,
  next,
  previous,
  togglePaused,
  toggleFavorite,
  dislikeCurrent,
  downloadOriginal,
  show,
  removeImage,
}));
