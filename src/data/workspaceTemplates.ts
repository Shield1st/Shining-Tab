import { CURATED_SITES, type CuratedSite } from './curatedSites';
import { DEFAULT_ITEM_SIZES, type PageIcon, type PageMeta } from '../store/migrations';
import type { LayoutItemData, WidgetType } from '../store/layoutStore';

export type WorkspaceTemplateId = 'blank' | 'ai' | 'dev' | 'study';

export interface WorkspaceTemplateItemSpec {
  type: WidgetType;
  w: number;
  h: number;
  desiredPosition: { x: number; y: number };
  data?: LayoutItemData;
}

export interface WorkspaceTemplate {
  id: WorkspaceTemplateId;
  name: string;
  description: string;
  summary: string;
  pageMeta: PageMeta;
  previewIcon?: PageIcon;
  items: readonly WorkspaceTemplateItemSpec[];
}

const CURATED_SITE_BY_ID: ReadonlyMap<string, CuratedSite> = new Map(
  CURATED_SITES.map((site) => [site.id, site]),
);

function widgetSpec(
  type: Exclude<WidgetType, 'shortcut' | 'folder'>,
  desiredPosition: { x: number; y: number },
  data?: LayoutItemData,
): WorkspaceTemplateItemSpec {
  const size = DEFAULT_ITEM_SIZES[type] ?? { w: 2, h: 2 };
  return {
    type,
    w: size.w,
    h: size.h,
    desiredPosition,
    ...(data ? { data } : {}),
  };
}

function shortcutSpec(
  siteId: string,
  desiredPosition: { x: number; y: number },
): WorkspaceTemplateItemSpec {
  const site = CURATED_SITE_BY_ID.get(siteId);
  if (!site) {
    throw new Error(`Unknown curated site id in workspace template: ${siteId}`);
  }
  const size = DEFAULT_ITEM_SIZES.shortcut ?? { w: 1, h: 1 };
  return {
    type: 'shortcut',
    w: size.w,
    h: size.h,
    desiredPosition,
    data: {
      title: site.title,
      url: site.url,
      iconMode: 'auto',
    },
  };
}

export const WORKSPACE_TEMPLATES: readonly WorkspaceTemplate[] = [
  {
    id: 'blank',
    name: '空白页',
    description: '从一张干净的画布开始自由编排',
    summary: '空白',
    pageMeta: { name: '' },
    items: [],
  },
  {
    id: 'ai',
    name: 'AI 灵感',
    description: '聚合常用大模型与灵感便签',
    summary: '2 组件 · 6 快捷',
    pageMeta: {
      name: 'AI 灵感',
      icon: { type: 'lucide', name: 'sparkles' },
    },
    previewIcon: { type: 'lucide', name: 'sparkles' },
    items: [
      shortcutSpec('chatgpt', { x: 5, y: 2 }),
      shortcutSpec('claude', { x: 6, y: 2 }),
      shortcutSpec('deepseek', { x: 7, y: 2 }),
      shortcutSpec('gemini', { x: 8, y: 2 }),
      shortcutSpec('kimi', { x: 9, y: 2 }),
      shortcutSpec('perplexity', { x: 10, y: 2 }),
      widgetSpec('note', { x: 5, y: 4 }),
      widgetSpec('todo', { x: 9, y: 4 }),
    ],
  },
  {
    id: 'dev',
    name: '研发工作台',
    description: '代码仓库、技术文档与任务进度',
    summary: '3 组件 · 6 快捷',
    pageMeta: {
      name: '研发工作台',
      icon: { type: 'lucide', name: 'code' },
    },
    previewIcon: { type: 'lucide', name: 'code' },
    items: [
      shortcutSpec('github', { x: 5, y: 2 }),
      shortcutSpec('mdn', { x: 6, y: 2 }),
      shortcutSpec('stackoverflow', { x: 7, y: 2 }),
      shortcutSpec('npm', { x: 8, y: 2 }),
      shortcutSpec('vercel', { x: 9, y: 2 }),
      shortcutSpec('juejin', { x: 10, y: 2 }),
      widgetSpec('todo', { x: 4, y: 4 }),
      widgetSpec('note', { x: 7, y: 4 }),
      widgetSpec('time-progress', { x: 10, y: 4 }),
    ],
  },
  {
    id: 'study',
    name: '专注学习',
    description: '番茄钟、习惯打卡与知识库工具',
    summary: '3 组件 · 5 快捷',
    pageMeta: {
      name: '专注学习',
      icon: { type: 'lucide', name: 'book' },
    },
    previewIcon: { type: 'lucide', name: 'book' },
    items: [
      shortcutSpec('notion', { x: 5, y: 2 }),
      shortcutSpec('yuque', { x: 6, y: 2 }),
      shortcutSpec('deepl', { x: 7, y: 2 }),
      shortcutSpec('excalidraw', { x: 8, y: 2 }),
      shortcutSpec('dida365', { x: 9, y: 2 }),
      widgetSpec('pomodoro', { x: 4, y: 4 }),
      widgetSpec('habit', { x: 7, y: 4 }),
      widgetSpec('todo', { x: 10, y: 4 }),
    ],
  },
] as const;

export function getWorkspaceTemplate(id: WorkspaceTemplateId): WorkspaceTemplate | undefined {
  return WORKSPACE_TEMPLATES.find((template) => template.id === id);
}
