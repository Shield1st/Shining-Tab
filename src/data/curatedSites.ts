import type { LayoutItem } from '../store/layoutStore';

export type CuratedSiteCategoryId = 'ai' | 'dev' | 'design' | 'productivity';
export type CuratedSiteFilterId = 'all' | CuratedSiteCategoryId;

export interface CuratedSiteCategory {
  id: CuratedSiteCategoryId;
  label: string;
}

export interface CuratedSiteFilterOption {
  id: CuratedSiteFilterId;
  label: string;
}

export interface CuratedSite {
  id: string;
  title: string;
  url: string;
  category: CuratedSiteCategoryId;
  keywords: readonly string[];
}

export const CURATED_SITE_CATEGORIES: readonly CuratedSiteCategory[] = [
  { id: 'ai', label: 'AI' },
  { id: 'dev', label: '开发' },
  { id: 'design', label: '设计' },
  { id: 'productivity', label: '效率工具' },
] as const;

export const CURATED_SITE_FILTER_OPTIONS: readonly CuratedSiteFilterOption[] = [
  { id: 'all', label: '全部' },
  ...CURATED_SITE_CATEGORIES,
] as const;

export const CURATED_SITES: readonly CuratedSite[] = [
  // AI (7)
  {
    id: 'chatgpt',
    title: 'ChatGPT',
    url: 'https://chatgpt.com',
    category: 'ai',
    keywords: ['openai', 'ai', 'gpt', '对话', '大模型'],
  },
  {
    id: 'claude',
    title: 'Claude',
    url: 'https://claude.ai',
    category: 'ai',
    keywords: ['anthropic', 'ai', '对话', '大模型', '编程'],
  },
  {
    id: 'deepseek',
    title: 'DeepSeek',
    url: 'https://chat.deepseek.com',
    category: 'ai',
    keywords: ['深度求索', 'ai', '大模型', '对话', '推理'],
  },
  {
    id: 'gemini',
    title: 'Gemini',
    url: 'https://gemini.google.com',
    category: 'ai',
    keywords: ['google', '谷歌', 'ai', '大模型', '对话'],
  },
  {
    id: 'kimi',
    title: 'Kimi',
    url: 'https://kimi.moonshot.cn',
    category: 'ai',
    keywords: ['月之暗面', 'moonshot', 'ai', '长文本', '大模型'],
  },
  {
    id: 'perplexity',
    title: 'Perplexity',
    url: 'https://perplexity.ai',
    category: 'ai',
    keywords: ['ai', '搜索', '问答', '研究', 'search'],
  },
  {
    id: 'doubao',
    title: '豆包',
    url: 'https://doubao.com',
    category: 'ai',
    keywords: ['doubao', '字节', 'ai', '大模型', '对话'],
  },

  // 开发 (7)
  {
    id: 'github',
    title: 'GitHub',
    url: 'https://github.com',
    category: 'dev',
    keywords: ['git', '代码', '开源', '仓库', '开发'],
  },
  {
    id: 'mdn',
    title: 'MDN',
    url: 'https://developer.mozilla.org',
    category: 'dev',
    keywords: ['文档', 'web', 'javascript', 'css', 'html', '前端'],
  },
  {
    id: 'stackoverflow',
    title: 'Stack Overflow',
    url: 'https://stackoverflow.com',
    category: 'dev',
    keywords: ['问答', '编程', '开发', 'debug', 'qa'],
  },
  {
    id: 'npm',
    title: 'npm',
    url: 'https://npmjs.com',
    category: 'dev',
    keywords: ['node', '包管理', 'javascript', '前端', 'package'],
  },
  {
    id: 'vercel',
    title: 'Vercel',
    url: 'https://vercel.com',
    category: 'dev',
    keywords: ['部署', '前端', '托管', 'nextjs', 'cloud'],
  },
  {
    id: 'juejin',
    title: '掘金',
    url: 'https://juejin.cn',
    category: 'dev',
    keywords: ['稀土掘金', '社区', '技术', '前端', '后端', '开发'],
  },
  {
    id: 'docker-hub',
    title: 'Docker Hub',
    url: 'https://hub.docker.com',
    category: 'dev',
    keywords: ['容器', '镜像', 'devops', 'docker', '运维'],
  },

  // 设计 (7)
  {
    id: 'figma',
    title: 'Figma',
    url: 'https://figma.com',
    category: 'design',
    keywords: ['ui', 'ux', '原型', '设计', '协作'],
  },
  {
    id: 'dribbble',
    title: 'Dribbble',
    url: 'https://dribbble.com',
    category: 'design',
    keywords: ['灵感', 'ui', '作品集', '设计', '插画'],
  },
  {
    id: 'behance',
    title: 'Behance',
    url: 'https://behance.net',
    category: 'design',
    keywords: ['adobe', '作品集', '视觉', '设计', '灵感'],
  },
  {
    id: 'unsplash',
    title: 'Unsplash',
    url: 'https://unsplash.com',
    category: 'design',
    keywords: ['图库', '壁纸', '摄影', '免费图片', '素材'],
  },
  {
    id: 'iconfont',
    title: 'Iconfont',
    url: 'https://iconfont.cn',
    category: 'design',
    keywords: ['图标', '矢量', 'svg', '阿里', 'icon'],
  },
  {
    id: 'js-design',
    title: '即时设计',
    url: 'https://js.design',
    category: 'design',
    keywords: ['ui', '原型', '协作', '设计', '矢量'],
  },
  {
    id: 'canva',
    title: 'Canva',
    url: 'https://canva.com',
    category: 'design',
    keywords: ['可画', '海报', '排版', '平面设计', '模板'],
  },

  // 效率工具 (7)
  {
    id: 'notion',
    title: 'Notion',
    url: 'https://notion.so',
    category: 'productivity',
    keywords: ['笔记', '知识库', '文档', '协作', '效率'],
  },
  {
    id: 'feishu',
    title: '飞书',
    url: 'https://feishu.cn',
    category: 'productivity',
    keywords: ['lark', '文档', '办公', '协作', '效率'],
  },
  {
    id: 'yuque',
    title: '语雀',
    url: 'https://yuque.com',
    category: 'productivity',
    keywords: ['笔记', '知识库', '文档', '写作', '效率'],
  },
  {
    id: 'linear',
    title: 'Linear',
    url: 'https://linear.app',
    category: 'productivity',
    keywords: ['项目管理', '任务', 'issue', '敏捷', '效率'],
  },
  {
    id: 'deepl',
    title: 'DeepL',
    url: 'https://deepl.com',
    category: 'productivity',
    keywords: ['翻译', '英文', '语言', 'translate', '词典'],
  },
  {
    id: 'excalidraw',
    title: 'Excalidraw',
    url: 'https://excalidraw.com',
    category: 'productivity',
    keywords: ['白板', '流程图', '手绘', '架构图', '画图'],
  },
  {
    id: 'dida365',
    title: '滴答清单',
    url: 'https://dida365.com',
    category: 'productivity',
    keywords: ['ticktick', '待办', 'todo', '日程', '番茄钟'],
  },
] as const;

/**
 * Normalize a shortcut URL for duplicate detection across pages and folders.
 * Ignores scheme differences, leading `www.` prefixes, trailing slashes, and hashes.
 */
export function normalizeSiteUrlForDedup(rawUrl?: string): string | null {
  const trimmed = rawUrl?.trim();
  if (!trimmed) return null;

  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }

    const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
    if (!host) return null;

    const port = parsed.port ? `:${parsed.port}` : '';
    const pathname = parsed.pathname.replace(/\/+$/, '');
    const search = parsed.search || '';
    return `${host}${port}${pathname}${search}`;
  } catch {
    return null;
  }
}

/**
 * Extract a concise hostname without leading `www.` for directory cards and search matching.
 */
export function getSiteHostname(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./i, '');
  } catch {
    return url;
  }
}

/**
 * Collect normalized URLs of shortcuts currently inside a specific destination
 * (`page:<index>` top-level grid shortcuts, or `folder:<id>` nested folder items).
 */
export function collectDestinationShortcutUrls(
  pages: readonly (readonly LayoutItem[])[],
  destination: string,
): Set<string> {
  const urls = new Set<string>();

  if (destination.startsWith('folder:')) {
    const folderId = destination.slice('folder:'.length);
    if (!folderId) return urls;

    for (const page of pages) {
      const folder = page.find((item) => item.type === 'folder' && item.i === folderId);
      if (folder && Array.isArray(folder.data?.items)) {
        for (const folderItem of folder.data.items) {
          const normalized = normalizeSiteUrlForDedup(folderItem.url);
          if (normalized) {
            urls.add(normalized);
          }
        }
        break;
      }
    }
    return urls;
  }

  if (destination.startsWith('page:')) {
    const pageIndex = Number.parseInt(destination.slice('page:'.length), 10);
    if (!Number.isFinite(pageIndex) || pageIndex < 0 || pageIndex >= pages.length) {
      return urls;
    }

    for (const item of pages[pageIndex]) {
      if (item.type === 'shortcut') {
        const normalized = normalizeSiteUrlForDedup(item.data?.url);
        if (normalized) {
          urls.add(normalized);
        }
      }
    }
    return urls;
  }

  return urls;
}

/**
 * Collect normalized URLs of all existing shortcuts across every page and nested folder.
 */
export function collectExistingShortcutUrls(pages: readonly (readonly LayoutItem[])[]): Set<string> {
  const urls = new Set<string>();

  for (const page of pages) {
    for (const item of page) {
      if (item.type === 'shortcut') {
        const normalized = normalizeSiteUrlForDedup(item.data?.url);
        if (normalized) {
          urls.add(normalized);
        }
      } else if (item.type === 'folder' && Array.isArray(item.data?.items)) {
        for (const folderItem of item.data.items) {
          const normalized = normalizeSiteUrlForDedup(folderItem.url);
          if (normalized) {
            urls.add(normalized);
          }
        }
      }
    }
  }

  return urls;
}

/**
 * Filter curated sites by category pill and case-insensitive search query
 * matching title, hostname, URL, or keywords.
 */
export function filterCuratedSites(
  sites: readonly CuratedSite[],
  category: CuratedSiteFilterId,
  query: string,
): CuratedSite[] {
  const normalizedQuery = query.trim().toLowerCase();

  return sites.filter((site) => {
    if (category !== 'all' && site.category !== category) {
      return false;
    }

    if (!normalizedQuery) {
      return true;
    }

    const hostname = getSiteHostname(site.url).toLowerCase();
    return (
      site.title.toLowerCase().includes(normalizedQuery) ||
      hostname.includes(normalizedQuery) ||
      site.url.toLowerCase().includes(normalizedQuery) ||
      site.keywords.some((keyword) => keyword.toLowerCase().includes(normalizedQuery))
    );
  });
}
