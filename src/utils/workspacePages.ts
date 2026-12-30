import type { PageMeta, WorkspaceIconId } from '../store/migrations';

export interface WorkspaceIconOption {
  id: WorkspaceIconId;
  label: string;
}

export const WORKSPACE_ICON_OPTIONS: readonly WorkspaceIconOption[] = [
  { id: 'home', label: '主页' },
  { id: 'briefcase', label: '工作' },
  { id: 'code', label: '开发' },
  { id: 'book', label: '阅读' },
  { id: 'compass', label: '探索' },
  { id: 'sparkles', label: '灵感' },
  { id: 'terminal', label: '终端' },
  { id: 'music', label: '音乐' },
  { id: 'gamepad', label: '游戏' },
  { id: 'bookmark', label: '收藏' },
  { id: 'coffee', label: '休闲' },
  { id: 'layers', label: '空间' },
  { id: 'globe', label: '网页' },
  { id: 'palette', label: '设计' },
];

export const WORKSPACE_EMOJI_PRESETS: readonly string[] = [
  '🏠',
  '💼',
  '💻',
  '📚',
  '🎨',
  '🎮',
  '🎵',
  '☕',
  '🚀',
  '⭐',
];

export function getPageDisplayName(
  pageIndex: number,
  pageMeta?: readonly PageMeta[],
): string {
  const customName = pageMeta?.[pageIndex]?.name?.trim();
  if (customName) {
    return customName;
  }
  return `第 ${pageIndex + 1} 页`;
}

export function hasCustomPageMeta(meta?: PageMeta): boolean {
  if (!meta) return false;
  return meta.name.trim().length > 0 || Boolean(meta.icon);
}
