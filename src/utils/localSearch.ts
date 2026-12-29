import type { LayoutItem, ShortcutIconMode } from '../store/layoutStore';
import type { SettingsTab } from '../components/settings/navigation';
import type { WallpaperSourceId } from '../wallpaper/types';

export type WorkspaceCommandId =
  | 'toggle-edit-mode'
  | 'open-settings-wallpaper'
  | 'open-settings-appearance'
  | 'open-settings-widgets'
  | 'open-settings-search'
  | 'open-settings-data'
  | 'wallpaper-next'
  | 'wallpaper-previous'
  | 'add-shortcut';

export interface ShortcutSearchItem {
  kind: 'shortcut';
  id: string;
  title: string;
  url: string;
  hostname: string;
  iconUrl?: string;
  base64Icon?: string;
  iconMode?: ShortcutIconMode;
  pageIndex: number;
  pageNumber: number;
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
}

export type LocalSearchItem = ShortcutSearchItem | FolderSearchItem | CommandSearchItem;

export interface LocalSearchResults {
  shortcuts: ShortcutSearchItem[];
  folders: FolderSearchItem[];
  commands: CommandSearchItem[];
}

export interface LocalSearchOptions {
  pages: LayoutItem[][];
  isEditMode: boolean;
  wallpaperSource: WallpaperSourceId;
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

export function indexLayoutItems(pages: LayoutItem[][]): {
  shortcuts: ShortcutSearchItem[];
  folders: FolderSearchItem[];
} {
  const shortcuts: ShortcutSearchItem[] = [];
  const folders: FolderSearchItem[] = [];

  for (let pageIndex = 0; pageIndex < pages.length; pageIndex += 1) {
    const pageItems = pages[pageIndex] ?? [];
    const pageNumber = pageIndex + 1;

    for (const item of pageItems) {
      if (item.type === 'shortcut') {
        const url = item.data?.url?.trim() ?? '';
        const hostname = extractHostname(url);
        const title = item.data?.title?.trim() || hostname.replace(/^www\./i, '') || url || '网站';

        shortcuts.push({
          kind: 'shortcut',
          id: `shortcut:${item.i}`,
          title,
          url,
          hostname,
          iconUrl: item.data?.iconUrl,
          base64Icon: item.data?.base64Icon,
          iconMode: item.data?.iconMode,
          pageIndex,
          pageNumber,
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
          pinned: item.pinned,
        });

        for (const child of nestedItems) {
          const url = child.url?.trim() ?? '';
          const hostname = extractHostname(url);
          const title = child.title?.trim() || hostname.replace(/^www\./i, '') || url || '网站';

          shortcuts.push({
            kind: 'shortcut',
            id: `folder-shortcut:${item.i}:${child.id}`,
            title,
            url,
            hostname,
            iconUrl: child.iconUrl,
            base64Icon: child.base64Icon,
            iconMode: child.iconMode,
            pageIndex,
            pageNumber,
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

export function getWorkspaceCommands(options: {
  isEditMode: boolean;
  wallpaperSource: WallpaperSourceId;
}): CommandSearchItem[] {
  const { isEditMode, wallpaperSource } = options;

  const commands: CommandSearchItem[] = [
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
      keywords: ['组件', '时钟', '天气', '设置', 'widgets', 'clock', 'weather', 'settings'],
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

function scoreShortcut(item: ShortcutSearchItem, query: string): number {
  const bareHost = item.hostname.replace(/^www\./i, '');
  return Math.max(
    scoreField(item.title, query, 40),
    scoreField(bareHost, query, 30),
    scoreField(item.hostname, query, 25),
    scoreField(item.folderTitle, query, 15),
    scoreField(item.url, query, 10),
  );
}

function scoreFolder(item: FolderSearchItem, query: string): number {
  return scoreField(item.title, query, 40);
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

export function searchLocalItems(query: string, options: LocalSearchOptions): LocalSearchResults {
  const { shortcuts, folders } = indexLayoutItems(options.pages);
  const commands = getWorkspaceCommands({
    isEditMode: options.isEditMode,
    wallpaperSource: options.wallpaperSource,
  });

  const normalizedQuery = query.trim().toLowerCase();
  if (!normalizedQuery) {
    return { shortcuts, folders, commands };
  }

  return {
    shortcuts: rankItems(shortcuts, (item) => scoreShortcut(item, normalizedQuery)),
    folders: rankItems(folders, (item) => scoreFolder(item, normalizedQuery)),
    commands: rankItems(commands, (item) => scoreCommand(item, normalizedQuery)),
  };
}
