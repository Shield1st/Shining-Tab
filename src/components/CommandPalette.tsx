import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Database,
  Edit2,
  FolderOpen,
  Globe,
  Image,
  LayoutGrid,
  Palette,
  Plus,
  Search,
  X,
} from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import clsx from 'clsx';
import { useLayoutStore } from '../store/layoutStore';
import { useWallpaperRuntime } from '../wallpaper/runtime';
import { openSettingsTab } from './settings/navigation';
import { ShortcutIcon } from './ShortcutIcon';
import {
  buildSearchUrl,
  getSearchEngineLabel,
  isLikelyUrl,
  normalizeUrl,
} from '../utils/searchEngine';
import {
  searchLocalItems,
  type CommandSearchItem,
  type FolderSearchItem,
  type ShortcutSearchItem,
  type WorkspaceCommandId,
} from '../utils/localSearch';

interface WebFallbackItem {
  kind: 'web-fallback';
  id: 'web-fallback';
  mode: 'url' | 'search';
  title: string;
  subtitle: string;
  url: string;
}

type PaletteEntry = ShortcutSearchItem | FolderSearchItem | CommandSearchItem | WebFallbackItem;

interface PaletteGroup {
  key: string;
  label: string;
  items: PaletteEntry[];
}

function CommandGlyph({ commandId }: { commandId: WorkspaceCommandId }) {
  switch (commandId) {
    case 'toggle-edit-mode':
      return <Edit2 size={16} />;
    case 'add-shortcut':
      return <Plus size={16} />;
    case 'open-settings-wallpaper':
      return <Image size={16} />;
    case 'open-settings-appearance':
      return <Palette size={16} />;
    case 'open-settings-widgets':
      return <LayoutGrid size={16} />;
    case 'open-settings-search':
      return <Search size={16} />;
    case 'open-settings-data':
      return <Database size={16} />;
    case 'wallpaper-next':
      return <ChevronRight size={16} />;
    case 'wallpaper-previous':
      return <ChevronLeft size={16} />;
  }
}

export function CommandPalette() {
  const {
    pages,
    isEditMode,
    wallpaperSource,
    general,
    setCommandPaletteOpen,
    setCurrentPage,
    setOpenFolderId,
    toggleEditMode,
    toggleAddShortcut,
    setEditingWidgetId,
    setEditingFolderShortcut,
    setPendingAddPosition,
    setPendingShortcutData,
  } = useLayoutStore(
    useShallow((state) => ({
      pages: state.pages,
      isEditMode: state.isEditMode,
      wallpaperSource: state.wallpaper.source,
      general: state.general,
      setCommandPaletteOpen: state.setCommandPaletteOpen,
      setCurrentPage: state.setCurrentPage,
      setOpenFolderId: state.setOpenFolderId,
      toggleEditMode: state.toggleEditMode,
      toggleAddShortcut: state.toggleAddShortcut,
      setEditingWidgetId: state.setEditingWidgetId,
      setEditingFolderShortcut: state.setEditingFolderShortcut,
      setPendingAddPosition: state.setPendingAddPosition,
      setPendingShortcutData: state.setPendingShortcutData,
    })),
  );

  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);

  const inputRef = useRef<HTMLInputElement>(null);
  const listboxRef = useRef<HTMLDivElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const composingRef = useRef(false);

  const idPrefix = useId();
  const listboxId = `${idPrefix}-listbox`;
  const optionId = (index: number) => `${idPrefix}-option-${index}`;

  const dismissPalette = useCallback(() => {
    setCommandPaletteOpen(false);
    const previous = previousFocusRef.current;
    if (previous?.isConnected) {
      previous.focus();
    }
  }, [setCommandPaletteOpen]);

  useEffect(() => {
    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    inputRef.current?.focus();
  }, []);

  useEffect(() => {
    const onCaptureKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.isComposing || event.keyCode === 229 || composingRef.current) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        dismissPalette();
      }
    };
    window.addEventListener('keydown', onCaptureKeyDown, true);
    return () => window.removeEventListener('keydown', onCaptureKeyDown, true);
  }, [dismissPalette]);

  const trimmedQuery = query.trim();

  const localResults = useMemo(
    () => searchLocalItems(query, { pages, isEditMode, wallpaperSource }),
    [query, pages, isEditMode, wallpaperSource],
  );

  const webFallback = useMemo<WebFallbackItem | null>(() => {
    if (!trimmedQuery) return null;

    if (isLikelyUrl(trimmedQuery)) {
      const targetUrl = normalizeUrl(trimmedQuery);
      return {
        kind: 'web-fallback',
        id: 'web-fallback',
        mode: 'url',
        title: `打开网址「${trimmedQuery}」`,
        subtitle: targetUrl,
        url: targetUrl,
      };
    }

    const searchUrl = buildSearchUrl(general, trimmedQuery);
    if (!searchUrl) return null;

    const engineLabel = getSearchEngineLabel(general.searchEngine);
    return {
      kind: 'web-fallback',
      id: 'web-fallback',
      mode: 'search',
      title: `使用 ${engineLabel} 搜索「${trimmedQuery}」`,
      subtitle: '网页搜索',
      url: searchUrl,
    };
  }, [trimmedQuery, general]);

  const groups = useMemo<PaletteGroup[]>(() => {
    const result: PaletteGroup[] = [];
    if (localResults.shortcuts.length > 0) {
      result.push({ key: 'shortcuts', label: '快捷方式', items: localResults.shortcuts });
    }
    if (localResults.folders.length > 0) {
      result.push({ key: 'folders', label: '文件夹', items: localResults.folders });
    }
    if (localResults.commands.length > 0) {
      result.push({ key: 'commands', label: '命令', items: localResults.commands });
    }
    if (webFallback) {
      result.push({
        key: 'web-fallback',
        label: webFallback.mode === 'url' ? '直接访问' : '网页搜索',
        items: [webFallback],
      });
    }
    return result;
  }, [localResults, webFallback]);

  const flatItems = useMemo<PaletteEntry[]>(
    () => groups.flatMap((group) => group.items),
    [groups],
  );

  const activeIndex =
    flatItems.length === 0 ? -1 : Math.min(Math.max(selectedIndex, 0), flatItems.length - 1);
  const activeItem = activeIndex >= 0 ? flatItems[activeIndex] : undefined;

  useEffect(() => {
    if (activeIndex < 0) return;
    const node = listboxRef.current?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (node && typeof node.scrollIntoView === 'function') {
      node.scrollIntoView({ block: 'nearest' });
    }
  }, [activeIndex, flatItems]);

  const openUrl = useCallback(
    (url: string, forceNewTab: boolean) => {
      const normalized = normalizeUrl(url);
      if (!normalized) return;
      const target = forceNewTab || general.openInNewTab ? '_blank' : '_self';
      window.open(normalized, target);
    },
    [general.openInNewTab],
  );

  const executeEntry = useCallback(
    (entry: PaletteEntry, forceNewTab = false) => {
      switch (entry.kind) {
        case 'shortcut': {
          setCommandPaletteOpen(false);
          if (entry.url) {
            openUrl(entry.url, forceNewTab);
          }
          return;
        }
        case 'folder': {
          setCommandPaletteOpen(false);
          setCurrentPage(entry.pageIndex);
          setOpenFolderId(entry.folderId);
          return;
        }
        case 'web-fallback': {
          setCommandPaletteOpen(false);
          openUrl(entry.url, forceNewTab);
          return;
        }
        case 'command': {
          setCommandPaletteOpen(false);
          if (entry.settingsTab) {
            openSettingsTab(entry.settingsTab);
            return;
          }
          switch (entry.commandId) {
            case 'toggle-edit-mode':
              toggleEditMode();
              return;
            case 'add-shortcut':
              setEditingWidgetId(null);
              setEditingFolderShortcut(null);
              setPendingAddPosition(null);
              setPendingShortcutData(null);
              if (!useLayoutStore.getState().isAddShortcutOpen) {
                toggleAddShortcut();
              }
              return;
            case 'wallpaper-next':
              void useWallpaperRuntime.getState().next();
              return;
            case 'wallpaper-previous':
              void useWallpaperRuntime.getState().previous();
              return;
          }
        }
      }
    },
    [
      setCommandPaletteOpen,
      openUrl,
      setCurrentPage,
      setOpenFolderId,
      toggleEditMode,
      toggleAddShortcut,
      setEditingWidgetId,
      setEditingFolderShortcut,
      setPendingAddPosition,
      setPendingShortcutData,
    ],
  );

  const handleInputKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (
      composingRef.current ||
      event.nativeEvent.isComposing ||
      event.keyCode === 229 ||
      event.nativeEvent.keyCode === 229
    ) {
      return;
    }

    if (event.key === 'ArrowDown') {
      if (flatItems.length === 0) return;
      event.preventDefault();
      setSelectedIndex((current) => (current + 1) % flatItems.length);
      return;
    }

    if (event.key === 'ArrowUp') {
      if (flatItems.length === 0) return;
      event.preventDefault();
      setSelectedIndex((current) => (current - 1 + flatItems.length) % flatItems.length);
      return;
    }

    if (event.key === 'Enter') {
      if (!activeItem) return;
      event.preventDefault();
      executeEntry(activeItem, event.metaKey || event.ctrlKey);
      return;
    }

    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      dismissPalette();
    }
  };

  let runningIndex = 0;

  return (
    <div
      data-testid="command-palette-backdrop"
      className="fixed inset-0 z-[1000] flex items-start justify-center bg-black/25 px-4 pt-[12vh] backdrop-blur-sm dark:bg-black/45"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          dismissPalette();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="命令面板"
        data-testid="command-palette"
        className="w-full max-w-[580px] overflow-hidden rounded-2xl border border-white/60 bg-white/85 shadow-[0_24px_64px_-16px_rgba(0,0,0,.28)] backdrop-blur-2xl dark:border-white/15 dark:bg-zinc-900/85"
      >
        <div className="flex items-center gap-3 border-b border-black/[0.06] px-4 py-3.5 dark:border-white/10">
          <Search
            size={18}
            className="shrink-0 text-zinc-500 dark:text-zinc-400"
            aria-hidden="true"
          />
          <input
            ref={inputRef}
            data-testid="command-palette-input"
            type="text"
            role="combobox"
            aria-label="搜索快捷方式、文件夹或命令"
            aria-autocomplete="list"
            aria-expanded={flatItems.length > 0}
            aria-controls={listboxId}
            aria-activedescendant={activeIndex >= 0 ? optionId(activeIndex) : undefined}
            value={query}
            placeholder="搜索快捷方式、文件夹或命令…"
            autoComplete="off"
            spellCheck={false}
            onCompositionStart={() => {
              composingRef.current = true;
            }}
            onCompositionEnd={() => {
              composingRef.current = false;
            }}
            onChange={(event) => {
              setQuery(event.target.value);
              setSelectedIndex(0);
            }}
            onKeyDown={handleInputKeyDown}
            className="min-w-0 flex-1 bg-transparent text-[15px] text-zinc-900 outline-none placeholder:text-zinc-400 dark:text-white dark:placeholder:text-zinc-500"
          />
          {query && (
            <button
              type="button"
              aria-label="清空输入"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => {
                setQuery('');
                setSelectedIndex(0);
                inputRef.current?.focus();
              }}
              className="rounded-full p-1 text-zinc-400 transition-colors hover:bg-black/5 hover:text-zinc-600 dark:hover:bg-white/10 dark:hover:text-zinc-200"
            >
              <X size={15} />
            </button>
          )}
          <kbd className="hidden rounded-md border border-black/10 bg-black/[0.04] px-1.5 py-0.5 text-[11px] font-medium text-zinc-500 sm:inline-block dark:border-white/15 dark:bg-white/10 dark:text-zinc-400">
            Esc
          </kbd>
        </div>

        <div
          ref={listboxRef}
          id={listboxId}
          role="listbox"
          aria-label="搜索结果"
          data-testid="command-palette-list"
          className="max-h-[min(60vh,440px)] overflow-y-auto px-2 py-2"
        >
          {flatItems.length === 0 ? (
            <div className="px-4 py-8 text-center text-sm text-zinc-500 dark:text-zinc-400">
              没有匹配的结果
            </div>
          ) : (
            groups.map((group) => (
              <div key={group.key} className="mb-2 last:mb-0">
                <div className="px-3 pb-1 pt-1.5 text-[11px] font-semibold tracking-wide text-zinc-500 dark:text-zinc-400">
                  {group.label}
                </div>
                <div className="flex flex-col gap-0.5">
                  {group.items.map((item) => {
                    const itemIndex = runningIndex;
                    runningIndex += 1;
                    const isActive = itemIndex === activeIndex;

                    return (
                      <button
                        key={item.id}
                        id={optionId(itemIndex)}
                        type="button"
                        role="option"
                        aria-selected={isActive}
                        tabIndex={-1}
                        data-testid={`palette-item-${item.id}`}
                        onMouseDown={(event) => event.preventDefault()}
                        onMouseEnter={() => setSelectedIndex(itemIndex)}
                        onClick={(event) => executeEntry(item, event.metaKey || event.ctrlKey)}
                        className={clsx(
                          'flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left transition-colors',
                          isActive
                            ? 'bg-indigo-500/12 text-zinc-950 dark:bg-white/15 dark:text-white'
                            : 'text-zinc-800 hover:bg-black/[0.04] dark:text-zinc-100 dark:hover:bg-white/[0.08]',
                        )}
                      >
                        {item.kind === 'shortcut' && (
                          <>
                            <ShortcutIcon
                              title={item.title}
                              url={item.url}
                              iconUrl={item.iconUrl}
                              base64Icon={item.base64Icon}
                              iconMode={item.iconMode}
                              className="h-8 w-8 rounded-lg"
                              imageClassName="rounded-lg"
                              letterClassName="rounded-lg text-sm font-semibold"
                            />
                            <div className="min-w-0 flex-1">
                              <div className="truncate text-sm font-medium">{item.title}</div>
                              <div className="truncate text-xs text-zinc-500 dark:text-zinc-400">
                                {item.hostname || item.url}
                              </div>
                            </div>
                            <span className="shrink-0 rounded-md bg-black/[0.05] px-2 py-0.5 text-[11px] text-zinc-500 dark:bg-white/10 dark:text-zinc-400">
                              {item.folderTitle
                                ? `第 ${item.pageNumber} 页 · ${item.folderTitle}`
                                : `第 ${item.pageNumber} 页`}
                            </span>
                          </>
                        )}

                        {item.kind === 'folder' && (
                          <>
                            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-500/12 text-indigo-600 dark:bg-indigo-400/15 dark:text-indigo-300">
                              <FolderOpen size={16} />
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="truncate text-sm font-medium">{item.title}</div>
                              <div className="truncate text-xs text-zinc-500 dark:text-zinc-400">
                                {item.itemCount} 个快捷方式
                              </div>
                            </div>
                            <span className="shrink-0 rounded-md bg-black/[0.05] px-2 py-0.5 text-[11px] text-zinc-500 dark:bg-white/10 dark:text-zinc-400">
                              第 {item.pageNumber} 页
                            </span>
                          </>
                        )}

                        {item.kind === 'command' && (
                          <>
                            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-black/[0.05] text-zinc-700 dark:bg-white/10 dark:text-zinc-200">
                              <CommandGlyph commandId={item.commandId} />
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="truncate text-sm font-medium">{item.title}</div>
                              <div className="truncate text-xs text-zinc-500 dark:text-zinc-400">
                                {item.subtitle}
                              </div>
                            </div>
                            <span className="shrink-0 rounded-md bg-black/[0.05] px-2 py-0.5 text-[11px] text-zinc-500 dark:bg-white/10 dark:text-zinc-400">
                              命令
                            </span>
                          </>
                        )}

                        {item.kind === 'web-fallback' && (
                          <>
                            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-500/12 text-indigo-600 dark:bg-indigo-400/15 dark:text-indigo-300">
                              {item.mode === 'url' ? <Globe size={16} /> : <Search size={16} />}
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="truncate text-sm font-medium">{item.title}</div>
                              <div className="truncate text-xs text-zinc-500 dark:text-zinc-400">
                                {item.subtitle}
                              </div>
                            </div>
                            <span className="shrink-0 rounded-md bg-black/[0.05] px-2 py-0.5 text-[11px] text-zinc-500 dark:bg-white/10 dark:text-zinc-400">
                              Enter
                            </span>
                          </>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-black/[0.06] px-4 py-2 text-[11px] text-zinc-500 dark:border-white/10 dark:text-zinc-400">
          <div className="flex items-center gap-3">
            <span>↑↓ 选择</span>
            <span>Enter 打开</span>
            <span>⌘/Ctrl+Enter 新标签页</span>
          </div>
          <span>Esc 关闭</span>
        </div>
      </div>
    </div>
  );
}
