import type { LayoutItem, PageIcon, PageMeta, PomodoroPhase, ShortcutIconMode } from '../store/layoutStore';
import type { PomodoroStatus } from '../store/migrations';
import { getPageDisplayName } from './workspacePages';
import type { SettingsTab } from '../components/settings/navigation';
import type { ProductivityTab } from '../components/productivityNavigation';
import type { WallpaperSourceId } from '../wallpaper/types';
import {
  MAX_RECENT_SHORTCUTS,
  computeFrecencyBoost,
  computeFrecencyScore,
  type ShortcutLaunchHistory,
} from './shortcutFrecency';

const MAX_PAGES = 5;

export type SwitchPageCommandId = `switch-page:${number}`;

export type WorkspaceCommandId =
  | 'toggle-zen-mode'
  | 'toggle-edit-mode'
  | 'open-settings-wallpaper'
  | 'open-settings-appearance'
  | 'open-settings-widgets'
  | 'open-settings-search'
  | 'open-settings-data'
  | 'open-productivity-todo'
  | 'open-productivity-notes'
  | 'open-productivity-pomodoro'
  | 'pomodoro-toggle'
  | 'pomodoro-reset'
  | 'pomodoro-skip'
  | SwitchPageCommandId
  | 'add-page'
  | 'wallpaper-next'
  | 'wallpaper-previous'
  | 'wallpaper-toggle-pause'
  | 'wallpaper-toggle-favorite'
  | 'add-shortcut'
  | 'open-shortcut-help';

export interface ShortcutSearchItem {
  kind: 'shortcut';
  id: string;
  shortcutId: string;
  title: string;
  url: string;
  hostname: string;
  iconUrl?: string;
  base64Icon?: string;
  iconMode?: ShortcutIconMode;
  iconText?: string;
  iconBgColor?: string;
  iconEmoji?: string;
  pageIndex: number;
  pageNumber: number;
  pageName: string;
  pageIcon?: PageIcon;
  pinned?: boolean;
  folderId?: string;
  folderTitle?: string;
}

export interface FolderSearchItem {
  kind: 'folder';
  id: string;
  folderId: string;
  title: string;
  itemCount: number;
  pageIndex: number;
  pageNumber: number;
  pageName: string;
  pageIcon?: PageIcon;
  pinned?: boolean;
}

export interface CommandSearchItem {
  kind: 'command';
  id: string;
  commandId: WorkspaceCommandId;
  title: string;
  subtitle: string;
  keywords: readonly string[];
  settingsTab?: SettingsTab;
  productivityTab?: ProductivityTab;
  pageIndex?: number;
  pageIcon?: PageIcon;
}

export interface QuickCaptureItem {
  kind: 'quick-capture';
  id: 'quick-capture:todo' | 'quick-capture:focus' | 'quick-capture:note';
  captureType: 'todo' | 'focus' | 'note';
  text: string;
  title: string;
  subtitle: string;
}

export type LocalSearchItem = ShortcutSearchItem | FolderSearchItem | CommandSearchItem;

export interface LocalSearchResults {
  recentShortcuts: ShortcutSearchItem[];
  shortcuts: ShortcutSearchItem[];
  folders: FolderSearchItem[];
  commands: CommandSearchItem[];
}

export interface WorkspaceCommandOptions {
  isEditMode: boolean;
  isZenMode?: boolean;
  wallpaperSource: WallpaperSourceId;
  pageCount?: number;
  pageMeta?: readonly PageMeta[];
  currentPage?: number;
  pomodoroStatus?: PomodoroStatus;
  pomodoroPhase?: PomodoroPhase;
  wallpaperPaused?: boolean;
  wallpaperFavorite?: boolean;
  hasCurrentWallpaper?: boolean;
}

export interface LocalSearchOptions extends Omit<WorkspaceCommandOptions, 'pageCount'> {
  pages: LayoutItem[][];
  launchHistory?: ShortcutLaunchHistory;
  nowMs?: number;
}

const TODO_PREFIX_PATTERN = /^(?:todo|待办)\s+(.+)$/i;
const FOCUS_PREFIX_PATTERN = /^(?:focus|专注)\s+(.+)$/i;
const NOTE_PREFIX_PATTERN = /^(?:note|便签)(?:\s*[:：]\s*|\s+)(.+)$/i;

export function parseQuickCapture(query: string): QuickCaptureItem | null {
  const trimmed = query.trim();
  if (!trimmed) return null;

  const todoMatch = TODO_PREFIX_PATTERN.exec(trimmed);
  if (todoMatch) {
    const text = todoMatch[1].trim();
    if (!text) return null;
    return {
      kind: 'quick-capture',
      id: 'quick-capture:todo',
      captureType: 'todo',
      text,
      title: `添加待办「${text}」`,
      subtitle: '快速记录到效率面板的待办清单',
    };
  }

  const focusMatch = FOCUS_PREFIX_PATTERN.exec(trimmed);
  if (focusMatch) {
    const text = focusMatch[1].trim();
    if (!text) return null;
    return {
      kind: 'quick-capture',
      id: 'quick-capture:focus',
      captureType: 'focus',
      text,
      title: `设为今日专注「${text}」`,
      subtitle: '更新今天最重要的一件事',
    };
  }

  const noteMatch = NOTE_PREFIX_PATTERN.exec(trimmed);
  if (noteMatch) {
    const text = noteMatch[1].trim();
    if (!text) return null;
    return {
      kind: 'quick-capture',
      id: 'quick-capture:note',
      captureType: 'note',
      text,
      title: `追加便签「${text}」`,
      subtitle: '快速追加到效率面板的随手便签',
    };
  }

  return null;
}

export function extractHostname(url: string): string {
  const trimmed = url.trim();
  if (!trimmed) return '';
  try {
    const normalized = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    return new URL(normalized).hostname;
  } catch {
    return trimmed.replace(/^https?:\/\//i, '').split('/')[0] ?? '';
  }
}

export function indexLayoutItems(
  pages: LayoutItem[][],
  pageMeta?: readonly PageMeta[],
): {
  shortcuts: ShortcutSearchItem[];
  folders: FolderSearchItem[];
} {
  const shortcuts: ShortcutSearchItem[] = [];
  const folders: FolderSearchItem[] = [];

  for (let pageIndex = 0; pageIndex < pages.length; pageIndex += 1) {
    const pageItems = pages[pageIndex] ?? [];
    const pageNumber = pageIndex + 1;
    const pageName = getPageDisplayName(pageIndex, pageMeta);
    const pageIcon = pageMeta?.[pageIndex]?.icon;

    for (const item of pageItems) {
      if (item.type === 'shortcut') {
        const url = item.data?.url?.trim() ?? '';
        const hostname = extractHostname(url);
        const title = item.data?.title?.trim() || hostname.replace(/^www\./i, '') || url || '网站';

        shortcuts.push({
          kind: 'shortcut',
          id: `shortcut:${item.i}`,
          shortcutId: item.i,
          title,
          url,
          hostname,
          iconUrl: item.data?.iconUrl,
          base64Icon: item.data?.base64Icon,
          iconMode: item.data?.iconMode,
          iconText: item.data?.iconText,
          iconBgColor: item.data?.iconBgColor,
          iconEmoji: item.data?.iconEmoji,
          pageIndex,
          pageNumber,
          pageName,
          pageIcon,
          pinned: item.pinned,
        });
      } else if (item.type === 'folder') {
        const folderTitle = item.data?.title?.trim() || '文件夹';
        const nestedItems = Array.isArray(item.data?.items) ? item.data.items : [];

        folders.push({
          kind: 'folder',
          id: `folder:${item.i}`,
          folderId: item.i,
          title: folderTitle,
          itemCount: nestedItems.length,
          pageIndex,
          pageNumber,
          pageName,
          pageIcon,
          pinned: item.pinned,
        });

        for (const child of nestedItems) {
          const url = child.url?.trim() ?? '';
          const hostname = extractHostname(url);
          const title = child.title?.trim() || hostname.replace(/^www\./i, '') || url || '网站';

          shortcuts.push({
            kind: 'shortcut',
            id: `folder-shortcut:${item.i}:${child.id}`,
            shortcutId: child.id,
            title,
            url,
            hostname,
            iconUrl: child.iconUrl,
            base64Icon: child.base64Icon,
            iconMode: child.iconMode,
            iconText: child.iconText,
            iconBgColor: child.iconBgColor,
            iconEmoji: child.iconEmoji,
            pageIndex,
            pageNumber,
            pageName,
            pageIcon,
            pinned: item.pinned,
            folderId: item.i,
            folderTitle,
          });
        }
      }
    }
  }

  return { shortcuts, folders };
}

function getPomodoroPhaseName(phase: PomodoroPhase): string {
  switch (phase) {
    case 'focus':
      return '专注';
    case 'shortBreak':
      return '短休';
    case 'longBreak':
      return '长休';
  }
}

export function getWorkspaceCommands(options: WorkspaceCommandOptions): CommandSearchItem[] {
  const {
    isEditMode,
    isZenMode = false,
    wallpaperSource,
    pageCount = 1,
    pageMeta,
    currentPage = 0,
    pomodoroStatus = 'idle',
    pomodoroPhase = 'focus',
    wallpaperPaused = false,
    wallpaperFavorite = false,
    hasCurrentWallpaper = false,
  } = options;

  const phaseLabel = getPomodoroPhaseName(pomodoroPhase);
  const isPomodoroRunning = pomodoroStatus === 'running';
  const isPomodoroPaused = pomodoroStatus === 'paused';

  const commands: CommandSearchItem[] = [
    {
      kind: 'command',
      id: 'command:open-productivity-todo',
      commandId: 'open-productivity-todo',
      title: '打开待办清单',
      subtitle: '效率面板 · 待办与今日专注',
      keywords: ['待办', '任务', '今日专注', '效率', 'todo', 'task', 'focus', 'productivity'],
      productivityTab: 'todo',
    },
    {
      kind: 'command',
      id: 'command:open-productivity-notes',
      commandId: 'open-productivity-notes',
      title: '打开随手便签',
      subtitle: '效率面板 · 便签与清单',
      keywords: ['便签', '笔记', '备忘', '效率', 'notes', 'memo', 'productivity'],
      productivityTab: 'notes',
    },
    {
      kind: 'command',
      id: 'command:open-productivity-pomodoro',
      commandId: 'open-productivity-pomodoro',
      title: '打开番茄钟',
      subtitle: '效率面板 · 专注计时',
      keywords: ['番茄', '番茄钟', '专注', '计时', '效率', 'pomodoro', 'timer', 'focus', 'productivity'],
      productivityTab: 'pomodoro',
    },
    {
      kind: 'command',
      id: 'command:pomodoro-toggle',
      commandId: 'pomodoro-toggle',
      title: isPomodoroRunning ? '暂停番茄钟' : isPomodoroPaused ? '继续番茄钟' : '开始番茄钟',
      subtitle: isPomodoroRunning
        ? `暂停当前${phaseLabel}计时`
        : isPomodoroPaused
          ? `继续当前${phaseLabel}计时`
          : `开始${phaseLabel}计时`,
      keywords: isPomodoroRunning
        ? ['暂停', '番茄', '番茄钟', '专注', '计时', 'pause', 'pomodoro', 'timer']
        : ['开始', '继续', '启动', '番茄', '番茄钟', '专注', '计时', 'start', 'resume', 'pomodoro', 'timer'],
    },
    {
      kind: 'command',
      id: 'command:pomodoro-reset',
      commandId: 'pomodoro-reset',
      title: '重置番茄钟',
      subtitle: `重置当前${phaseLabel}阶段计时`,
      keywords: ['重置', '番茄', '番茄钟', '计时', 'reset', 'pomodoro', 'timer'],
    },
    {
      kind: 'command',
      id: 'command:pomodoro-skip',
      commandId: 'pomodoro-skip',
      title: '跳过当前番茄阶段',
      subtitle: '切换到下一专注或休息阶段',
      keywords: ['跳过', '下一阶段', '番茄', '番茄钟', '休息', 'skip', 'next', 'pomodoro'],
    },
    {
      kind: 'command',
      id: 'command:toggle-zen-mode',
      commandId: 'toggle-zen-mode',
      title: isZenMode ? '退出纯净壁纸' : '进入纯净壁纸',
      subtitle: '隐藏组件，仅保留壁纸与极简时钟',
      keywords: [
        '纯净壁纸',
        '切换纯净壁纸',
        '专注',
        '专注模式',
        '切换专注模式',
        '极简',
        '禅',
        '壁纸',
        'zen',
        'focus',
        'minimal',
        'ambient',
        'wallpaper',
      ],
    },
    {
      kind: 'command',
      id: 'command:toggle-edit-mode',
      commandId: 'toggle-edit-mode',
      title: isEditMode ? '退出编辑模式' : '进入编辑模式',
      subtitle: isEditMode ? '完成当前页面布局调整' : '拖动、缩放或管理页面组件',
      keywords: ['编辑', '布局', '切换编辑模式', 'edit', 'layout', 'mode'],
    },
    {
      kind: 'command',
      id: 'command:add-shortcut',
      commandId: 'add-shortcut',
      title: '添加快捷方式',
      subtitle: '向当前页面添加新的网站快捷方式',
      keywords: ['添加', '新建', '快捷方式', '书签', '网站', 'add', 'shortcut', 'new', 'bookmark'],
    },
    {
      kind: 'command',
      id: 'command:open-shortcut-help',
      commandId: 'open-shortcut-help',
      title: '查看快捷键指南',
      subtitle: '查看全局快捷键、工作区导航与命令面板语法',
      keywords: [
        '快捷键',
        '指南',
        '帮助',
        '热键',
        '键盘',
        '语法',
        '前缀',
        'shortcuts',
        'hotkeys',
        'help',
        'keyboard',
        'cheatsheet',
        '?',
      ],
    },
    {
      kind: 'command',
      id: 'command:open-settings-wallpaper',
      commandId: 'open-settings-wallpaper',
      title: '打开壁纸设置',
      subtitle: '设置 · 壁纸',
      keywords: ['壁纸', '背景', '设置', 'wallpaper', 'background', 'settings'],
      settingsTab: 'wallpaper',
    },
    {
      kind: 'command',
      id: 'command:open-settings-appearance',
      commandId: 'open-settings-appearance',
      title: '打开外观设置',
      subtitle: '设置 · 外观',
      keywords: ['外观', '主题', '图标', '标签', '设置', 'appearance', 'theme', 'settings'],
      settingsTab: 'appearance',
    },
    {
      kind: 'command',
      id: 'command:open-settings-widgets',
      commandId: 'open-settings-widgets',
      title: '打开组件设置',
      subtitle: '设置 · 组件',
      keywords: ['组件', '时钟', '世界时钟', '时区', '天气', '日历', '时间进度', '进度', '设置', 'widgets', 'clock', 'world clock', 'weather', 'calendar', 'time progress', 'progress', 'settings'],
      settingsTab: 'widgets',
    },
    {
      kind: 'command',
      id: 'command:open-settings-search',
      commandId: 'open-settings-search',
      title: '打开搜索设置',
      subtitle: '设置 · 搜索',
      keywords: ['搜索', '引擎', '联想', '设置', 'search', 'engine', 'settings'],
      settingsTab: 'search',
    },
    {
      kind: 'command',
      id: 'command:open-settings-data',
      commandId: 'open-settings-data',
      title: '打开数据设置',
      subtitle: '设置 · 数据',
      keywords: ['数据', '备份', '导入', '导出', '设置', 'data', 'backup', 'export', 'import', 'settings'],
      settingsTab: 'data',
    },
  ];

  const normalizedPageCount = Math.max(0, Math.floor(pageCount));
  for (let pageIndex = 0; pageIndex < normalizedPageCount; pageIndex += 1) {
    if (pageIndex === currentPage) continue;
    const pageNumber = pageIndex + 1;
    const customName = pageMeta?.[pageIndex]?.name?.trim();
    const pageIcon = pageMeta?.[pageIndex]?.icon;
    const keywords = [
      ...(customName ? [customName, `切换到${customName}`, `切换${customName}`] : []),
      '工作区',
      'workspace',
      '页面',
      '切页',
      '切换页面',
      `第${pageNumber}页`,
      `第 ${pageNumber} 页`,
      `page ${pageNumber}`,
      `page${pageNumber}`,
      'switch',
      'page',
    ];
    commands.push({
      kind: 'command',
      id: `command:switch-page:${pageIndex}`,
      commandId: `switch-page:${pageIndex}`,
      title: customName ? `切换到「${customName}」` : `切换到第 ${pageNumber} 页`,
      subtitle: customName ? `跳转到第 ${pageNumber} 页 · ${customName}` : `跳转到第 ${pageNumber} 页桌面`,
      keywords,
      pageIndex,
      pageIcon,
    });
  }

  if (normalizedPageCount < MAX_PAGES) {
    commands.push({
      kind: 'command',
      id: 'command:add-page',
      commandId: 'add-page',
      title: '新建空白页',
      subtitle: `新增第 ${normalizedPageCount + 1} 页桌面（最多 ${MAX_PAGES} 页）`,
      keywords: ['新建', '新增', '空白页', '添加页面', '页面', 'add page', 'new page', 'page'],
    });
  }

  if (wallpaperSource !== 'color') {
    commands.push(
      {
        kind: 'command',
        id: 'command:wallpaper-next',
        commandId: 'wallpaper-next',
        title: '下一张壁纸',
        subtitle: '切换到下一张壁纸',
        keywords: ['壁纸', '下一张', '换一张', '切换', 'next', 'wallpaper'],
      },
      {
        kind: 'command',
        id: 'command:wallpaper-previous',
        commandId: 'wallpaper-previous',
        title: '上一张壁纸',
        subtitle: '返回上一张壁纸',
        keywords: ['壁纸', '上一张', '返回', 'previous', 'prev', 'wallpaper'],
      },
    );

    if (hasCurrentWallpaper) {
      commands.push(
        {
          kind: 'command',
          id: 'command:wallpaper-toggle-pause',
          commandId: 'wallpaper-toggle-pause',
          title: wallpaperPaused ? '取消固定壁纸' : '固定当前壁纸',
          subtitle: wallpaperPaused ? '恢复壁纸自动更换' : '暂停自动更换，锁定当前壁纸',
          keywords: [
            '壁纸',
            '固定',
            '锁定',
            '暂停',
            '取消固定',
            '自动更换',
            'lock',
            'pause',
            'pin',
            'wallpaper',
          ],
        },
        {
          kind: 'command',
          id: 'command:wallpaper-toggle-favorite',
          commandId: 'wallpaper-toggle-favorite',
          title: wallpaperFavorite ? '取消收藏壁纸' : '收藏当前壁纸',
          subtitle: wallpaperFavorite ? '从我的壁纸收藏中移除' : '将当前壁纸加入我的收藏',
          keywords: [
            '壁纸',
            '收藏',
            '喜欢',
            '取消收藏',
            'favorite',
            'like',
            'heart',
            'wallpaper',
          ],
        },
      );
    }
  }

  return commands;
}

/**
 * Higher score means better match; 0 means no match.
 * Exact prefix matches strictly outrank substring matches across all fields.
 */
function scoreField(rawField: string | undefined, normalizedQuery: string, weight: number): number {
  if (!rawField) return 0;
  const field = rawField.trim().toLowerCase();
  if (!field) return 0;

  if (field === normalizedQuery) {
    return 400 + weight;
  }
  if (field.startsWith(normalizedQuery)) {
    return 300 + weight;
  }

  const index = field.indexOf(normalizedQuery);
  if (index === -1) return 0;

  // Word-boundary match (e.g. after space, dot, hyphen, slash) ranks above mid-word substring.
  const prevChar = field[index - 1];
  if (prevChar && /[\s./_-]/.test(prevChar)) {
    return 200 + weight;
  }

  return 100 + weight;
}

function scoreShortcut(
  item: ShortcutSearchItem,
  query: string,
  launchHistory?: ShortcutLaunchHistory,
  nowMs?: number,
): number {
  const bareHost = item.hostname.replace(/^www\./i, '');
  const baseScore = Math.max(
    scoreField(item.title, query, 40),
    scoreField(bareHost, query, 30),
    scoreField(item.hostname, query, 25),
    scoreField(item.folderTitle, query, 15),
    scoreField(item.pageName, query, 12),
    scoreField(item.url, query, 10),
  );
  if (baseScore <= 0) return 0;
  return baseScore + computeFrecencyBoost(launchHistory?.[item.shortcutId], nowMs);
}

function scoreFolder(item: FolderSearchItem, query: string): number {
  return Math.max(scoreField(item.title, query, 40), scoreField(item.pageName, query, 12));
}

function scoreCommand(item: CommandSearchItem, query: string): number {
  let best = Math.max(
    scoreField(item.title, query, 40),
    scoreField(item.subtitle, query, 15),
  );
  for (const keyword of item.keywords) {
    const keywordScore = scoreField(keyword, query, 30);
    if (keywordScore > best) {
      best = keywordScore;
    }
  }
  return best;
}

function rankItems<T extends { title: string }>(
  items: T[],
  scoreFn: (item: T) => number,
): T[] {
  return items
    .map((item, originalIndex) => ({
      item,
      score: scoreFn(item),
      originalIndex,
    }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (a.item.title.length !== b.item.title.length) {
        return a.item.title.length - b.item.title.length;
      }
      return a.originalIndex - b.originalIndex;
    })
    .map((entry) => entry.item);
}

function getRecentShortcuts(
  shortcuts: readonly ShortcutSearchItem[],
  launchHistory: ShortcutLaunchHistory | undefined,
  nowMs: number,
): ShortcutSearchItem[] {
  if (!launchHistory) return [];

  const ranked = shortcuts
    .map((item, originalIndex) => {
      const record = launchHistory[item.shortcutId];
      const score = computeFrecencyScore(record, nowMs);
      return { item, record, score, originalIndex };
    })
    .filter((entry) => entry.score > 0 && entry.record)
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      const lastUsedDiff = (b.record?.lastUsedAt ?? 0) - (a.record?.lastUsedAt ?? 0);
      if (lastUsedDiff !== 0) return lastUsedDiff;
      const countDiff = (b.record?.count ?? 0) - (a.record?.count ?? 0);
      if (countDiff !== 0) return countDiff;
      return a.originalIndex - b.originalIndex;
    });

  return ranked.slice(0, MAX_RECENT_SHORTCUTS).map((entry) => entry.item);
}

export function searchLocalItems(query: string, options: LocalSearchOptions): LocalSearchResults {
  const { shortcuts, folders } = indexLayoutItems(options.pages, options.pageMeta);
  const commands = getWorkspaceCommands({
    isEditMode: options.isEditMode,
    isZenMode: options.isZenMode,
    wallpaperSource: options.wallpaperSource,
    pageCount: options.pages.length,
    pageMeta: options.pageMeta,
    currentPage: options.currentPage,
    pomodoroStatus: options.pomodoroStatus,
    pomodoroPhase: options.pomodoroPhase,
    wallpaperPaused: options.wallpaperPaused,
    wallpaperFavorite: options.wallpaperFavorite,
    hasCurrentWallpaper: options.hasCurrentWallpaper,
  });

  const nowMs = options.nowMs ?? Date.now();
  const normalizedQuery = query.trim().toLowerCase();
  if (!normalizedQuery) {
    const recentShortcuts = getRecentShortcuts(shortcuts, options.launchHistory, nowMs);
    if (recentShortcuts.length === 0) {
      return { recentShortcuts: [], shortcuts, folders, commands };
    }
    const recentIds = new Set(recentShortcuts.map((item) => item.id));
    return {
      recentShortcuts,
      shortcuts: shortcuts.filter((item) => !recentIds.has(item.id)),
      folders,
      commands,
    };
  }

  return {
    recentShortcuts: [],
    shortcuts: rankItems(shortcuts, (item) =>
      scoreShortcut(item, normalizedQuery, options.launchHistory, nowMs),
    ),
    folders: rankItems(folders, (item) => scoreFolder(item, normalizedQuery)),
    commands: rankItems(commands, (item) => scoreCommand(item, normalizedQuery)),
  };
}
