export type SearchEngineId = 'google' | 'bing' | 'baidu' | 'duckduckgo' | 'custom';

export interface CustomSearchEngine {
  id: string;
  name: string;
  keyword: string;
  template: string;
}

export interface SearchEngineOption {
  id: SearchEngineId;
  label: string;
  template?: string;
}

export interface SearchConfigLike {
  searchEngine: SearchEngineId;
  customSearchTemplate?: string;
  customSearchEngines?: readonly CustomSearchEngine[];
}

export interface BuiltinSearchPrefix {
  keyword: string;
  engine: Exclude<SearchEngineId, 'custom'>;
  label: string;
}

export interface ResolvedSearchPrefix {
  keyword: string;
  rawPrefix: string;
  query: string;
  isCustom: boolean;
  engine: SearchEngineId;
  label: string;
  template: string;
  customEngineId?: string;
}

export const DEFAULT_CUSTOM_SEARCH_TEMPLATE = 'https://www.google.com/search?q=%s';
/** DESIGN §10.5: at most this many suggestions, each request capped at 1500 ms. */
export const SUGGESTION_LIMIT = 8;
export const SUGGESTION_TIMEOUT_MS = 1500;

export const CUSTOM_SEARCH_KEYWORD_PATTERN = /^[a-z0-9_-]{1,20}$/;

export const BUILTIN_SEARCH_PREFIXES: readonly BuiltinSearchPrefix[] = [
  { keyword: 'g', engine: 'google', label: 'Google' },
  { keyword: 'b', engine: 'bing', label: 'Bing' },
  { keyword: 'bd', engine: 'baidu', label: 'Baidu' },
  { keyword: 'ddg', engine: 'duckduckgo', label: 'DuckDuckGo' },
];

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

export function normalizeSearchKeyword(keyword: string): string {
  return keyword.trim().toLowerCase();
}

export function isValidSearchKeyword(keyword: string): boolean {
  return CUSTOM_SEARCH_KEYWORD_PATTERN.test(normalizeSearchKeyword(keyword));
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

export function parseSearchPrefix(
  rawInput: string,
  customEngines: readonly CustomSearchEngine[] = [],
): ResolvedSearchPrefix | null {
  const match = /^(\s*!?([^\s]+)\s+)(.*)$/s.exec(rawInput);
  if (!match) return null;

  const [, rawPrefix, rawToken, rest] = match;
  const keyword = normalizeSearchKeyword(rawToken);
  if (!keyword) return null;

  for (const engine of customEngines) {
    if (normalizeSearchKeyword(engine.keyword) !== keyword) continue;
    const template = engine.template.trim();
    if (!isValidCustomSearchTemplate(template)) continue;

    return {
      keyword,
      rawPrefix,
      query: rest.trim(),
      isCustom: true,
      engine: 'custom',
      label: engine.name.trim() || keyword,
      template,
      customEngineId: engine.id,
    };
  }

  const builtin = BUILTIN_SEARCH_PREFIXES.find((entry) => entry.keyword === keyword);
  if (builtin) {
    return {
      keyword,
      rawPrefix,
      query: rest.trim(),
      isCustom: false,
      engine: builtin.engine,
      label: builtin.label,
      template: PRESET_TEMPLATE_MAP[builtin.engine],
    };
  }

  return null;
}

/** DESIGN §10.5: a dotted domain or an explicit http(s) scheme counts as a URL; `localhost:3000` does not. */
const DOMAIN_PATTERN = /^[\w-]+(\.[\w-]+)+(:\d+)?(\/\S*)?$/;

export function isLikelyUrl(input: string): boolean {
  const value = input.trim();
  if (!value) return false;
  if (/^https?:\/\//i.test(value)) return true;
  return DOMAIN_PATTERN.test(value);
}

export function normalizeUrl(input: string): string {
  const value = input.trim();
  return /^https?:\/\//i.test(value) ? value : `https://${value}`;
}

export function buildSearchUrl(config: SearchConfigLike, query: string): string | null {
  const prefixMatch = parseSearchPrefix(query, config.customSearchEngines);
  if (prefixMatch) {
    if (!prefixMatch.query) return null;
    return prefixMatch.template.replaceAll('%s', encodeURIComponent(prefixMatch.query));
  }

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

export type SuggestionSourceId = 'google' | 'baidu' | 'duckduckgo';

export interface SuggestionSource {
  id: SuggestionSourceId;
  buildUrl: (query: string) => string;
}

export const SUGGESTION_SOURCES: Record<SuggestionSourceId, SuggestionSource> = {
  google: {
    id: 'google',
    buildUrl: (query) =>
      `https://suggestqueries.google.com/complete/search?client=firefox&q=${encodeURIComponent(query)}`,
  },
  baidu: {
    id: 'baidu',
    buildUrl: (query) =>
      `https://suggestion.baidu.com/su?wd=${encodeURIComponent(query)}&action=opensearch&ie=utf-8`,
  },
  duckduckgo: {
    id: 'duckduckgo',
    buildUrl: (query) => `https://duckduckgo.com/ac/?q=${encodeURIComponent(query)}&type=list`,
  },
};

/** DESIGN §10.5: per-engine sources, tried in order; `custom` never suggests. */
export const suggestionProviders: Record<SearchEngineId, SuggestionSourceId[]> = {
  google: ['google', 'baidu'],
  bing: ['baidu'],
  baidu: ['baidu'],
  duckduckgo: ['duckduckgo'],
  custom: [],
};

const toStringList = (items: unknown): string[] =>
  Array.isArray(items) ? items.filter((item): item is string => typeof item === 'string') : [];

/**
 * Google/Baidu return `["query", ["s1", ...]]`; DuckDuckGo returns OpenSearch
 * `["query", ["s1", ...]]` with `&type=list` and legacy `[{ phrase }]` without it.
 * Baidu occasionally wraps the payload in JSONP / an unquoted-key object, so the
 * `s:[...]` array is extracted as a fallback.
 */
export function parseSuggestionPayload(source: SuggestionSourceId, body: string): string[] {
  const text = body.trim();
  if (!text) return [];

  try {
    const payload: unknown = JSON.parse(text);
    if (source === 'duckduckgo') {
      if (Array.isArray(payload)) {
        const openSearchList = toStringList(payload[1]);
        if (openSearchList.length > 0) return openSearchList;

        const phrases = payload
          .map((item) =>
            item && typeof item === 'object' && typeof (item as { phrase?: unknown }).phrase === 'string'
              ? (item as { phrase: string }).phrase
              : '',
          )
          .filter(Boolean);
        if (phrases.length > 0) return phrases;
      }
    } else if (Array.isArray(payload)) {
      const list = toStringList(payload[1]);
      if (list.length > 0) return list;
    }
  } catch {
    // Fall through to the JSONP fallback below.
  }

  const arrayStart = text.search(/\bs\s*:\s*\[/);
  const open = arrayStart >= 0 ? text.indexOf('[', arrayStart) : -1;
  const close = text.lastIndexOf(']');
  if (open >= 0 && close > open) {
    try {
      return toStringList(JSON.parse(text.slice(open, close + 1)));
    } catch {
      return [];
    }
  }

  return [];
}
