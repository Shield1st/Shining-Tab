import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { X, Upload, RefreshCw, Search, Plus, Check } from 'lucide-react';
import clsx from 'clsx';
import { useShallow } from 'zustand/react/shallow';
import { useLayoutStore, type ShortcutIconMode } from '../store/layoutStore';
import { DEFAULT_ITEM_SIZES } from '../store/migrations';
import {
  CURATED_SITES,
  CURATED_SITE_FILTER_OPTIONS,
  collectDestinationShortcutUrls,
  filterCuratedSites,
  getSiteHostname,
  normalizeSiteUrlForDedup,
  type CuratedSite,
  type CuratedSiteFilterId,
} from '../data/curatedSites';
import { FetchAbortError, fetchWithTimeout, readBoundedText } from '../utils/fetchResilience';
import {
  BADGE_COLOR_PRESETS,
  EMOJI_GLASS_BG_ID,
  SHORTCUT_EMOJI_PRESETS,
  clampBadgeText,
  clampShortcutEmoji,
  fetchBestShortcutIcon,
} from '../utils/shortcutHelpers';
import { Z_INDEX } from '../utils/overlayGuard';
import {
  SAFE_RASTER_ICON_ACCEPT,
  normalizeShortcutUrl,
  sanitizeRasterIconDataUrl,
  validateCustomIconFile,
} from '../utils/safeUrl';
import { ShortcutIcon } from './ShortcutIcon';
import { getPageDisplayName } from '../utils/workspacePages';
import { GlassModal, GlassModalFooter } from './ui/GlassModal';

export const SHORTCUT_HTML_TIMEOUT_MS = 6_000;
export const SHORTCUT_HTML_MAX_BYTES = 256 * 1024;
const INVALID_URL_ERROR_MESSAGE = '请输入有效的 http:// 或 https:// 网址';

type ModalModeTab = 'custom' | 'directory';

const MODAL_MODE_TABS: readonly { id: ModalModeTab; label: string }[] = [
  { id: 'custom', label: '自定义网址' },
  { id: 'directory', label: '常用网站' },
] as const;

function createCuratedShortcutId(siteId: string): string {
  return `shortcut-${siteId}-${Date.now()}`;
}

type ParsedShortcutDestination = {
  targetFolderId: string | null;
  targetPageIndex: number;
};

function parseShortcutDestination(
  destination: string,
  fallbackPageIndex: number,
): ParsedShortcutDestination {
  if (destination.startsWith('folder:')) {
    const folderId = destination.slice('folder:'.length);
    if (folderId) {
      return {
        targetFolderId: folderId,
        targetPageIndex: fallbackPageIndex,
      };
    }
  }

  const parsedPageIndex = destination.startsWith('page:')
    ? Number.parseInt(destination.slice('page:'.length), 10)
    : fallbackPageIndex;

  return {
    targetFolderId: null,
    targetPageIndex:
      Number.isFinite(parsedPageIndex) && parsedPageIndex >= 0
        ? parsedPageIndex
        : fallbackPageIndex,
  };
}

type IconEditorTab = 'auto' | 'text' | 'emoji' | 'manual';

const ICON_EDITOR_TABS: readonly { id: IconEditorTab; label: string }[] = [
  { id: 'auto', label: '自动图标' },
  { id: 'text', label: '文字徽标' },
  { id: 'emoji', label: 'Emoji' },
  { id: 'manual', label: '上传图片' },
] as const;

export function AddShortcutModal() {
  const {
    pages,
    pageMeta,
    currentPage,
    isAddShortcutOpen,
    toggleAddShortcut,
    addItem,
    addShortcutToFolder,
    editItem,
    updateFolderShortcut,
    moveShortcutToPage,
    moveShortcutToFolder,
    editingWidgetId,
    setEditingWidgetId,
    editingFolderShortcut,
    setEditingFolderShortcut,
    pendingAddPosition,
    setPendingAddPosition,
    pendingShortcutData,
    setPendingShortcutData,
    pendingShortcutFolderId,
    setPendingShortcutFolderId,
  } = useLayoutStore(
    useShallow((state) => ({
      pages: state.pages,
      pageMeta: state.pageMeta,
      currentPage: state.currentPage,
      isAddShortcutOpen: state.isAddShortcutOpen,
      toggleAddShortcut: state.toggleAddShortcut,
      addItem: state.addItem,
      addShortcutToFolder: state.addShortcutToFolder,
      editItem: state.editItem,
      updateFolderShortcut: state.updateFolderShortcut,
      moveShortcutToPage: state.moveShortcutToPage,
      moveShortcutToFolder: state.moveShortcutToFolder,
      editingWidgetId: state.editingWidgetId,
      setEditingWidgetId: state.setEditingWidgetId,
      editingFolderShortcut: state.editingFolderShortcut,
      setEditingFolderShortcut: state.setEditingFolderShortcut,
      pendingAddPosition: state.pendingAddPosition,
      setPendingAddPosition: state.setPendingAddPosition,
      pendingShortcutData: state.pendingShortcutData,
      setPendingShortcutData: state.setPendingShortcutData,
      pendingShortcutFolderId: state.pendingShortcutFolderId,
      setPendingShortcutFolderId: state.setPendingShortcutFolderId,
    })),
  );

  const [urlInput, setUrlInput] = useState('');
  const [titleInput, setTitleInput] = useState('');
  const [base64Icon, setBase64Icon] = useState('');
  const [iconMode, setIconMode] = useState<ShortcutIconMode>('auto');
  const [iconText, setIconText] = useState('');
  const [iconBgColor, setIconBgColor] = useState('');
  const [iconEmoji, setIconEmoji] = useState('');
  const [destination, setDestination] = useState(() => `page:${currentPage}`);
  const [modeTab, setModeTab] = useState<ModalModeTab>('custom');
  const [directoryCategory, setDirectoryCategory] = useState<CuratedSiteFilterId>('all');
  const [directoryQuery, setDirectoryQuery] = useState('');
  const [urlError, setUrlError] = useState<string | null>(null);
  const [iconError, setIconError] = useState<string | null>(null);
  const [isFetching, setIsFetching] = useState(false);
  const [pendingFetchUrl, setPendingFetchUrl] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const skipNextUrlBlurFetchRef = useRef(false);
  const fetchControllerRef = useRef<AbortController | null>(null);
  const fetchTokenRef = useRef(0);

  const isEditing = Boolean(editingWidgetId || editingFolderShortcut);
  const showModeTabs = !isEditing && !pendingShortcutData;
  const effectiveModeTab: ModalModeTab = showModeTabs ? modeTab : 'custom';
  const activeTab: IconEditorTab = iconMode === 'letter' ? 'text' : iconMode;

  const destinationShortcutUrls = useMemo(
    () => collectDestinationShortcutUrls(pages, destination),
    [pages, destination],
  );

  const parsedDestination = useMemo(
    () => parseShortcutDestination(destination, currentPage),
    [destination, currentPage],
  );

  const filteredCuratedSites = useMemo(
    () => filterCuratedSites(CURATED_SITES, directoryCategory, directoryQuery),
    [directoryCategory, directoryQuery],
  );

  const folderOptions = useMemo(() => {
    const folders: { id: string; title: string; pageIndex: number }[] = [];
    pages.forEach((page, pageIndex) => {
      page.forEach((item) => {
        if (item.type === 'folder') {
          folders.push({
            id: item.i,
            title: item.data?.title?.trim() || '文件夹',
            pageIndex,
          });
        }
      });
    });
    return folders;
  }, [pages]);

  const directoryFooterText = useMemo(() => {
    if (parsedDestination.targetFolderId) {
      const targetFolder = folderOptions.find(
        (folder) => folder.id === parsedDestination.targetFolderId,
      );
      if (targetFolder) {
        return `点击“添加”可连续加入「${targetFolder.title}」`;
      }
    }

    if (parsedDestination.targetPageIndex === currentPage) {
      return '点击“添加”可连续加入当前页';
    }

    return `点击“添加”可连续加入${getPageDisplayName(parsedDestination.targetPageIndex, pageMeta)}`;
  }, [currentPage, folderOptions, pageMeta, parsedDestination]);

  const cancelActiveFetch = useCallback(() => {
    fetchTokenRef.current += 1;
    fetchControllerRef.current?.abort();
    fetchControllerRef.current = null;
  }, []);

  const startFetchRequest = () => {
    cancelActiveFetch();
    const token = fetchTokenRef.current;
    const controller = new AbortController();
    fetchControllerRef.current = controller;
    return { token, controller };
  };

  useEffect(() => {
    if (!isAddShortcutOpen) {
      cancelActiveFetch();
    }
  }, [isAddShortcutOpen, cancelActiveFetch]);

  useEffect(
    () => () => {
      cancelActiveFetch();
    },
    [cancelActiveFetch],
  );

  useEffect(() => {
    if (!isAddShortcutOpen) return;

    const timerId = window.setTimeout(() => {
      const storePages = useLayoutStore.getState().pages;
      const storeCurrentPage = useLayoutStore.getState().currentPage;
      setUrlError(null);
      setIconError(null);

      if (editingFolderShortcut) {
        let folderShortcut = null;
        for (const page of storePages) {
          const folderItem = page.find(
            (layoutItem) =>
              layoutItem.i === editingFolderShortcut.folderId && layoutItem.type === 'folder',
          );
          if (folderItem) {
            folderShortcut =
              folderItem.data?.items?.find((item) => item.id === editingFolderShortcut.shortcutId) ??
              null;
            break;
          }
        }

        if (folderShortcut) {
          setUrlInput(folderShortcut.url || '');
          setTitleInput(folderShortcut.title || '');
          setBase64Icon(folderShortcut.base64Icon || '');
          setIconMode(folderShortcut.iconMode ?? 'auto');
          setIconText(folderShortcut.iconText || '');
          setIconBgColor(folderShortcut.iconBgColor || '');
          setIconEmoji(folderShortcut.iconEmoji || '');
        }
        setDestination(`folder:${editingFolderShortcut.folderId}`);
        setPendingFetchUrl(null);
        return;
      }

      if (editingWidgetId) {
        let foundItem = null;
        let foundPageIndex = storeCurrentPage;
        for (let pageIndex = 0; pageIndex < storePages.length; pageIndex += 1) {
          const match = storePages[pageIndex].find((layoutItem) => layoutItem.i === editingWidgetId);
          if (match) {
            foundItem = match;
            foundPageIndex = pageIndex;
            break;
          }
        }

        if (foundItem?.data) {
          setUrlInput(foundItem.data.url || '');
          setTitleInput(foundItem.data.title || '');
          setBase64Icon(foundItem.data.base64Icon || '');
          setIconMode(foundItem.data.iconMode ?? 'auto');
          setIconText(foundItem.data.iconText || '');
          setIconBgColor(foundItem.data.iconBgColor || '');
          setIconEmoji(foundItem.data.iconEmoji || '');
        }
        setDestination(`page:${foundPageIndex}`);
        setPendingFetchUrl(null);
        return;
      }

      const storePendingFolderId = useLayoutStore.getState().pendingShortcutFolderId;
      const hasPendingFolder = Boolean(
        storePendingFolderId &&
          storePages.some((page) =>
            page.some((item) => item.i === storePendingFolderId && item.type === 'folder'),
          ),
      );
      const defaultDestination = hasPendingFolder
        ? `folder:${storePendingFolderId}`
        : `page:${storeCurrentPage}`;

      if (pendingShortcutData) {
        setUrlInput(pendingShortcutData.url || '');
        setTitleInput(pendingShortcutData.title || '');
        setBase64Icon('');
        setIconMode('auto');
        setIconText('');
        setIconBgColor('');
        setIconEmoji('');
        setDestination(defaultDestination);
        setPendingFetchUrl(pendingShortcutData.url || null);
        return;
      }

      setUrlInput('');
      setTitleInput('');
      setBase64Icon('');
      setIconMode('auto');
      setIconText('');
      setIconBgColor('');
      setIconEmoji('');
      setDestination(defaultDestination);
      setPendingFetchUrl(null);
      setModeTab('custom');
      setDirectoryCategory('all');
      setDirectoryQuery('');
    }, 0);

    return () => {
      window.clearTimeout(timerId);
    };
  }, [
    editingFolderShortcut,
    editingWidgetId,
    isAddShortcutOpen,
    pendingShortcutData,
    pendingShortcutFolderId,
  ]);

  const handleClose = useCallback(() => {
    cancelActiveFetch();
    if (useLayoutStore.getState().isAddShortcutOpen) {
      toggleAddShortcut();
    }
    setEditingWidgetId(null);
    setEditingFolderShortcut(null);
    setPendingAddPosition(null);
    setPendingShortcutData(null);
    setPendingShortcutFolderId(null);
    setPendingFetchUrl(null);
    setUrlError(null);
    setIconError(null);
    setIsFetching(false);
    setModeTab('custom');
    setDirectoryCategory('all');
    setDirectoryQuery('');
  }, [
    cancelActiveFetch,
    toggleAddShortcut,
    setEditingWidgetId,
    setEditingFolderShortcut,
    setPendingAddPosition,
    setPendingShortcutData,
    setPendingShortcutFolderId,
  ]);

  const handleSelectModeTab = (tab: ModalModeTab) => {
    if (tab === 'directory') {
      cancelActiveFetch();
      setIsFetching(false);
    }
    setModeTab(tab);
  };

  const handleAddCuratedSite = (site: CuratedSite) => {
    const normalized = normalizeSiteUrlForDedup(site.url);
    if (normalized && destinationShortcutUrls.has(normalized)) {
      return;
    }

    const { targetFolderId, targetPageIndex } = parseShortcutDestination(destination, currentPage);
    const id = createCuratedShortcutId(site.id);

    if (targetFolderId) {
      addShortcutToFolder(targetFolderId, {
        id,
        title: site.title,
        url: site.url,
        iconMode: 'auto',
      });
      return;
    }

    const size = DEFAULT_ITEM_SIZES.shortcut;
    const usePendingPosition = targetPageIndex === currentPage && Boolean(pendingAddPosition);
    const position =
      usePendingPosition && pendingAddPosition ? pendingAddPosition : { x: 0, y: Infinity };
    const added = addItem(
      {
        i: id,
        x: position.x,
        y: position.y,
        w: size.w,
        h: size.h,
        type: 'shortcut',
        data: {
          title: site.title,
          url: site.url,
          iconMode: 'auto',
        },
      },
      targetPageIndex,
    );

    if (!added) return;

    if (usePendingPosition) {
      setPendingAddPosition(null);
    }
  };
  const handleSelectIconTab = (tab: IconEditorTab) => {
    setIconError(null);
    if (tab !== 'auto') {
      cancelActiveFetch();
      setIsFetching(false);
    }

    if (tab === 'text') {
      setIconMode('text');
      if (!iconBgColor || iconBgColor === EMOJI_GLASS_BG_ID) {
        setIconBgColor(BADGE_COLOR_PRESETS[0].id);
      }
      return;
    }

    if (tab === 'emoji') {
      setIconMode('emoji');
      if (!iconEmoji) {
        setIconEmoji(SHORTCUT_EMOJI_PRESETS[0]);
      }
      if (!iconBgColor) {
        setIconBgColor(EMOJI_GLASS_BG_ID);
      }
      return;
    }

    setIconMode(tab);
  };

  const handleAddShortcut = (event: React.FormEvent) => {
    event.preventDefault();
    if (!urlInput.trim()) return;

    const finalUrl = normalizeShortcutUrl(urlInput);
    if (!finalUrl) {
      setUrlError(INVALID_URL_ERROR_MESSAGE);
      return;
    }

    setUrlError(null);

    let fallbackTitle = titleInput;
    if (!fallbackTitle) {
      try {
        fallbackTitle = new URL(finalUrl).hostname.replace(/^www\./, '');
      } catch {
        fallbackTitle = '新快捷方式';
      }
    }

    const normalizedIconText =
      iconMode === 'text' ? clampBadgeText(iconText, 4) || undefined : undefined;
    const normalizedIconEmoji =
      iconMode === 'emoji'
        ? clampShortcutEmoji(iconEmoji) || SHORTCUT_EMOJI_PRESETS[0]
        : undefined;
    const normalizedIconBgColor =
      iconMode === 'text' || iconMode === 'emoji' ? iconBgColor || undefined : undefined;
    const safeBase64Icon = sanitizeRasterIconDataUrl(base64Icon) || undefined;

    const widgetData = {
      title: fallbackTitle,
      url: finalUrl,
      base64Icon:
        iconMode === 'auto' || iconMode === 'manual' ? safeBase64Icon : undefined,
      iconMode,
      iconText: normalizedIconText,
      iconBgColor: normalizedIconBgColor,
      iconEmoji: normalizedIconEmoji,
    };

    const { targetFolderId, targetPageIndex } = parseShortcutDestination(destination, currentPage);

    if (editingFolderShortcut) {
      updateFolderShortcut(
        editingFolderShortcut.folderId,
        editingFolderShortcut.shortcutId,
        widgetData,
      );

      if (targetFolderId && targetFolderId !== editingFolderShortcut.folderId) {
        const moved = moveShortcutToFolder(
          {
            type: 'folder-shortcut',
            folderId: editingFolderShortcut.folderId,
            shortcutId: editingFolderShortcut.shortcutId,
          },
          targetFolderId,
        );
        if (!moved) return;
      } else if (!targetFolderId) {
        const moved = moveShortcutToPage(
          {
            type: 'folder-shortcut',
            folderId: editingFolderShortcut.folderId,
            shortcutId: editingFolderShortcut.shortcutId,
          },
          targetPageIndex,
        );
        if (!moved) return;
      }
    } else if (editingWidgetId) {
      const storePages = useLayoutStore.getState().pages;
      const sourcePageIndex = storePages.findIndex((page) =>
        page.some((item) => item.i === editingWidgetId),
      );
      editItem(editingWidgetId, widgetData);

      if (targetFolderId) {
        const moved = moveShortcutToFolder(
          { type: 'layout-item', itemId: editingWidgetId },
          targetFolderId,
        );
        if (!moved) return;
      } else if (sourcePageIndex !== -1 && targetPageIndex !== sourcePageIndex) {
        const moved = moveShortcutToPage(
          { type: 'layout-item', itemId: editingWidgetId },
          targetPageIndex,
        );
        if (!moved) return;
      }
    } else {
      const id = `shortcut-${Date.now()}`;
      if (targetFolderId) {
        const added = addShortcutToFolder(targetFolderId, {
          id,
          ...widgetData,
        });
        if (!added) return;
      } else {
        const size = DEFAULT_ITEM_SIZES.shortcut;
        const position =
          targetPageIndex === currentPage && pendingAddPosition
            ? pendingAddPosition
            : { x: 0, y: Infinity };
        const added = addItem(
          {
            i: id,
            x: position.x,
            y: position.y,
            w: size.w,
            h: size.h,
            type: 'shortcut',
            data: widgetData,
          },
          targetPageIndex,
        );

        if (!added) return;
      }
    }

    handleClose();
  };

  const fetchMetadata = async (url: string) => {
    const targetUrl = normalizeShortcutUrl(url);
    if (!targetUrl) return;

    const { token, controller } = startFetchRequest();
    const isStale = () => token !== fetchTokenRef.current || controller.signal.aborted;

    setIsFetching(true);

    try {
      if (iconMode === 'auto') {
        const icon = await fetchBestShortcutIcon(targetUrl, undefined, controller.signal);
        if (isStale()) return;
        setBase64Icon(icon || '');
      }

      if (!titleInput.trim()) {
        try {
          const response = await fetchWithTimeout(
            targetUrl,
            { signal: controller.signal },
            { timeoutMs: SHORTCUT_HTML_TIMEOUT_MS },
          );
          const text = await readBoundedText(response, SHORTCUT_HTML_MAX_BYTES);
          if (isStale()) return;
          const doc = new DOMParser().parseFromString(text, 'text/html');
          const resolvedTitle = doc.title.trim();
          if (resolvedTitle) {
            setTitleInput((prev) => (prev.trim() ? prev : resolvedTitle));
          } else {
            throw new Error('No title tag');
          }
        } catch (error) {
          if (isStale() || error instanceof FetchAbortError) return;
          try {
            const hostname = new URL(targetUrl).hostname;
            const parts = hostname.split('.');
            let name = parts[0];
            if (name === 'www' && parts.length > 1) name = parts[1];
            name = name.charAt(0).toUpperCase() + name.slice(1);
            setTitleInput((prev) => (prev.trim() ? prev : name));
          } catch {
            // Ignore invalid fallback URL.
          }
        }
      }
    } finally {
      if (token === fetchTokenRef.current) {
        fetchControllerRef.current = null;
        setIsFetching(false);
      }
    }
  };

  const handleRefetchIcon = async () => {
    if (!urlInput.trim()) return;

    const targetUrl = normalizeShortcutUrl(urlInput);
    if (!targetUrl) {
      setUrlError(INVALID_URL_ERROR_MESSAGE);
      return;
    }

    setUrlError(null);
    const { token, controller } = startFetchRequest();
    const isStale = () => token !== fetchTokenRef.current || controller.signal.aborted;

    setIsFetching(true);

    try {
      const icon = await fetchBestShortcutIcon(targetUrl, undefined, controller.signal);
      if (isStale()) return;
      setBase64Icon(icon || '');
      setIconMode('auto');
    } finally {
      if (token === fetchTokenRef.current) {
        fetchControllerRef.current = null;
        setIsFetching(false);
      }
    }
  };

  const handleCustomIconUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    const validation = validateCustomIconFile(file);
    if (!validation.ok) {
      setIconError(validation.error);
      return;
    }

    setIconError(null);
    cancelActiveFetch();
    setIsFetching(true);

    try {
      const nextBase64Icon = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => {
          if (typeof reader.result === 'string') {
            resolve(reader.result);
            return;
          }

          reject(new Error('Invalid icon file'));
        };
        reader.onerror = () => reject(reader.error ?? new Error('Failed to read icon file'));
        reader.readAsDataURL(file);
      });

      const safeDataUrl = sanitizeRasterIconDataUrl(nextBase64Icon);
      if (!safeDataUrl) {
        setIconError('仅支持 PNG、JPG、WebP、GIF 或 ICO 格式的图片');
        return;
      }

      setBase64Icon(safeDataUrl);
      setIconMode('manual');
    } catch (error) {
      console.error('Failed to read custom shortcut icon', error);
      setIconError('读取图标文件失败，请重试');
    } finally {
      setIsFetching(false);
    }
  };

  useEffect(() => {
    if (!pendingFetchUrl) return;

    const timerId = window.setTimeout(() => {
      void fetchMetadata(pendingFetchUrl);
      setPendingFetchUrl(null);
    }, 0);

    return () => {
      window.clearTimeout(timerId);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingFetchUrl]);

  const handleUrlBlur = () => {
    if (skipNextUrlBlurFetchRef.current) {
      skipNextUrlBlurFetchRef.current = false;
      return;
    }

    if (!urlInput.trim()) {
      setUrlError(null);
      return;
    }

    const normalized = normalizeShortcutUrl(urlInput);
    if (!normalized) {
      cancelActiveFetch();
      setIsFetching(false);
      setUrlError(INVALID_URL_ERROR_MESSAGE);
      return;
    }

    setUrlError(null);
    if (normalized !== urlInput) {
      setUrlInput(normalized);
    }
    void fetchMetadata(normalized);
  };

  return (
    <GlassModal
      open={isAddShortcutOpen}
      onClose={handleClose}
      layer="add-shortcut-modal"
      zIndex={Z_INDEX.modal}
      title={isEditing ? '编辑快捷方式' : '添加网页快捷方式'}
      maxWidthClassName={effectiveModeTab === 'directory' ? 'max-w-lg' : 'max-w-md'}
      bodyClassName="p-0"
    >
      {showModeTabs && (
        <div className="px-6 pb-3">
          <div
            role="tablist"
            aria-label="添加方式"
            className="grid grid-cols-2 gap-1 rounded-xl bg-black/[0.05] p-1 dark:bg-white/[0.07]"
          >
            {MODAL_MODE_TABS.map((tab) => {
              const selected = effectiveModeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onMouseDown={() => {
                    skipNextUrlBlurFetchRef.current = true;
                  }}
                  onClick={() => handleSelectModeTab(tab.id)}
                  className={clsx(
                    'rounded-lg px-3 py-1.5 text-xs font-medium transition-all',
                    selected
                      ? 'bg-white/90 text-[var(--accent)] shadow-sm dark:bg-zinc-800 dark:text-[var(--accent)]'
                      : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200',
                  )}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="px-6 pb-3.5">
        <label
          htmlFor="shortcut-destination-select"
          className="mb-1.5 block text-[12.5px] font-medium text-zinc-600 dark:text-zinc-300"
        >
          {isEditing ? '所在位置' : '保存到'}
        </label>
        <select
          id="shortcut-destination-select"
          aria-label={isEditing ? '所在位置' : '保存到'}
          value={destination}
          onChange={(event) => setDestination(event.target.value)}
          className="w-full rounded-xl border border-white/70 bg-white/60 px-3.5 py-2 text-sm text-zinc-800 outline-none transition-all focus:border-[var(--accent)] focus:bg-white/90 focus:ring-4 focus:ring-[var(--accent-soft)] dark:border-white/10 dark:bg-white/[0.07] dark:text-zinc-100 dark:focus:bg-zinc-900/80"
        >
          <optgroup label="页面">
            {pages.map((_, pageIndex) => (
              <option key={`page:${pageIndex}`} value={`page:${pageIndex}`}>
                {getPageDisplayName(pageIndex, pageMeta)}
              </option>
            ))}
          </optgroup>
          {folderOptions.length > 0 && (
            <optgroup label="文件夹">
              {folderOptions.map((folder) => (
                <option key={`folder:${folder.id}`} value={`folder:${folder.id}`}>
                  {getPageDisplayName(folder.pageIndex, pageMeta)} · {folder.title}
                </option>
              ))}
            </optgroup>
          )}
        </select>
      </div>

      {effectiveModeTab === 'directory' ? (
        <>
          <div className="space-y-3 px-6 pb-4">
            <div className="relative">
              <Search
                size={15}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400"
              />
              <input
                type="search"
                aria-label="搜索常用网站"
                placeholder="搜索常用网站"
                value={directoryQuery}
                onChange={(event) => setDirectoryQuery(event.target.value)}
                className="w-full rounded-xl border border-white/70 bg-white/60 py-2 pl-9 pr-8 text-sm text-zinc-800 outline-none transition-all focus:border-[var(--accent)] focus:bg-white/90 focus:ring-2 focus:ring-[var(--accent-soft)] dark:border-white/10 dark:bg-white/[0.07] dark:text-zinc-100 dark:focus:bg-zinc-900/80"
              />
              {directoryQuery && (
                <button
                  type="button"
                  aria-label="清空搜索"
                  onClick={() => setDirectoryQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-0.5 text-zinc-400 transition-colors hover:bg-black/5 hover:text-zinc-600 dark:hover:bg-white/10 dark:hover:text-zinc-200"
                >
                  <X size={14} />
                </button>
              )}
            </div>

            <div className="flex flex-wrap gap-1.5" role="group" aria-label="网站分类">
              {CURATED_SITE_FILTER_OPTIONS.map((option) => {
                const active = directoryCategory === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setDirectoryCategory(option.id)}
                    className={clsx(
                      'rounded-full px-3 py-1 text-xs font-medium transition-all',
                      active
                        ? 'bg-[var(--accent)] text-white shadow-sm'
                        : 'border border-slate-200/70 bg-white/60 text-zinc-600 hover:bg-white/85 hover:text-zinc-900 dark:border-white/10 dark:bg-white/[0.07] dark:text-zinc-300 dark:hover:bg-white/15 dark:hover:text-zinc-100',
                    )}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>

            <div className="max-h-[320px] overflow-y-auto pr-0.5">
              {filteredCuratedSites.length > 0 ? (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {filteredCuratedSites.map((site) => {
                    const normalized = normalizeSiteUrlForDedup(site.url);
                    const isAdded = Boolean(normalized && destinationShortcutUrls.has(normalized));
                    const hostname = getSiteHostname(site.url);

                    return (
                      <div
                        key={site.id}
                        data-curated-site-id={site.id}
                        className="flex items-center gap-2.5 rounded-xl border border-white/60 bg-white/55 px-2.5 py-2 transition-colors hover:border-slate-300/80 dark:border-white/10 dark:bg-white/[0.05] dark:hover:border-white/20"
                      >
                        <ShortcutIcon
                          title={site.title}
                          url={site.url}
                          iconMode="auto"
                          className="h-8 w-8 border border-white/70 bg-white/85 p-1 dark:border-white/10 dark:bg-zinc-900/80"
                          imageClassName="h-full w-full rounded-lg object-contain"
                          letterClassName="text-sm font-bold"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-xs font-medium text-zinc-800 dark:text-zinc-100">
                            {site.title}
                          </div>
                          <div className="truncate text-[11px] text-zinc-500 dark:text-zinc-400">
                            {hostname}
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={isAdded}
                          onClick={() => handleAddCuratedSite(site)}
                          className={clsx(
                            'inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium transition-colors',
                            isAdded
                              ? 'cursor-not-allowed bg-zinc-200/80 text-zinc-500 dark:bg-zinc-800 dark:text-zinc-500'
                              : 'bg-[var(--accent)] text-white hover:brightness-110',
                          )}
                        >
                          {isAdded ? (
                            <>
                              <Check size={12} />
                              <span>已添加</span>
                            </>
                          ) : (
                            <>
                              <Plus size={12} />
                              <span>添加</span>
                            </>
                          )}
                        </button>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300/70 py-8 text-center dark:border-white/15">
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    未找到匹配的常用网站
                  </p>
                  {(directoryCategory !== 'all' || directoryQuery) && (
                    <button
                      type="button"
                      onClick={() => {
                        setDirectoryCategory('all');
                        setDirectoryQuery('');
                      }}
                      className="mt-2 text-xs font-medium text-[var(--accent)] hover:underline"
                    >
                      重置筛选
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          <GlassModalFooter>
            <span className="text-xs text-zinc-500 dark:text-zinc-400">
              {directoryFooterText}
            </span>
            <button
              type="button"
              onClick={handleClose}
              className="rounded-xl border border-slate-200/65 bg-white/60 px-4 py-2 text-xs font-medium text-zinc-700 transition-colors hover:bg-white/85 dark:border-white/10 dark:bg-white/10 dark:text-zinc-200 dark:hover:bg-white/15"
            >
              完成
            </button>
          </GlassModalFooter>
        </>
      ) : (
        <form onSubmit={handleAddShortcut}>
          <div className="space-y-3.5 px-6 pb-5">
            <div>
              <label className="mb-1.5 block text-[12.5px] font-medium text-zinc-600 dark:text-zinc-300">
                网址链接 (URL)
              </label>
              <div className="relative">
                <input
                  autoFocus
                  type="text"
                  placeholder="例如: bilibili.com"
                  aria-invalid={Boolean(urlError)}
                  className={clsx(
                    'w-full rounded-xl border bg-white/60 px-3.5 py-2.5 text-sm text-zinc-800 outline-none transition-all focus:bg-white/90 focus:ring-4 dark:bg-white/[0.07] dark:text-zinc-100 dark:focus:bg-zinc-900/80',
                    urlError
                      ? 'border-red-400 focus:border-red-500 focus:ring-red-500/20 dark:border-red-500/70'
                      : 'border-white/70 focus:border-[var(--accent)] focus:ring-[var(--accent-soft)] dark:border-white/10',
                  )}
                  value={urlInput}
                  onChange={(event) => {
                    setUrlInput(event.target.value);
                    if (urlError) setUrlError(null);
                  }}
                  onBlur={handleUrlBlur}
                />
                {isFetching && (
                  <div className="absolute right-3 top-1/2 -translate-y-1/2">
                    <div className="h-4 w-4 animate-spin rounded-full border-2 border-[var(--accent)] border-t-transparent" />
                  </div>
                )}
              </div>
              {urlError && (
                <p role="alert" className="mt-1 text-xs text-red-500 dark:text-red-400">
                  {urlError}
                </p>
              )}
            </div>

            <div className="flex items-end gap-3">
              <div className="flex-1">
                <label className="mb-1.5 block text-[12.5px] font-medium text-zinc-600 dark:text-zinc-300">
                  标题 (可选)
                </label>
                <input
                  type="text"
                  placeholder="网站标题"
                  className="w-full rounded-xl border border-white/70 bg-white/60 px-3.5 py-2.5 text-sm text-zinc-800 outline-none transition-all focus:border-[var(--accent)] focus:bg-white/90 focus:ring-4 focus:ring-[var(--accent-soft)] dark:border-white/10 dark:bg-white/[0.07] dark:text-zinc-100 dark:focus:bg-zinc-900/80"
                  value={titleInput}
                  onChange={(event) => setTitleInput(event.target.value)}
                />
              </div>
              <div className="shrink-0">
                <ShortcutIcon
                  title={titleInput}
                  url={urlInput}
                  base64Icon={base64Icon}
                  iconMode={iconMode}
                  iconText={iconText}
                  iconBgColor={iconBgColor}
                  iconEmoji={iconEmoji}
                  className="h-11 w-11 border border-dashed border-slate-300/80 bg-white/55 p-1 dark:border-white/15 dark:bg-white/[0.07]"
                  imageClassName="h-full w-full rounded-lg object-contain"
                  letterClassName="text-xl font-bold shadow-sm"
                  showEmptyPlaceholder={true}
                />
              </div>
            </div>

            <div className="space-y-2.5">
              <div
                role="tablist"
                aria-label="图标样式"
                className="grid grid-cols-4 gap-1 rounded-xl bg-black/[0.05] p-1 dark:bg-white/[0.07]"
              >
                {ICON_EDITOR_TABS.map((tab) => {
                  const selected = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      onMouseDown={() => {
                        skipNextUrlBlurFetchRef.current = true;
                      }}
                      onClick={() => handleSelectIconTab(tab.id)}
                      className={clsx(
                        'rounded-lg px-2 py-1.5 text-xs font-medium transition-all',
                        selected
                          ? 'bg-white/90 text-[var(--accent)] shadow-sm dark:bg-zinc-800'
                          : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200',
                      )}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              {activeTab === 'auto' && (
                <div className="flex items-center justify-between rounded-xl border border-white/60 bg-white/45 px-3 py-2 dark:border-white/10 dark:bg-white/[0.05]">
                  <span className="text-xs text-zinc-500 dark:text-zinc-400">
                    自动获取网站图标，失败时回退首字母
                  </span>
                  <button
                    type="button"
                    onMouseDown={() => {
                      skipNextUrlBlurFetchRef.current = true;
                    }}
                    onClick={handleRefetchIcon}
                    disabled={!urlInput.trim() || isFetching}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-slate-200/75 bg-white/65 px-3 py-1 text-xs font-medium text-zinc-700 transition-colors hover:border-[var(--accent)] hover:bg-white/90 hover:text-[var(--accent)] disabled:cursor-not-allowed disabled:opacity-50 dark:border-white/15 dark:bg-white/10 dark:text-zinc-200 dark:hover:bg-white/15"
                  >
                    <RefreshCw size={12} />
                    重新抓取图标
                  </button>
                </div>
              )}

              {activeTab === 'text' && (
                <div className="space-y-2.5 rounded-xl border border-white/60 bg-white/45 p-3 dark:border-white/10 dark:bg-white/[0.05]">
                  <div className="flex items-center gap-2">
                    <label
                      htmlFor="shortcut-badge-text"
                      className="shrink-0 text-xs font-medium text-zinc-500 dark:text-zinc-400"
                    >
                      徽标文字
                    </label>
                    <input
                      id="shortcut-badge-text"
                      type="text"
                      maxLength={4}
                      placeholder="1-4 字，如 CI"
                      value={iconText}
                      onChange={(event) => {
                        setIconMode('text');
                        setIconText(clampBadgeText(event.target.value, 4));
                      }}
                      className="w-full rounded-lg border border-white/70 bg-white/75 px-2.5 py-1.5 text-xs text-zinc-800 outline-none transition-all focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent-soft)] dark:border-white/10 dark:bg-zinc-900/70 dark:text-zinc-100"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <span className="block text-xs font-medium text-zinc-500 dark:text-zinc-400">
                      背景色
                    </span>
                    <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="背景色">
                      {BADGE_COLOR_PRESETS.map((preset) => {
                        const isSelected = iconBgColor === preset.id;
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            role="radio"
                            aria-checked={isSelected}
                            aria-label={preset.label}
                            title={preset.label}
                            onClick={() => {
                              setIconMode('text');
                              setIconBgColor(preset.id);
                            }}
                            style={{ background: preset.swatchStyle }}
                            className={clsx(
                              'h-6 w-6 rounded-full transition-transform hover:scale-110',
                              isSelected
                                ? 'ring-2 ring-[var(--accent)] ring-offset-2 dark:ring-offset-zinc-900'
                                : 'ring-1 ring-black/10 dark:ring-white/15',
                            )}
                          />
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {activeTab === 'emoji' && (
                <div className="space-y-2.5 rounded-xl border border-white/60 bg-white/45 p-3 dark:border-white/10 dark:bg-white/[0.05]">
                  <div className="flex items-center gap-2">
                    <label
                      htmlFor="shortcut-emoji-input"
                      className="shrink-0 text-xs font-medium text-zinc-500 dark:text-zinc-400"
                    >
                      自定义
                    </label>
                    <input
                      id="shortcut-emoji-input"
                      type="text"
                      placeholder="输入或粘贴 Emoji"
                      value={iconEmoji}
                      onChange={(event) => {
                        setIconMode('emoji');
                        setIconEmoji(clampShortcutEmoji(event.target.value));
                      }}
                      className="w-full rounded-lg border border-white/70 bg-white/75 px-2.5 py-1.5 text-xs text-zinc-800 outline-none transition-all focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent-soft)] dark:border-white/10 dark:bg-zinc-900/70 dark:text-zinc-100"
                    />
                  </div>
                  <div className="grid grid-cols-8 gap-1">
                    {SHORTCUT_EMOJI_PRESETS.map((emoji) => {
                      const isSelected = iconEmoji === emoji;
                      return (
                        <button
                          key={emoji}
                          type="button"
                          aria-label={`选择 Emoji ${emoji}`}
                          onClick={() => {
                            setIconMode('emoji');
                            setIconEmoji(emoji);
                          }}
                          className={clsx(
                            'flex h-7 items-center justify-center rounded-lg text-base transition-all hover:bg-white/80 dark:hover:bg-zinc-700',
                            isSelected
                              ? 'bg-white/90 ring-2 ring-[var(--accent)] dark:bg-zinc-700'
                              : 'bg-transparent',
                          )}
                        >
                          {emoji}
                        </button>
                      );
                    })}
                  </div>
                  <div className="space-y-1.5">
                    <span className="block text-xs font-medium text-zinc-500 dark:text-zinc-400">
                      背景色
                    </span>
                    <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="背景色">
                      <button
                        type="button"
                        role="radio"
                        aria-checked={!iconBgColor || iconBgColor === EMOJI_GLASS_BG_ID}
                        aria-label="毛玻璃"
                        title="毛玻璃"
                        onClick={() => {
                          setIconMode('emoji');
                          setIconBgColor(EMOJI_GLASS_BG_ID);
                        }}
                        className={clsx(
                          'flex h-6 w-6 items-center justify-center rounded-full border border-zinc-300 bg-white/80 text-[10px] text-zinc-500 transition-transform hover:scale-110 dark:border-zinc-600 dark:bg-zinc-700/80 dark:text-zinc-300',
                          !iconBgColor || iconBgColor === EMOJI_GLASS_BG_ID
                            ? 'ring-2 ring-[var(--accent)] ring-offset-2 dark:ring-offset-zinc-900'
                            : '',
                        )}
                      >
                        透
                      </button>
                      {BADGE_COLOR_PRESETS.map((preset) => {
                        const isSelected = iconBgColor === preset.id;
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            role="radio"
                            aria-checked={isSelected}
                            aria-label={preset.label}
                            title={preset.label}
                            onClick={() => {
                              setIconMode('emoji');
                              setIconBgColor(preset.id);
                            }}
                            style={{ background: preset.swatchStyle }}
                            className={clsx(
                              'h-6 w-6 rounded-full transition-transform hover:scale-110',
                              isSelected
                                ? 'ring-2 ring-[var(--accent)] ring-offset-2 dark:ring-offset-zinc-900'
                                : 'ring-1 ring-black/10 dark:ring-white/15',
                            )}
                          />
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {activeTab === 'manual' && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between rounded-xl border border-white/60 bg-white/45 px-3 py-2.5 dark:border-white/10 dark:bg-white/[0.05]">
                    <span className="text-xs text-zinc-500 dark:text-zinc-400">
                      {base64Icon ? '已选择自定义图片' : '支持 PNG / JPG / WebP / GIF / ICO（≤ 512 KB）'}
                    </span>
                    <button
                      type="button"
                      onMouseDown={() => {
                        skipNextUrlBlurFetchRef.current = true;
                      }}
                      onClick={() => fileInputRef.current?.click()}
                      disabled={isFetching}
                      className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-slate-200/75 bg-white/65 px-3 py-1 text-xs font-medium text-zinc-700 transition-colors hover:border-[var(--accent)] hover:bg-white/90 hover:text-[var(--accent)] disabled:cursor-not-allowed disabled:opacity-50 dark:border-white/15 dark:bg-white/10 dark:text-zinc-200 dark:hover:bg-white/15"
                    >
                      <Upload size={12} />
                      上传自定义图标
                    </button>
                  </div>
                  {iconError && (
                    <p role="alert" className="text-xs text-red-500 dark:text-red-400">
                      {iconError}
                    </p>
                  )}
                </div>
              )}

              <input
                ref={fileInputRef}
                type="file"
                accept={SAFE_RASTER_ICON_ACCEPT}
                className="hidden"
                onChange={handleCustomIconUpload}
              />
            </div>
          </div>

          <GlassModalFooter>
            <button
              type="button"
              onClick={handleClose}
              className="rounded-xl border border-slate-200/65 bg-white/60 px-4 py-2 text-[13px] font-medium text-zinc-600 transition-colors hover:bg-white/85 dark:border-white/10 dark:bg-white/10 dark:text-zinc-200 dark:hover:bg-white/15"
            >
              取消
            </button>
            <button
              type="submit"
              disabled={!urlInput.trim()}
              className="rounded-xl bg-[var(--accent)] px-5 py-2 text-[13px] font-medium text-white shadow-sm shadow-[var(--accent-soft)] transition-all hover:brightness-110 disabled:cursor-not-allowed disabled:bg-zinc-200/80 disabled:text-zinc-400 disabled:shadow-none dark:disabled:bg-zinc-800"
            >
              {isEditing ? '保存修改' : '确认添加'}
            </button>
          </GlassModalFooter>
        </form>
      )}
    </GlassModal>
  );
}
