// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { parseSuggestionPayload } from '../../utils/searchEngine';
import { createSuggestionGate } from './useSuggestions';

describe('suggestions', () => {
  it('SE-04 only the latest request may publish results', () => {
    const gate = createSuggestionGate();
    const slowRequest = gate.next();
    const fastRequest = gate.next();

    expect(gate.isCurrent(slowRequest)).toBe(false);
    expect(gate.isCurrent(fastRequest)).toBe(true);
    expect(gate.isCurrent(999)).toBe(false);
  });

  it('SE-04 parses the Baidu/Google opensearch arrays', () => {
    expect(parseSuggestionPayload('baidu', '["re",["react","redis","recoil"]]')).toEqual([
      'react',
      'redis',
      'recoil',
    ]);
    expect(parseSuggestionPayload('google', '["re",["react","redux"]]')).toEqual([
      'react',
      'redux',
    ]);
    expect(parseSuggestionPayload('duckduckgo', '[{"phrase":"react"},{"phrase":"redux"}]')).toEqual([
      'react',
      'redux',
    ]);
  });

  it('SE-04 falls back to the JSONP s-array shape', () => {
    expect(
      parseSuggestionPayload('baidu', 'window.baidu.sug({q:"re",p:false,s:["react","redis"]})'),
    ).toEqual(['react', 'redis']);
    expect(parseSuggestionPayload('baidu', '{q:"re",s:["react"]}')).toEqual(['react']);
    expect(parseSuggestionPayload('baidu', 'not json')).toEqual([]);
  });
});
