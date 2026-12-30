import { describe, expect, it } from 'vitest';
import {
  buildSearchUrl,
  isLikelyUrl,
  isValidCustomSearchTemplate,
  isValidSearchKeyword,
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
});

describe('searchEngine inline prefix parsing and URL building', () => {
  it('matches built-in shorthands (g, b, bd, ddg) with or without leading !', () => {
    expect(parseSearchPrefix('g react hooks')).toMatchObject({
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
    expect(parseSearchPrefix('BD 前端')).toMatchObject({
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

  it('requires whitespace after the prefix and returns null for plain words or exact URLs', () => {
    expect(parseSearchPrefix('g')).toBeNull();
    expect(parseSearchPrefix('github.com', SAMPLE_CUSTOM_ENGINES)).toBeNull();
    expect(parseSearchPrefix('https://example.com', SAMPLE_CUSTOM_ENGINES)).toBeNull();
    expect(parseSearchPrefix('unknown query', SAMPLE_CUSTOM_ENGINES)).toBeNull();
    expect(parseSearchPrefix('gh ', SAMPLE_CUSTOM_ENGINES)).toMatchObject({
      keyword: 'gh',
      label: 'GitHub',
      query: '',
      isCustom: true,
    });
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

    const parsed = parseSearchPrefix('g react', overridingEngines);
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
        'g react',
      ),
    ).toBe('https://github.com/search?q=react');
  });

  it('builds URLs with stripped queries and returns null for prefix-only inputs', () => {
    const config = {
      searchEngine: 'google' as const,
      customSearchEngines: SAMPLE_CUSTOM_ENGINES,
    };

    expect(buildSearchUrl(config, '!b hello world')).toBe(
      'https://www.bing.com/search?q=hello%20world',
    );
    expect(buildSearchUrl(config, 'bili 教程')).toBe(
      'https://search.bilibili.com/all?keyword=%E6%95%99%E7%A8%8B',
    );
    expect(buildSearchUrl(config, 'gh   ')).toBeNull();
    expect(buildSearchUrl(config, 'normal query')).toBe(
      'https://www.google.com/search?q=normal%20query',
    );
  });
});
