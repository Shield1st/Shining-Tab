import { describe, expect, it } from 'vitest';
import type { LayoutItem } from '../store/layoutStore';
import {
  CURATED_SITES,
  CURATED_SITE_CATEGORIES,
  CURATED_SITE_FILTER_OPTIONS,
  collectDestinationShortcutUrls,
  collectExistingShortcutUrls,
  filterCuratedSites,
  getSiteHostname,
  normalizeSiteUrlForDedup,
} from './curatedSites';

describe('curatedSites catalog', () => {
  it('defines the 4 required Simplified Chinese categories with 6 to 8 sites each (24 to 32 total)', () => {
    expect(CURATED_SITE_CATEGORIES.map((c) => c.label)).toEqual(['AI', '开发', '设计', '效率工具']);
    expect(CURATED_SITE_FILTER_OPTIONS.map((c) => c.label)).toEqual([
      '全部',
      'AI',
      '开发',
      '设计',
      '效率工具',
    ]);

    expect(CURATED_SITES.length).toBeGreaterThanOrEqual(24);
    expect(CURATED_SITES.length).toBeLessThanOrEqual(32);

    for (const category of CURATED_SITE_CATEGORIES) {
      const count = CURATED_SITES.filter((site) => site.category === category.id).length;
      expect(count).toBeGreaterThanOrEqual(6);
      expect(count).toBeLessThanOrEqual(8);
    }
  });

  it('uses unique IDs, unique normalized origins, and clean canonical HTTPS URLs with no query params', () => {
    const ids = new Set<string>();
    const normalizedUrls = new Set<string>();

    for (const site of CURATED_SITES) {
      expect(ids.has(site.id)).toBe(false);
      ids.add(site.id);

      const parsed = new URL(site.url);
      expect(parsed.protocol).toBe('https:');
      expect(parsed.search).toBe('');
      expect(parsed.hash).toBe('');
      expect(parsed.pathname).toBe('/');
      expect(site.title.trim().length).toBeGreaterThan(0);
      expect(site.keywords.length).toBeGreaterThan(0);

      const normalized = normalizeSiteUrlForDedup(site.url);
      expect(normalized).not.toBeNull();
      expect(normalizedUrls.has(normalized!)).toBe(false);
      normalizedUrls.add(normalized!);
    }
  });
});

describe('normalizeSiteUrlForDedup', () => {
  it('normalizes scheme, case, www prefix, trailing slashes, and hashes', () => {
    expect(normalizeSiteUrlForDedup('https://github.com')).toBe('github.com');
    expect(normalizeSiteUrlForDedup('https://www.github.com/')).toBe('github.com');
    expect(normalizeSiteUrlForDedup('http://WWW.GitHub.com///#readme')).toBe('github.com');
    expect(normalizeSiteUrlForDedup('github.com/')).toBe('github.com');
    expect(normalizeSiteUrlForDedup('https://www.figma.com/files/')).toBe('figma.com/files');
    expect(normalizeSiteUrlForDedup('http://localhost:3000/')).toBe('localhost:3000');
  });

  it('returns null for empty or non-http(s) URLs', () => {
    expect(normalizeSiteUrlForDedup('')).toBeNull();
    expect(normalizeSiteUrlForDedup('   ')).toBeNull();
    expect(normalizeSiteUrlForDedup(undefined)).toBeNull();
    expect(normalizeSiteUrlForDedup('javascript:alert(1)')).toBeNull();
  });
});

describe('collectExistingShortcutUrls', () => {
  it('collects normalized URLs across multiple pages and nested folder items', () => {
    const pages: LayoutItem[][] = [
      [
        { i: 'clock', x: 2, y: 0, w: 2, h: 2, type: 'clock', pinned: true },
        {
          i: 'sc-1',
          x: 0,
          y: 2,
          w: 1,
          h: 1,
          type: 'shortcut',
          data: { title: 'GitHub', url: 'https://www.github.com/' },
        },
        {
          i: 'folder-1',
          x: 1,
          y: 2,
          w: 1,
          h: 1,
          type: 'folder',
          data: {
            title: '设计',
            items: [
              { id: 'f1', title: 'Figma', url: 'http://www.figma.com///' },
              { id: 'f2', title: 'Broken', url: '' },
            ],
          },
        },
      ],
      [
        {
          i: 'sc-2',
          x: 0,
          y: 0,
          w: 1,
          h: 1,
          type: 'shortcut',
          data: { title: 'ChatGPT', url: 'https://chatgpt.com/' },
        },
      ],
    ];

    const existing = collectExistingShortcutUrls(pages);
    expect(existing.has('github.com')).toBe(true);
    expect(existing.has('figma.com')).toBe(true);
    expect(existing.has('chatgpt.com')).toBe(true);
    expect(existing.has('claude.ai')).toBe(false);
    expect(existing.size).toBe(3);
  });
});

describe('collectDestinationShortcutUrls', () => {
  const pages: LayoutItem[][] = [
    [
      { i: 'clock', x: 2, y: 0, w: 2, h: 2, type: 'clock', pinned: true },
      {
        i: 'sc-1',
        x: 0,
        y: 2,
        w: 1,
        h: 1,
        type: 'shortcut',
        data: { title: 'GitHub', url: 'https://www.github.com/' },
      },
      {
        i: 'folder-1',
        x: 1,
        y: 2,
        w: 1,
        h: 1,
        type: 'folder',
        data: {
          title: '设计',
          items: [
            { id: 'f1', title: 'Figma', url: 'http://www.figma.com///' },
            { id: 'f2', title: 'Broken', url: '' },
          ],
        },
      },
    ],
    [
      {
        i: 'sc-2',
        x: 0,
        y: 0,
        w: 1,
        h: 1,
        type: 'shortcut',
        data: { title: 'ChatGPT', url: 'https://chatgpt.com/' },
      },
      {
        i: 'folder-2',
        x: 1,
        y: 0,
        w: 1,
        h: 1,
        type: 'folder',
        data: {
          title: '研发',
          items: [{ id: 'f3', title: 'Linear', url: 'https://linear.app/' }],
        },
      },
    ],
  ];

  it('collects only top-level shortcuts for page destinations', () => {
    const page0 = collectDestinationShortcutUrls(pages, 'page:0');
    expect(Array.from(page0)).toEqual(['github.com']);

    const page1 = collectDestinationShortcutUrls(pages, 'page:1');
    expect(Array.from(page1)).toEqual(['chatgpt.com']);
  });

  it('collects only nested shortcuts for folder destinations across any page', () => {
    const folder1 = collectDestinationShortcutUrls(pages, 'folder:folder-1');
    expect(Array.from(folder1)).toEqual(['figma.com']);

    const folder2 = collectDestinationShortcutUrls(pages, 'folder:folder-2');
    expect(Array.from(folder2)).toEqual(['linear.app']);
  });

  it('returns an empty set for missing or invalid destinations', () => {
    expect(collectDestinationShortcutUrls(pages, 'folder:missing').size).toBe(0);
    expect(collectDestinationShortcutUrls(pages, 'folder:').size).toBe(0);
    expect(collectDestinationShortcutUrls(pages, 'page:99').size).toBe(0);
    expect(collectDestinationShortcutUrls(pages, 'page:-1').size).toBe(0);
    expect(collectDestinationShortcutUrls(pages, 'invalid').size).toBe(0);
  });
});

describe('filterCuratedSites', () => {
  it('filters by category pill', () => {
    const aiSites = filterCuratedSites(CURATED_SITES, 'ai', '');
    expect(aiSites.length).toBeGreaterThanOrEqual(6);
    expect(aiSites.every((site) => site.category === 'ai')).toBe(true);

    const allSites = filterCuratedSites(CURATED_SITES, 'all', '');
    expect(allSites).toHaveLength(CURATED_SITES.length);
  });

  it('matches case-insensitively by title, hostname, and Chinese/English keywords', () => {
    expect(filterCuratedSites(CURATED_SITES, 'all', 'GITHUB').map((s) => s.id)).toContain('github');
    expect(filterCuratedSites(CURATED_SITES, 'all', 'mozilla.org').map((s) => s.id)).toContain('mdn');
    expect(filterCuratedSites(CURATED_SITES, 'all', '白板').map((s) => s.id)).toContain('excalidraw');
    expect(filterCuratedSites(CURATED_SITES, 'all', '翻译').map((s) => s.id)).toContain('deepl');
    expect(filterCuratedSites(CURATED_SITES, 'design', '原型').map((s) => s.id)).toContain('figma');
    expect(filterCuratedSites(CURATED_SITES, 'ai', 'figma')).toHaveLength(0);
  });

  it('extracts clean hostnames', () => {
    expect(getSiteHostname('https://www.github.com')).toBe('github.com');
    expect(getSiteHostname('https://developer.mozilla.org')).toBe('developer.mozilla.org');
  });
});
