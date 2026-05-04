import { useState, useEffect } from 'react';
import { X } from 'lucide-react';
import {
  useLayoutStore,
  findNextPositionAfterLast,
  findFirstAvailablePosition,
} from '../store/layoutStore';
import { fetchBestShortcutIcon, getGradientFromTitle } from '../utils/shortcutHelpers';

export function AddShortcutModal() {
  const {
    isAddShortcutOpen,
    toggleAddShortcut,
    addItem,
    editItem,
    editingWidgetId,
    setEditingWidgetId,
    getVisibleLayout,
    pendingAddPosition,
    setPendingAddPosition,
    pendingShortcutData,
    setPendingShortcutData,
  } = useLayoutStore();
  const [urlInput, setUrlInput] = useState('');
  const [titleInput, setTitleInput] = useState('');
  const [base64Icon, setBase64Icon] = useState('');
  const [isFetching, setIsFetching] = useState(false);
  const [pendingFetchUrl, setPendingFetchUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!isAddShortcutOpen) return;

    if (editingWidgetId) {
      const item = getVisibleLayout().find((layoutItem) => layoutItem.i === editingWidgetId);
      if (item?.data) {
        setUrlInput(item.data.url || '');
        setTitleInput(item.data.title || '');
        setBase64Icon(item.data.base64Icon || '');
      }
      setPendingFetchUrl(null);
      return;
    }

    if (pendingShortcutData) {
      setUrlInput(pendingShortcutData.url || '');
      setTitleInput(pendingShortcutData.title || '');
      setBase64Icon('');
      setPendingFetchUrl(pendingShortcutData.url || null);
      return;
    }

    setUrlInput('');
    setTitleInput('');
    setBase64Icon('');
    setPendingFetchUrl(null);
  }, [editingWidgetId, getVisibleLayout, isAddShortcutOpen, pendingShortcutData]);

  const handleClose = () => {
    toggleAddShortcut();
    setEditingWidgetId(null);
    setPendingAddPosition(null);
    setPendingShortcutData(null);
    setIsFetching(false);
  };

  const handleAddShortcut = (event: React.FormEvent) => {
    event.preventDefault();
    if (!urlInput) return;

    let finalUrl = urlInput;
    if (!/^https?:\/\//i.test(finalUrl)) {
      finalUrl = `https://${finalUrl}`;
    }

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
      base64Icon: base64Icon || undefined,
    };

    if (editingWidgetId) {
      editItem(editingWidgetId, widgetData);
    } else {
      const id = `shortcut-${Date.now()}`;
      const visibleLayout = getVisibleLayout();

      let position: { x: number; y: number };
      if (pendingAddPosition) {
        position = pendingAddPosition;
      } else if (pendingShortcutData) {
        const afterLast = findNextPositionAfterLast(visibleLayout, 1, 1);
        position = afterLast || findFirstAvailablePosition(visibleLayout, 1, 1);
      } else {
        position = findFirstAvailablePosition(visibleLayout, 1, 1);
      }

      addItem({
        i: id,
        x: position.x,
        y: position.y,
        w: 1,
        h: 1,
        minW: 1,
        minH: 1,
        type: 'shortcut',
        data: widgetData,
      });
    }

    handleClose();
  };

  const fetchMetadata = async (url: string) => {
    if (!url) return;

    let targetUrl = url;
    if (!/^https?:\/\//i.test(targetUrl)) {
      targetUrl = `https://${targetUrl}`;
    }

    setIsFetching(true);

    try {
      const icon = await fetchBestShortcutIcon(targetUrl);
      if (icon) {
        setBase64Icon(icon);
      }

      if (!titleInput) {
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

  useEffect(() => {
    if (pendingFetchUrl) {
      fetchMetadata(pendingFetchUrl);
      setPendingFetchUrl(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingFetchUrl]);

  const handleUrlBlur = () => {
    if (!urlInput) return;
    fetchMetadata(urlInput);
  };

  if (!isAddShortcutOpen) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={handleClose} />

      <div className="relative z-10 w-full max-w-md rounded-2xl border border-white/20 bg-white p-6 shadow-2xl animate-in zoom-in-95 duration-200 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="mb-6 flex items-center justify-between">
          <h3 className="text-lg font-semibold text-zinc-800 dark:text-zinc-100">
            {editingWidgetId ? '编辑快捷方式' : '添加网页快捷方式'}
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
              {base64Icon ? (
                <div className="flex h-11 w-11 items-center justify-center overflow-hidden rounded-xl border border-zinc-200 bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800">
                  <img src={base64Icon} alt="Icon" className="h-8 w-8 object-contain" />
                </div>
              ) : titleInput ? (
                <div
                  className={`flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br ${getGradientFromTitle(titleInput)} text-xl font-bold text-white shadow-sm select-none`}
                >
                  {titleInput.charAt(0).toUpperCase()}
                </div>
              ) : (
                <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-dashed border-zinc-200 bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800">
                  <div className="h-4 w-4 rounded-full bg-zinc-300 opacity-50 dark:bg-zinc-600" />
                </div>
              )}
            </div>
          </div>

          <button
            type="submit"
            disabled={!urlInput}
            className="mt-2 w-full rounded-xl bg-indigo-600 py-2.5 font-medium text-white shadow-lg shadow-indigo-500/20 transition-all hover:bg-indigo-500 disabled:bg-zinc-200 disabled:text-zinc-400 dark:disabled:bg-zinc-800"
          >
            {editingWidgetId ? '保存修改' : '确认添加'}
          </button>
        </form>
      </div>
    </div>
  );
}
