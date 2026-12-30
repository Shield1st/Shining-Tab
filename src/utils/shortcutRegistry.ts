import {
  BUILTIN_SEARCH_PREFIXES,
  isValidCustomSearchTemplate,
  normalizeSearchKeyword,
  type CustomSearchEngine,
} from './searchEngine';

export type ShortcutPlatform = 'mac' | 'other';

export interface PlatformNavigatorLike {
  userAgentData?: { platform?: string };
  platform?: string;
  userAgent?: string;
}

export type ModifierKey = 'mod' | 'ctrl' | 'alt' | 'shift';
export type KeyToken = ModifierKey | string;

export type ToolbarActionId =
  | 'command-palette'
  | 'zen-mode'
  | 'zen-mode-exit'
  | 'productivity'
  | 'settings';

export type ShortcutHelpGroupId = 'global' | 'workspace' | 'palette';

export interface ShortcutSyntaxToken {
  code: string;
  label?: string;
}

export interface ShortcutHelpEntry {
  id: string;
  label: string;
  description: string;
  kind: 'keys' | 'syntax';
  combos?: string[][];
  tokens?: ShortcutSyntaxToken[];
}

export interface ShortcutHelpGroup {
  id: ShortcutHelpGroupId;
  title: string;
  items: ShortcutHelpEntry[];
}

export interface ShortcutHelpGroupsOptions {
  mac?: boolean;
  customSearchEngines?: readonly CustomSearchEngine[];
}

export function isMacPlatform(nav?: PlatformNavigatorLike | null): boolean {
  const source =
    nav !== undefined
      ? nav
      : typeof navigator !== 'undefined'
        ? (navigator as PlatformNavigatorLike)
        : null;
  if (!source) return false;

  const platform =
    source.userAgentData?.platform || source.platform || source.userAgent || '';
  return /mac|iphone|ipad|ipod/i.test(platform);
}

export function detectPlatform(nav?: PlatformNavigatorLike | null): ShortcutPlatform {
  return isMacPlatform(nav) ? 'mac' : 'other';
}

export function formatKeyToken(token: KeyToken, mac: boolean): string {
  switch (token) {
    case 'mod':
      return mac ? '⌘' : 'Ctrl';
    case 'ctrl':
      return mac ? '⌃' : 'Ctrl';
    case 'alt':
      return mac ? '⌥' : 'Alt';
    case 'shift':
      return mac ? '⇧' : 'Shift';
    default:
      return token;
  }
}

export function formatKeycaps(tokens: readonly KeyToken[], mac: boolean): string[] {
  return tokens.map((token) => formatKeyToken(token, mac));
}

export function formatKeyCombo(tokens: readonly KeyToken[], mac: boolean): string {
  const formatted = formatKeycaps(tokens, mac);
  if (formatted.length <= 1) {
    return formatted[0] ?? '';
  }
  return mac ? formatted.join('') : formatted.join('+');
}

const TOOLBAR_ACTION_META: Record<
  ToolbarActionId,
  { label: string; tokens: readonly KeyToken[] }
> = {
  'command-palette': { label: '命令面板', tokens: ['mod', 'K'] },
  'zen-mode': { label: '纯净壁纸', tokens: ['alt', 'Z'] },
  'zen-mode-exit': { label: '退出纯净壁纸', tokens: ['alt', 'Z'] },
  productivity: { label: '效率面板', tokens: ['alt', 'P'] },
  settings: { label: '设置', tokens: ['mod', ','] },
};

export function getToolbarActionTooltip(
  actionId: ToolbarActionId,
  mac: boolean = isMacPlatform(),
): string {
  const meta = TOOLBAR_ACTION_META[actionId];
  return `${meta.label} (${formatKeyCombo(meta.tokens, mac)})`;
}

export function getWorkspaceTabShortcut(
  pageIndex: number,
  mac: boolean = isMacPlatform(),
): string {
  return formatKeyCombo(['alt', String(pageIndex + 1)], mac);
}

export function getWorkspaceTabTooltip(
  label: string,
  pageIndex: number,
  mac: boolean = isMacPlatform(),
): string {
  return `${label} (${getWorkspaceTabShortcut(pageIndex, mac)})`;
}

export function getWorkspaceTabAriaLabel(
  label: string,
  pageIndex: number,
  mac: boolean = isMacPlatform(),
): string {
  return `切换到 ${label} (${getWorkspaceTabShortcut(pageIndex, mac)})`;
}

function getValidCustomSearchTokens(
  customSearchEngines: readonly CustomSearchEngine[] | undefined,
): ShortcutSyntaxToken[] {
  if (!Array.isArray(customSearchEngines) || customSearchEngines.length === 0) {
    return [];
  }

  const seen = new Set<string>();
  const tokens: ShortcutSyntaxToken[] = [];

  for (const engine of customSearchEngines) {
    const keyword = normalizeSearchKeyword(engine.keyword ?? '');
    if (!keyword || seen.has(keyword)) continue;
    if (!isValidCustomSearchTemplate(engine.template ?? '')) continue;
    seen.add(keyword);
    tokens.push({
      code: `!${keyword}`,
      label: engine.name?.trim() || keyword,
    });
  }

  return tokens;
}

export function getShortcutHelpGroups(
  options: ShortcutHelpGroupsOptions = {},
): ShortcutHelpGroup[] {
  const mac = options.mac ?? isMacPlatform();

  const globalItems: ShortcutHelpEntry[] = [
    {
      id: 'command-palette',
      label: '命令面板',
      description: '快速搜索快捷方式、文件夹、命令与网页',
      kind: 'keys',
      combos: [formatKeycaps(['mod', 'K'], mac), formatKeycaps(['ctrl', 'Space'], mac)],
    },
    {
      id: 'settings',
      label: '打开设置',
      description: '打开或关闭侧边设置抽屉',
      kind: 'keys',
      combos: [formatKeycaps(['mod', ','], mac)],
    },
    {
      id: 'productivity',
      label: '效率面板',
      description: '切换待办清单、随手便签与番茄钟抽屉',
      kind: 'keys',
      combos: [formatKeycaps(['alt', 'P'], mac)],
    },
    {
      id: 'zen-mode',
      label: '纯净壁纸',
      description: '隐藏桌面组件，仅保留壁纸与极简时钟',
      kind: 'keys',
      combos: [formatKeycaps(['alt', 'Z'], mac)],
    },
    {
      id: 'focus-search',
      label: '聚焦搜索栏',
      description: '桌面空闲时直接将焦点移至搜索输入框',
      kind: 'keys',
      combos: [formatKeycaps(['/'], mac)],
    },
    {
      id: 'shortcut-help',
      label: '快捷键指南',
      description: '打开或关闭当前快捷键帮助弹窗',
      kind: 'keys',
      combos: [formatKeycaps(['?'], mac)],
    },
    {
      id: 'dismiss-overlay',
      label: '关闭浮层 / 退出模式',
      description: '依次关闭最上层弹窗、退出编辑布局或纯净壁纸',
      kind: 'keys',
      combos: [formatKeycaps(['Esc'], mac)],
    },
  ];

  const workspaceItems: ShortcutHelpEntry[] = [
    {
      id: 'workspace-jump',
      label: '直达指定工作区',
      description: '按数字键直接切换到第 1 至第 5 页工作区',
      kind: 'keys',
      combos: [formatKeycaps(['alt', '1–5'], mac)],
    },
    {
      id: 'workspace-step',
      label: '切换上一页 / 下一页',
      description: '多页布局下在桌面空闲时左右翻页',
      kind: 'keys',
      combos: [formatKeycaps(['←'], mac), formatKeycaps(['→'], mac)],
    },
  ];

  const builtinBangTokens: ShortcutSyntaxToken[] = BUILTIN_SEARCH_PREFIXES.map((entry) => ({
    code: `!${entry.keyword}`,
    label: entry.label,
  }));

  const customBangTokens = getValidCustomSearchTokens(options.customSearchEngines);

  const paletteItems: ShortcutHelpEntry[] = [
    {
      id: 'palette-todo',
      label: '快速添加待办',
      description: '输入前缀加内容，回车即可写入待办清单',
      kind: 'syntax',
      tokens: [{ code: 'todo 事项' }, { code: '待办 事项' }],
    },
    {
      id: 'palette-focus',
      label: '设置今日专注',
      description: '快速更新今天最重要的一件事',
      kind: 'syntax',
      tokens: [{ code: 'focus 目标' }, { code: '专注 目标' }],
    },
    {
      id: 'palette-math',
      label: '行内数学计算',
      description: '直接输入算式实时得出结果，回车复制到剪贴板',
      kind: 'syntax',
      tokens: [{ code: '(12 + 8) * 3' }],
    },
    {
      id: 'palette-builtin-bangs',
      label: '内置搜索前缀',
      description: '在命令面板或搜索框输入「!前缀 关键词」临时切换引擎',
      kind: 'syntax',
      tokens: builtinBangTokens,
    },
    ...(customBangTokens.length > 0
      ? [
          {
            id: 'palette-custom-bangs',
            label: '自定义搜索前缀',
            description: '来自你在「设置 → 搜索」中配置的自定义引擎',
            kind: 'syntax' as const,
            tokens: customBangTokens,
          },
        ]
      : []),
    {
      id: 'palette-open-new-tab',
      label: '新标签页打开',
      description: '在命令面板中强制于新标签页打开选中结果',
      kind: 'keys',
      combos: [formatKeycaps(['mod', 'Enter'], mac)],
    },
  ];

  return [
    { id: 'global', title: '全局控制', items: globalItems },
    { id: 'workspace', title: '工作区导航', items: workspaceItems },
    { id: 'palette', title: '命令面板语法', items: paletteItems },
  ];
}
