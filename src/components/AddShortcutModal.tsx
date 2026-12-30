import { useState, useEffect, useRef, useCallback } from 'react';
import { X } from 'lucide-react';
import { useLayoutStore, type ShortcutIconMode } from '../store/layoutStore';
import { DEFAULT_ITEM_SIZES } from '../store/migrations';
import { fetchBestShortcutIcon } from '../utils/shortcutHelpers';
import { useOverlayEscape } from '../utils/overlayGuard';
import { ShortcutIcon } from './ShortcutIcon';

export function AddShortcutModal() {
  const {
    isAddShortcutOpen,
    toggleAddShortcut,
    addItem,
    editItem,
    updateFolderShortcut,
    editingWidgetId,
    setEditingWidgetId,
    editingFolderShortcut,
    setEditingFolderShortcut,
    getVisibleLayout,
    pendingAddPosition,
    setPendingAddPosition,
    pendingShortcutData,
    setPendingShortcutData,
  } = useLayoutStore();
  const [urlInput, setUrlInput] = useState('');
  const [titleInput, setTitleInput] = useState('');
  const [base64Icon, setBase64Icon] = useState('');
  const [iconMode, setIconMode] = useState<ShortcutIconMode>('auto');
  const [isFetching, setIsFetching] = useState(false);
  const [pendingFetchUrl, setPendingFetchUrl] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const skipNextUrlBlurFetchRef = useRef(false);

  useEffect(() => {
    if (!isAddShortcutOpen) return;

    const timerId = window.setTimeout(() => {
      if (editingFolderShortcut) {
        const folderItem = getVisibleLayout().find(
          (layoutItem) =>
            layoutItem.i === editingFolderShortcut.folderId && layoutItem.type === 'folder',
        );
        const folderShortcut = folderItem?.data?.items?.find(
          (item) => item.id === editingFolderShortcut.shortcutId,
        );

        if (folderShortcut) {
          setUrlInput(folderShortcut.url || '');
          setTitleInput(folderShortcut.title || '');
          setBase64Icon(folderShortcut.base64Icon || '');
          setIconMode(folderShortcut.iconMode ?? 'auto');
        }
        setPendingFetchUrl(null);
        return;
      }

      if (editingWidgetId) {
        const item = getVisibleLayout().find((layoutItem) => layoutItem.i === editingWidgetId);
        if (item?.data) {
          setUrlInput(item.data.url || '');
          setTitleInput(item.data.title || '');
          setBase64Icon(item.data.base64Icon || '');
          setIconMode(item.data.iconMode ?? 'auto');
        }
        setPendingFetchUrl(null);
        return;
      }

      if (pendingShortcutData) {
        setUrlInput(pendingShortcutData.url || '');
        setTitleInput(pendingShortcutData.title || '');
        setBase64Icon('');
        setIconMode('auto');
        setPendingFetchUrl(pendingShortcutData.url || null);
        return;
      }

      setUrlInput('');
      setTitleInput('');
      setBase64Icon('');
      setIconMode('auto');
      setPendingFetchUrl(null);
    }, 0);

    return () => {
      window.clearTimeout(timerId);
    };
  }, [editingFolderShortcut, editingWidgetId, getVisibleLayout, isAddShortcutOpen, pendingShortcutData]);

  const handleClose = useCallback(() => {
    if (useLayoutStore.getState().isAddShortcutOpen) {
      toggleAddShortcut();
    }
    setEditingWidgetId(null);
    setEditingFolderShortcut(null);
    setPendingAddPosition(null);
    setPendingShortcutData(null);
    setIsFetching(false);
  }, [
    toggleAddShortcut,
    setEditingWidgetId,
    setEditingFolderShortcut,
    setPendingAddPosition,
    setPendingShortcutData,
  ]);

  useOverlayEscape('add-shortcut-modal', isAddShortcutOpen, handleClose);

  const normalizeUrl = (url: string) => {
    if (!url) return '';
    return /^https?:\/\//i.test(url) ? url : `https://${url}`;
  };

  const handleAddShortcut = (event: React.FormEvent) => {
    event.preventDefault();
    if (!urlInput) return;

    const finalUrl = normalizeUrl(urlInput);

    let fallbackTitle = titleInput;
    if (!fallbackTitle) {
      try {
        fallbackTitle = new URL(finalUrl).hostname.replace(/^www\./, '');
      } catch {
        fallbackTitle = 'New Site';
      }
    }

    const widgetData = {
      title: fallbackTitle,
      url: finalUrl,
      base64Icon: iconMode === 'letter' ? undefined : base64Icon || undefined,
      iconMode,
    };

    if (editingFolderShortcut) {
      updateFolderShortcut(
        editingFolderShortcut.folderId,
        editingFolderShortcut.shortcutId,
        widgetData,
      );
    } else if (editingWidgetId) {
      editItem(editingWidgetId, widgetData);
    } else {
      const id = `shortcut-${Date.now()}`;
      const size = DEFAULT_ITEM_SIZES.shortcut;
      const position = pendingAddPosition ?? { x: 0, y: Infinity };
      const added = addItem({
        i: id,
        x: position.x,
        y: position.y,
        w: size.w,
        h: size.h,
        type: 'shortcut',
        data: widgetData,
      });

      if (!added) return;
    }

    handleClose();
  };

  const fetchMetadata = async (url: string) => {
    if (!url) return;

    const targetUrl = normalizeUrl(url);

    setIsFetching(true);

    try {
      if (iconMode === 'auto') {
        const icon = await fetchBestShortcutIcon(targetUrl);
        setBase64Icon(icon || '');
      }

      if (!titleInput.trim()) {
        try {
          const response = await fetch(targetUrl);
          const text = await response.text();
          const doc = new DOMParser().parseFromString(text, 'text/html');
          if (doc.title) {
            setTitleInput(doc.title);
          } else {
            throw new Error('No title tag');
          }
        } catch {
          try {
            const hostname = new URL(targetUrl).hostname;
            const parts = hostname.split('.');
            let name = parts[0];
            if (name === 'www' && parts.length > 1) name = parts[1];
            name = name.charAt(0).toUpperCase() + name.slice(1);
            setTitleInput(name);
          } catch {
            // Ignore invalid fallback URL.
          }
        }
      }
    } finally {
      setIsFetching(false);
    }
  };

  const handleRefetchIcon = async () => {
    if (!urlInput) return;

    const targetUrl = normalizeUrl(urlInput);
    setIsFetching(true);

    try {
      const icon = await fetchBestShortcutIcon(targetUrl);
      setBase64Icon(icon || '');
      setIconMode('auto');
    } finally {
      setIsFetching(false);
    }
  };

  const handleUseLetterFallback = () => {
    setBase64Icon('');
    setIconMode('letter');
  };

  const handleCustomIconUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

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

      setBase64Icon(nextBase64Icon);
      setIconMode('manual');
    } catch (error) {
      console.error('Failed to read custom shortcut icon', error);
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

    if (!urlInput) return;
    fetchMetadata(urlInput);
  };

  if (!isAddShortcutOpen) return null;

  return (
    <div className="fixed inset-0 z-[220] flex items-center justify-center" role="dialog" aria-modal="true">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={handleClose} />

      <div className="relative z-10 w-full max-w-md rounded-2xl border border-white/20 bg-white p-6 shadow-2xl animate-in zoom-in-95 duration-200 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="mb-6 flex items-center justify-between">
          <h3 className="text-lg font-semibold text-zinc-800 dark:text-zinc-100">
            {editingWidgetId || editingFolderShortcut ? '编辑快捷方式' : '添加网页快捷方式'}
          </h3>
          <button
            onClick={handleClose}
            className="rounded-full p-1 text-zinc-500 transition-colors hover:bg-black/5 dark:text-zinc-400 dark:hover:bg-white/10"
          >
            <X size={20} />
          </button>
        </div>

        <form onSubmit={handleAddShortcut} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-500 dark:text-zinc-400">
              网址链接 (URL)
            </label>
            <div className="relative">
              <input
                autoFocus
                type="text"
                placeholder="例如: bilibili.com"
                className="w-full rounded-xl border border-transparent bg-zinc-100 px-4 py-2.5 text-zinc-800 outline-none transition-all focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-500/20 dark:bg-zinc-800 dark:text-zinc-100 dark:focus:bg-zinc-900"
                value={urlInput}
                onChange={(event) => setUrlInput(event.target.value)}
                onBlur={handleUrlBlur}
              />
              {isFetching && (
                <div className="absolute right-3 top-1/2 -translate-y-1/2">
                  <div className="h-4 w-4 animate-spin rounded-full border-2 border-indigo-500 border-t-transparent" />
                </div>
              )}
            </div>
          </div>

          <div className="flex items-end gap-4">
            <div className="flex-1">
              <label className="mb-1.5 block text-xs font-medium text-zinc-500 dark:text-zinc-400">
                标题 (可选)
              </label>
              <input
                type="text"
                placeholder="网站标题"
                className="w-full rounded-xl border border-transparent bg-zinc-100 px-4 py-2.5 text-zinc-800 outline-none transition-all focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-500/20 dark:bg-zinc-800 dark:text-zinc-100 dark:focus:bg-zinc-900"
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
                className="h-11 w-11 border border-zinc-200 bg-zinc-100 p-1 dark:border-zinc-700 dark:bg-zinc-800"
                imageClassName="h-full w-full rounded-lg object-contain"
                letterClassName="text-xl font-bold shadow-sm"
                showEmptyPlaceholder={true}
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onMouseDown={() => {
                skipNextUrlBlurFetchRef.current = true;
              }}
              onClick={handleRefetchIcon}
              disabled={!urlInput || isFetching}
              className="rounded-full border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 transition-colors hover:border-indigo-300 hover:text-indigo-600 disabled:cursor-not-allowed disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:border-indigo-400 dark:hover:text-indigo-300"
            >
              重新抓取图标
            </button>
            <button
              type="button"
              onMouseDown={() => {
                skipNextUrlBlurFetchRef.current = true;
              }}
              onClick={handleUseLetterFallback}
              className="rounded-full border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 transition-colors hover:border-indigo-300 hover:text-indigo-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:border-indigo-400 dark:hover:text-indigo-300"
            >
              使用首字母
            </button>
            <button
              type="button"
              onMouseDown={() => {
                skipNextUrlBlurFetchRef.current = true;
              }}
              onClick={() => fileInputRef.current?.click()}
              disabled={isFetching}
              className="rounded-full border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 transition-colors hover:border-indigo-300 hover:text-indigo-600 disabled:cursor-not-allowed disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:border-indigo-400 dark:hover:text-indigo-300"
            >
              上传自定义图标
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handleCustomIconUpload}
            />
          </div>

          <button
            type="submit"
            disabled={!urlInput}
            className="mt-2 w-full rounded-xl bg-indigo-600 py-2.5 font-medium text-white shadow-lg shadow-indigo-500/20 transition-all hover:bg-indigo-500 disabled:bg-zinc-200 disabled:text-zinc-400 dark:disabled:bg-zinc-800"
          >
            {editingWidgetId || editingFolderShortcut ? '保存修改' : '确认添加'}
          </button>
        </form>
      </div>
    </div>
  );
}
