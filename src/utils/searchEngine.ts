export type SearchEngineId = 'google' | 'bing' | 'baidu' | 'duckduckgo' | 'custom';

export interface SearchEngineOption {
  id: SearchEngineId;
  label: string;
  template?: string;
}

export interface SearchConfigLike {
  searchEngine: SearchEngineId;
  customSearchTemplate?: string;
}

export const DEFAULT_CUSTOM_SEARCH_TEMPLATE = 'https://www.google.com/search?q=%s';

export const SEARCH_ENGINE_OPTIONS: SearchEngineOption[] = [
  { id: 'google', label: 'Google', template: 'https://www.google.com/search?q=%s' },
  { id: 'bing', label: 'Bing', template: 'https://www.bing.com/search?q=%s' },
  { id: 'baidu', label: 'Baidu', template: 'https://www.baidu.com/s?wd=%s' },
  { id: 'duckduckgo', label: 'DuckDuckGo', template: 'https://duckduckgo.com/?q=%s' },
  { id: 'custom', label: '自定义' },
];

const PRESET_TEMPLATE_MAP: Record<Exclude<SearchEngineId, 'custom'>, string> = {
  google: 'https://www.google.com/search?q=%s',
  bing: 'https://www.bing.com/search?q=%s',
  baidu: 'https://www.baidu.com/s?wd=%s',
  duckduckgo: 'https://duckduckgo.com/?q=%s',
};

export function isSearchEngineId(value: string): value is SearchEngineId {
  return SEARCH_ENGINE_OPTIONS.some((option) => option.id === value);
}

export function isValidCustomSearchTemplate(template: string): boolean {
  const normalizedTemplate = template.trim();
  if (!normalizedTemplate.includes('%s')) {
    return false;
  }

  try {
    const parsedUrl = new URL(normalizedTemplate);
    return parsedUrl.protocol === 'http:' || parsedUrl.protocol === 'https:';
  } catch {
    return false;
  }
}

export function getSearchEngineLabel(engine: SearchEngineId): string {
  return SEARCH_ENGINE_OPTIONS.find((option) => option.id === engine)?.label ?? 'Google';
}

export function getSearchPlaceholder(config: SearchConfigLike): string {
  if (config.searchEngine === 'custom') {
    return isValidCustomSearchTemplate(config.customSearchTemplate ?? '')
      ? '使用自定义搜索...'
      : '先在设置中填写自定义搜索 URL';
  }

  return `Search with ${getSearchEngineLabel(config.searchEngine)}...`;
}

export function buildSearchUrl(config: SearchConfigLike, query: string): string | null {
  const trimmedQuery = query.trim();
  if (!trimmedQuery) return null;

  const encodedQuery = encodeURIComponent(trimmedQuery);

  if (config.searchEngine === 'custom') {
    const template = config.customSearchTemplate?.trim() ?? '';
    if (!isValidCustomSearchTemplate(template)) {
      return null;
    }

    return template.replaceAll('%s', encodedQuery);
  }

  return PRESET_TEMPLATE_MAP[config.searchEngine].replace('%s', encodedQuery);
}
