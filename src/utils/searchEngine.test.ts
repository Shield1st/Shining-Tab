import { describe, expect, it } from 'vitest';
import { isLikelyUrl, normalizeUrl } from './searchEngine';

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
