import { describe, expect, it } from 'vitest';
import {
  POPULAR_CUSTOM_SEARCH_PRESETS,
  buildSearchUrl,
  getActiveSearchEngineLabel,
  isLikelyUrl,
  isValidCustomSearchTemplate,
  isValidSearchKeyword,
  matchSearchPrefixToken,
  normalizeSearchKeyword,
  normalizeUrl,
  parseSearchPrefix,
  type CustomSearchEngine,
} from './searchEngine';

const SAMPLE_CUSTOM_ENGINES: CustomSearchEngine[] = [
  {
    id: 'gh',
    name: 'GitHub',
    keyword: 'gh',
    template: 'https://github.com/search?q=%s',
  },
  {
    id: 'bili',
    name: 'Bilibili',
    keyword: 'bili',
    template: 'https://search.bilibili.com/all?keyword=%s',
  },
];

describe('searchEngine URL handling', () => {
  it('SE-02 treats dotted domains as URLs and adds https', () => {
    expect(isLikelyUrl('github.com')).toBe(true);
    expect(isLikelyUrl('example.com/path?q=1')).toBe(true);
    expect(normalizeUrl('github.com')).toBe('https://github.com');
    expect(normalizeUrl('  github.com  ')).toBe('https://github.com');
  });

  it('SE-02 keeps explicit http(s) URLs and rejects non-domains', () => {
    expect(isLikelyUrl('https://example.com')).toBe(true);
    expect(normalizeUrl('https://example.com/a')).toBe('https://example.com/a');
    expect(normalizeUrl('http://example.com')).toBe('http://example.com');
    expect(isLikelyUrl('hello world')).toBe(false);
    expect(isLikelyUrl('localhost:3000')).toBe(false);
    expect(isLikelyUrl('re')).toBe(false);
  });
});

describe('searchEngine template and keyword validation', () => {
  it('accepts http/https templates containing %s and blocks XSS or malformed URLs', () => {
    expect(isValidCustomSearchTemplate('https://github.com/search?q=%s')).toBe(true);
    expect(isValidCustomSearchTemplate('http://localhost:8080/search?q=%s')).toBe(true);
    expect(isValidCustomSearchTemplate('javascript:alert(%s)')).toBe(false);
    expect(isValidCustomSearchTemplate('data:text/html,%s')).toBe(false);
    expect(isValidCustomSearchTemplate('https://github.com/search?q=test')).toBe(false);
    expect(isValidCustomSearchTemplate('not a url %s')).toBe(false);
    expect(isValidCustomSearchTemplate('')).toBe(false);
  });

  it('validates and normalizes short custom keywords without spaces', () => {
    expect(normalizeSearchKeyword('  GH  ')).toBe('gh');
    expect(isValidSearchKeyword('gh')).toBe(true);
    expect(isValidSearchKeyword('my-docs_2')).toBe(true);
    expect(isValidSearchKeyword('')).toBe(false);
    expect(isValidSearchKeyword('has space')).toBe(false);
    expect(isValidSearchKeyword('!gh')).toBe(false);
    expect(isValidSearchKeyword('a'.repeat(21))).toBe(false);
  });

  it('ensures all curated popular presets use valid https:// templates containing %s', () => {
    expect(POPULAR_CUSTOM_SEARCH_PRESETS.length).toBeGreaterThanOrEqual(5);
    for (const preset of POPULAR_CUSTOM_SEARCH_PRESETS) {
      expect(preset.name.trim().length).toBeGreaterThan(0);
      expect(isValidSearchKeyword(preset.keyword)).toBe(true);
      expect(isValidCustomSearchTemplate(preset.template)).toBe(true);
      expect(preset.template.startsWith('https://')).toBe(true);
    }
  });
});

describe('searchEngine explicit ! prefix parsing and URL building', () => {
  it('matches built-in shorthands (!g, !b, !bd, !ddg) only with an explicit leading !', () => {
    expect(parseSearchPrefix('!g react hooks')).toMatchObject({
      keyword: 'g',
      engine: 'google',
      label: 'Google',
      query: 'react hooks',
      isCustom: false,
    });
    expect(parseSearchPrefix('!b weather forecast')).toMatchObject({
      keyword: 'b',
      engine: 'bing',
      label: 'Bing',
      query: 'weather forecast',
      isCustom: false,
    });
    expect(parseSearchPrefix('!BD 前端')).toMatchObject({
      keyword: 'bd',
      engine: 'baidu',
      label: 'Baidu',
      query: '前端',
      isCustom: false,
    });
    expect(parseSearchPrefix('!ddg privacy')).toMatchObject({
      keyword: 'ddg',
      engine: 'duckduckgo',
      label: 'DuckDuckGo',
      query: 'privacy',
      isCustom: false,
    });
  });

  it('never matches bare words without ! so everyday queries like b test or g major are not hijacked', () => {
    expect(parseSearchPrefix('b test', SAMPLE_CUSTOM_ENGINES)).toBeNull();
    expect(parseSearchPrefix('g major chord', SAMPLE_CUSTOM_ENGINES)).toBeNull();
    expect(parseSearchPrefix('bd 前端', SAMPLE_CUSTOM_ENGINES)).toBeNull();
    expect(parseSearchPrefix('gh react', SAMPLE_CUSTOM_ENGINES)).toBeNull();
    expect(parseSearchPrefix('bili 教程', SAMPLE_CUSTOM_ENGINES)).toBeNull();

    const config = {
      searchEngine: 'google' as const,
      activeCustomEngineId: null,
      customSearchEngines: SAMPLE_CUSTOM_ENGINES,
    };
    expect(buildSearchUrl(config, 'b test')).toBe('https://www.google.com/search?q=b%20test');
    expect(buildSearchUrl(config, 'g major')).toBe('https://www.google.com/search?q=g%20major');
  });

  it('requires whitespace after the !prefix and matches standalone !keyword tokens for Tab activation', () => {
    expect(parseSearchPrefix('!g')).toBeNull();
    expect(parseSearchPrefix('github.com', SAMPLE_CUSTOM_ENGINES)).toBeNull();
    expect(parseSearchPrefix('https://example.com', SAMPLE_CUSTOM_ENGINES)).toBeNull();
    expect(parseSearchPrefix('!unknown query', SAMPLE_CUSTOM_ENGINES)).toBeNull();
    expect(parseSearchPrefix('!gh ', SAMPLE_CUSTOM_ENGINES)).toMatchObject({
      keyword: 'gh',
      label: 'GitHub',
      query: '',
      isCustom: true,
    });

    expect(matchSearchPrefixToken('!gh', SAMPLE_CUSTOM_ENGINES)).toMatchObject({
      keyword: 'gh',
      rawPrefix: '!gh ',
      label: 'GitHub',
      isCustom: true,
    });
    expect(matchSearchPrefixToken('!B', SAMPLE_CUSTOM_ENGINES)).toMatchObject({
      keyword: 'b',
      rawPrefix: '!b ',
      label: 'Bing',
      isCustom: false,
    });
    expect(matchSearchPrefixToken('gh', SAMPLE_CUSTOM_ENGINES)).toBeNull();
    expect(matchSearchPrefixToken('!gh react', SAMPLE_CUSTOM_ENGINES)).toBeNull();
  });

  it('prioritizes custom engine keywords over built-in shorthands when explicitly configured', () => {
    const overridingEngines: CustomSearchEngine[] = [
      {
        id: 'override-g',
        name: 'GitHub',
        keyword: 'g',
        template: 'https://github.com/search?q=%s',
      },
    ];

    const parsed = parseSearchPrefix('!g react', overridingEngines);
    expect(parsed).toMatchObject({
      keyword: 'g',
      isCustom: true,
      engine: 'custom',
      label: 'GitHub',
      query: 'react',
      template: 'https://github.com/search?q=%s',
    });

    expect(
      buildSearchUrl(
        { searchEngine: 'bing', customSearchEngines: overridingEngines },
        '!g react',
      ),
    ).toBe('https://github.com/search?q=react');
  });

  it('builds URLs with stripped queries, resolves custom default engines by activeCustomEngineId, and returns null for prefix-only inputs', () => {
    const config = {
      searchEngine: 'google' as const,
      activeCustomEngineId: null,
      customSearchEngines: SAMPLE_CUSTOM_ENGINES,
    };

    expect(buildSearchUrl(config, '!b hello world')).toBe(
      'https://www.bing.com/search?q=hello%20world',
    );
    expect(buildSearchUrl(config, '!bili 教程')).toBe(
      'https://search.bilibili.com/all?keyword=%E6%95%99%E7%A8%8B',
    );
    expect(buildSearchUrl(config, '!gh   ')).toBeNull();
    expect(buildSearchUrl(config, 'normal query')).toBe(
      'https://www.google.com/search?q=normal%20query',
    );

    const customDefaultConfig = {
      searchEngine: 'custom' as const,
      activeCustomEngineId: 'gh',
      customSearchEngines: SAMPLE_CUSTOM_ENGINES,
    };
    expect(getActiveSearchEngineLabel(customDefaultConfig)).toBe('GitHub');
    expect(buildSearchUrl(customDefaultConfig, 'zustand')).toBe(
      'https://github.com/search?q=zustand',
    );
    expect(buildSearchUrl(customDefaultConfig, '!b 天气')).toBe(
      'https://www.bing.com/search?q=%E5%A4%A9%E6%B0%94',
    );

    // Missing activeCustomEngineId with no legacy template returns null
    expect(
      buildSearchUrl(
        { searchEngine: 'custom', activeCustomEngineId: 'missing', customSearchEngines: SAMPLE_CUSTOM_ENGINES },
        'zustand',
      ),
    ).toBeNull();
  });
});
