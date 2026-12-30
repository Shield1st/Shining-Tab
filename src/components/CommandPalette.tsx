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
  Calculator,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Copy,
  Database,
  Edit2,
  FilePlus2,
  FolderOpen,
  Globe,
  Heart,
  Image,
  Keyboard,
  Layers,
  LayoutGrid,
  Lock,
  LockOpen,
  Maximize2,
  Minimize2,
  Palette,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Search,
  SkipForward,
  StickyNote,
  Target,
  Timer,
  X,
} from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import clsx from 'clsx';
import { useLayoutStore, type PageIcon } from '../store/layoutStore';
import type { PomodoroStatus } from '../store/migrations';
import { toast } from '../store/toastStore';
import { useWallpaperRuntime } from '../wallpaper/runtime';
import { openSettingsTab } from './settings/navigation';
import { openProductivityTab } from './productivityNavigation';
import { ShortcutIcon } from './ShortcutIcon';
import { WorkspaceIcon } from './WorkspaceIcon';
import {
  buildSearchUrl,
  getActiveSearchEngineLabel,
  isLikelyUrl,
  normalizeUrl,
  parseSearchPrefix,
  type SearchEngineId,
} from '../utils/searchEngine';
import { SearchEngineIcon } from '../widgets/search/engineIcons';
import {
  parseQuickCapture,
  searchLocalItems,
  type CommandSearchItem,
  type FolderSearchItem,
  type QuickCaptureItem,
  type ShortcutSearchItem,
  type WorkspaceCommandId,
} from '../utils/localSearch';
import { evaluateSafeMath } from '../utils/safeMath';
import { Z_INDEX, useOverlayEscape } from '../utils/overlayGuard';
import { normalizeShortcutUrl, openExternalUrl } from '../utils/safeUrl';
import { openFolderShortcuts } from '../utils/folderBatchOpen';

interface CalculatorItem {
  kind: 'calculator';
  id: 'calculator';
  expression: string;
  result: string;
  title: string;
  subtitle: string;
}

interface WebFallbackItem {
  kind: 'web-fallback';
  id: 'web-fallback';
  mode: 'url' | 'search';
  title: string;
  subtitle: string;
  url: string;
  engineLabel?: string;
  engineId?: SearchEngineId;
  prefixKeyword?: string;
}

type PaletteEntry =
  | QuickCaptureItem
  | CalculatorItem
  | ShortcutSearchItem
  | FolderSearchItem
  | CommandSearchItem
  | WebFallbackItem;

interface PaletteGroup {
  key: string;
  label: string;
  items: PaletteEntry[];
}

async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to legacy textarea copy.
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = typeof document.execCommand === 'function' && document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

function CommandGlyph({
  commandId,
  pageIcon,
  isZenMode,
  pomodoroStatus,
  wallpaperPaused,
  wallpaperFavorite,
}: {
  commandId: WorkspaceCommandId;
  pageIcon?: PageIcon;
  isZenMode: boolean;
  pomodoroStatus: PomodoroStatus;
  wallpaperPaused: boolean;
  wallpaperFavorite: boolean;
}) {
  if (commandId.startsWith('switch-page:')) {
    return pageIcon ? <WorkspaceIcon icon={pageIcon} size={16} /> : <Layers size={16} />;
  }

  switch (commandId) {
    case 'open-productivity-todo':
      return <CheckSquare size={16} />;
    case 'open-productivity-notes':
      return <StickyNote size={16} />;
    case 'open-productivity-pomodoro':
      return <Timer size={16} />;
    case 'pomodoro-toggle':
      return pomodoroStatus === 'running' ? <Pause size={16} /> : <Play size={16} />;
    case 'pomodoro-reset':
      return <RotateCcw size={16} />;
    case 'pomodoro-skip':
      return <SkipForward size={16} />;
    case 'add-page':
      return <FilePlus2 size={16} />;
    case 'toggle-zen-mode':
      return isZenMode ? <Minimize2 size={16} /> : <Maximize2 size={16} />;
    case 'toggle-edit-mode':
      return <Edit2 size={16} />;
    case 'add-shortcut':
      return <Plus size={16} />;
    case 'open-shortcut-help':
      return <Keyboard size={16} />;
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
    case 'wallpaper-toggle-pause':
      return wallpaperPaused ? <LockOpen size={16} /> : <Lock size={16} />;
    case 'wallpaper-toggle-favorite':
      return <Heart size={16} fill={wallpaperFavorite ? 'currentColor' : 'none'} />;
    default:
      return <Search size={16} />;
  }
}

export function CommandPalette() {
  const {
    pages,
    pageMeta,
    currentPage,
    isEditMode,
    isZenMode,
    wallpaperSource,
    wallpaperPaused,
    pomodoroStatus,
    pomodoroPhase,
    general,
    shortcutLaunchHistory,
    setCommandPaletteOpen,
    setShortcutHelpOpen,
    setCurrentPage,
    addPage,
    setOpenFolderId,
    toggleEditMode,
    toggleZenMode,
    toggleAddShortcut,
    setEditingWidgetId,
    setEditingFolderShortcut,
    setPendingAddPosition,
    setPendingShortcutData,
    addTodo,
    setDailyFocus,
    appendNote,
    recordShortcutLaunch,
    startPomodoroTimer,
    pausePomodoroTimer,
    resetPomodoroTimer,
    skipPomodoroPhase,
  } = useLayoutStore(
    useShallow((state) => ({
      pages: state.pages,
      pageMeta: state.pageMeta,
      currentPage: state.currentPage,
      isEditMode: state.isEditMode,
      isZenMode: state.isZenMode,
      wallpaperSource: state.wallpaper.source,
      wallpaperPaused: state.wallpaper.paused,
      pomodoroStatus: state.productivity.pomodoro.status,
      pomodoroPhase: state.productivity.pomodoro.phase,
      general: state.general,
      shortcutLaunchHistory: state.shortcutLaunchHistory,
      setCommandPaletteOpen: state.setCommandPaletteOpen,
      setShortcutHelpOpen: state.setShortcutHelpOpen,
      setCurrentPage: state.setCurrentPage,
      addPage: state.addPage,
      setOpenFolderId: state.setOpenFolderId,
      toggleEditMode: state.toggleEditMode,
      toggleZenMode: state.toggleZenMode,
      toggleAddShortcut: state.toggleAddShortcut,
      setEditingWidgetId: state.setEditingWidgetId,
      setEditingFolderShortcut: state.setEditingFolderShortcut,
      setPendingAddPosition: state.setPendingAddPosition,
      setPendingShortcutData: state.setPendingShortcutData,
      addTodo: state.addTodo,
      setDailyFocus: state.setDailyFocus,
      appendNote: state.appendNote,
      recordShortcutLaunch: state.recordShortcutLaunch,
      startPomodoroTimer: state.startPomodoroTimer,
      pausePomodoroTimer: state.pausePomodoroTimer,
      resetPomodoroTimer: state.resetPomodoroTimer,
      skipPomodoroPhase: state.skipPomodoroPhase,
    })),
  );

  const currentWallpaper = useWallpaperRuntime((state) => state.current);
  const hasCurrentWallpaper = Boolean(currentWallpaper);
  const wallpaperFavorite = Boolean(currentWallpaper?.favorite);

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

  useOverlayEscape('command-palette', true, () => {
    if (composingRef.current) return true;
    dismissPalette();
    return true;
  });

  const trimmedQuery = query.trim();

  const quickCapture = useMemo<QuickCaptureItem | null>(
    () => parseQuickCapture(query),
    [query],
  );

  const calculatorEntry = useMemo<CalculatorItem | null>(() => {
    if (quickCapture || !trimmedQuery || isLikelyUrl(trimmedQuery)) return null;
    const computed = evaluateSafeMath(trimmedQuery);
    if (!computed) return null;
    return {
      kind: 'calculator',
      id: 'calculator',
      expression: computed.expression,
      result: computed.formatted,
      title: computed.formatted,
      subtitle: `${computed.expression} = ${computed.formatted}`,
    };
  }, [quickCapture, trimmedQuery]);

  const localResults = useMemo(
    () =>
      searchLocalItems(query, {
        pages,
        pageMeta,
        currentPage,
        isEditMode,
        isZenMode,
        wallpaperSource,
        pomodoroStatus,
        pomodoroPhase,
        wallpaperPaused,
        wallpaperFavorite,
        hasCurrentWallpaper,
        launchHistory: shortcutLaunchHistory,
      }),
    [
      query,
      pages,
      pageMeta,
      currentPage,
      isEditMode,
      isZenMode,
      wallpaperSource,
      pomodoroStatus,
      pomodoroPhase,
      wallpaperPaused,
      wallpaperFavorite,
      hasCurrentWallpaper,
      shortcutLaunchHistory,
    ],
  );

  const webFallback = useMemo<WebFallbackItem | null>(() => {
    if (!trimmedQuery) return null;

    const prefixMatch = parseSearchPrefix(query, general.customSearchEngines);
    if (prefixMatch) {
      if (!prefixMatch.query) return null;
      const searchUrl = buildSearchUrl(general, query);
      if (!searchUrl) return null;

      return {
        kind: 'web-fallback',
        id: 'web-fallback',
        mode: 'search',
        title: `使用 ${prefixMatch.label} 搜索「${prefixMatch.query}」`,
        subtitle: `快捷前缀 !${prefixMatch.keyword} · 临时切换搜索引擎`,
        url: searchUrl,
        engineLabel: prefixMatch.label,
        engineId: prefixMatch.engine,
        prefixKeyword: prefixMatch.keyword,
      };
    }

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

    const engineLabel = getActiveSearchEngineLabel(general);
    return {
      kind: 'web-fallback',
      id: 'web-fallback',
      mode: 'search',
      title: `使用 ${engineLabel} 搜索「${trimmedQuery}」`,
      subtitle: '网页搜索',
      url: searchUrl,
      engineLabel,
      engineId: general.searchEngine,
    };
  }, [query, trimmedQuery, general]);

  const groups = useMemo<PaletteGroup[]>(() => {
    const result: PaletteGroup[] = [];
    const hasPrefixedSearch = Boolean(webFallback?.prefixKeyword);
    if (quickCapture) {
      result.push({ key: 'quick-capture', label: '快速记录', items: [quickCapture] });
    }
    if (hasPrefixedSearch && webFallback) {
      result.push({
        key: 'web-fallback',
        label: '快捷搜索',
        items: [webFallback],
      });
    }
    if (calculatorEntry) {
      result.push({ key: 'calculator', label: '计算结果', items: [calculatorEntry] });
    }
    if (localResults.recentShortcuts.length > 0) {
      result.push({
        key: 'recent-shortcuts',
        label: '最近常用',
        items: localResults.recentShortcuts,
      });
    }
    if (localResults.shortcuts.length > 0) {
      result.push({ key: 'shortcuts', label: '快捷方式', items: localResults.shortcuts });
    }
    if (localResults.folders.length > 0) {
      result.push({ key: 'folders', label: '文件夹', items: localResults.folders });
    }
    if (localResults.commands.length > 0) {
      result.push({ key: 'commands', label: '命令', items: localResults.commands });
    }
    if (webFallback && !hasPrefixedSearch) {
      result.push({
        key: 'web-fallback',
        label: webFallback.mode === 'url' ? '直接访问' : '网页搜索',
        items: [webFallback],
      });
    }
    return result;
  }, [quickCapture, calculatorEntry, localResults, webFallback]);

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
    (url: string, forceNewTab: boolean): boolean => {
      const normalized = normalizeShortcutUrl(url);
      if (!normalized) return false;
      return openExternalUrl(normalized, forceNewTab || general.openInNewTab);
    },
    [general.openInNewTab],
  );

  const executeEntry = useCallback(
    (entry: PaletteEntry, forceNewTab = false) => {
      switch (entry.kind) {
        case 'quick-capture': {
          setCommandPaletteOpen(false);
          if (entry.captureType === 'todo') {
            addTodo(entry.text);
            toast(`已添加待办：${entry.text}`);
          } else if (entry.captureType === 'note') {
            appendNote(entry.text);
            toast('已追加到便签');
          } else {
            setDailyFocus(entry.text);
            toast(`已更新今日专注：${entry.text}`);
          }
          return;
        }
        case 'calculator': {
          setCommandPaletteOpen(false);
          void copyTextToClipboard(entry.result).then((copied) => {
            if (copied) {
              toast(`已复制计算结果：${entry.result}`);
            } else {
              toast(`计算结果：${entry.result}（复制失败）`, { tone: 'error' });
            }
          });
          return;
        }
        case 'shortcut': {
          setCommandPaletteOpen(false);
          if (entry.url && openUrl(entry.url, forceNewTab)) {
            recordShortcutLaunch(entry.shortcutId);
          }
          return;
        }
        case 'folder': {
          setCommandPaletteOpen(false);
          if (forceNewTab) {
            const folderItem = pages
              .flat()
              .find((item) => item.type === 'folder' && item.i === entry.folderId);
            openFolderShortcuts(folderItem?.data?.items, {
              onLaunch: recordShortcutLaunch,
            });
            return;
          }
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
          if (entry.productivityTab) {
            openProductivityTab(entry.productivityTab);
            return;
          }
          if (entry.commandId.startsWith('switch-page:') && typeof entry.pageIndex === 'number') {
            setCurrentPage(entry.pageIndex);
            return;
          }
          switch (entry.commandId) {
            case 'add-page':
              addPage();
              return;
            case 'pomodoro-toggle': {
              const isRunning =
                useLayoutStore.getState().productivity.pomodoro.status === 'running';
              if (isRunning) {
                pausePomodoroTimer();
                toast('已暂停番茄钟');
              } else {
                startPomodoroTimer();
                toast('已开始番茄钟');
              }
              return;
            }
            case 'pomodoro-reset':
              resetPomodoroTimer();
              toast('已重置番茄钟');
              return;
            case 'pomodoro-skip':
              skipPomodoroPhase();
              toast('已跳过当前番茄阶段');
              return;
            case 'toggle-zen-mode':
              toggleZenMode();
              return;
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
            case 'open-shortcut-help':
              setShortcutHelpOpen(true);
              return;
            case 'wallpaper-next':
              void useWallpaperRuntime.getState().next();
              return;
            case 'wallpaper-previous':
              void useWallpaperRuntime.getState().previous();
              return;
            case 'wallpaper-toggle-pause':
              void useWallpaperRuntime.getState().togglePaused();
              return;
            case 'wallpaper-toggle-favorite': {
              const current = useWallpaperRuntime.getState().current;
              if (current) {
                void useWallpaperRuntime.getState().toggleFavorite(current.id, !current.favorite);
              }
              return;
            }
          }
        }
      }
    },
    [
      setCommandPaletteOpen,
      setShortcutHelpOpen,
      pages,
      addTodo,
      setDailyFocus,
      appendNote,
      recordShortcutLaunch,
      openUrl,
      setCurrentPage,
      addPage,
      setOpenFolderId,
      toggleEditMode,
      toggleZenMode,
      toggleAddShortcut,
      setEditingWidgetId,
      setEditingFolderShortcut,
      setPendingAddPosition,
      setPendingShortcutData,
      startPomodoroTimer,
      pausePomodoroTimer,
      resetPomodoroTimer,
      skipPomodoroPhase,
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
  };

  let runningIndex = 0;

  return (
    <div
      data-testid="command-palette-backdrop"
      style={{ zIndex: Z_INDEX.commandPalette }}
      className="fixed inset-0 flex items-start justify-center bg-black/25 px-4 pt-[12vh] backdrop-blur-sm dark:bg-black/45"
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
        data-overlay-surface
        className="w-full max-w-[580px] overflow-hidden rounded-[min(var(--widget-radius),24px)] border border-[var(--glass-border)] bg-[var(--glass-bg-elevated)] shadow-[0_24px_64px_-16px_rgba(0,0,0,.28)] backdrop-blur-[length:var(--glass-blur)]"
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
            placeholder="搜索快捷方式、命令，或输入 待办 / 专注 / 便签 / 算式…"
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
            <div
              data-testid="command-palette-empty"
              className="px-4 py-8 text-center text-sm text-zinc-500 dark:text-zinc-400"
            >
              没有匹配的结果，可输入「待办 事项」「专注 目标」「便签 内容」或算式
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
                            ? 'bg-[var(--accent-soft)] text-zinc-950 dark:text-white'
                            : 'text-zinc-800 hover:bg-black/[0.04] dark:text-zinc-100 dark:hover:bg-white/[0.08]',
                        )}
                      >
                        {item.kind === 'quick-capture' && (
                          <>
                            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-500/12 text-emerald-600 dark:bg-emerald-400/15 dark:text-emerald-300">
                              {item.captureType === 'todo' ? (
                                <CheckSquare size={16} />
                              ) : item.captureType === 'note' ? (
                                <StickyNote size={16} />
                              ) : (
                                <Target size={16} />
                              )}
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="truncate text-sm font-medium">{item.title}</div>
                              <div className="truncate text-xs text-zinc-500 dark:text-zinc-400">
                                {item.subtitle}
                              </div>
                            </div>
                            <span className="shrink-0 rounded-md bg-emerald-500/12 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300">
                              {item.captureType === 'todo'
                                ? '添加待办'
                                : item.captureType === 'note'
                                  ? '追加便签'
                                  : '今日专注'}
                            </span>
                          </>
                        )}

                        {item.kind === 'calculator' && (
                          <>
                            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--accent-soft)] text-[var(--accent)]">
                              <Calculator size={16} />
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="truncate text-base font-semibold tabular-nums">
                                = {item.title}
                              </div>
                              <div className="truncate text-xs text-zinc-500 dark:text-zinc-400">
                                {item.subtitle}
                              </div>
                            </div>
                            <span className="inline-flex shrink-0 items-center gap-1 rounded-md bg-black/[0.05] px-2 py-0.5 text-[11px] text-zinc-500 dark:bg-white/10 dark:text-zinc-400">
                              <Copy size={11} />
                              复制
                            </span>
                          </>
                        )}

                        {item.kind === 'shortcut' && (
                          <>
                            <ShortcutIcon
                              title={item.title}
                              url={item.url}
                              iconUrl={item.iconUrl}
                              base64Icon={item.base64Icon}
                              iconMode={item.iconMode}
                              iconText={item.iconText}
                              iconBgColor={item.iconBgColor}
                              iconEmoji={item.iconEmoji}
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
                                ? `${item.pageName} · ${item.folderTitle}`
                                : item.pageName}
                            </span>
                          </>
                        )}

                        {item.kind === 'folder' && (
                          <>
                            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--accent-soft)] text-[var(--accent)]">
                              <FolderOpen size={16} />
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="truncate text-sm font-medium">{item.title}</div>
                              <div className="truncate text-xs text-zinc-500 dark:text-zinc-400">
                                {item.itemCount} 个快捷方式
                              </div>
                            </div>
                            <span className="shrink-0 rounded-md bg-black/[0.05] px-2 py-0.5 text-[11px] text-zinc-500 dark:bg-white/10 dark:text-zinc-400">
                              {item.pageName}
                            </span>
                          </>
                        )}

                        {item.kind === 'command' && (
                          <>
                            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-black/[0.05] text-zinc-700 dark:bg-white/10 dark:text-zinc-200">
                              <CommandGlyph
                                commandId={item.commandId}
                                pageIcon={item.pageIcon}
                                isZenMode={isZenMode}
                                pomodoroStatus={pomodoroStatus}
                                wallpaperPaused={wallpaperPaused}
                                wallpaperFavorite={wallpaperFavorite}
                              />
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
                            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--accent-soft)] text-[var(--accent)]">
                              {item.mode === 'url' ? (
                                <Globe size={16} />
                              ) : item.prefixKeyword && item.engineId ? (
                                <SearchEngineIcon engine={item.engineId} size={16} />
                              ) : (
                                <Search size={16} />
                              )}
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="truncate text-sm font-medium">{item.title}</div>
                              <div className="truncate text-xs text-zinc-500 dark:text-zinc-400">
                                {item.subtitle}
                              </div>
                            </div>
                            {item.prefixKeyword && item.engineLabel && (
                              <span
                                data-testid="palette-engine-badge"
                                className="shrink-0 rounded-md border border-[var(--accent)]/30 bg-[var(--accent-soft)] px-2 py-0.5 text-[11px] font-medium text-[var(--accent)]"
                              >
                                {item.engineLabel}
                              </span>
                            )}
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
            <span>⌘/Ctrl+Enter 新标签页 / 全部打开</span>
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              data-testid="palette-shortcut-help-trigger"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => {
                setCommandPaletteOpen(false);
                setShortcutHelpOpen(true);
              }}
              className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] text-zinc-500 transition-colors hover:bg-black/[0.06] hover:text-zinc-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] dark:text-zinc-400 dark:hover:bg-white/10 dark:hover:text-zinc-100"
            >
              <kbd className="rounded border border-black/10 bg-black/[0.04] px-1 py-px font-mono text-[10px] font-medium dark:border-white/15 dark:bg-white/10">
                ?
              </kbd>
              <span>快捷键指南</span>
            </button>
            <span>Esc 关闭</span>
          </div>
        </div>
      </div>
    </div>
  );
}
