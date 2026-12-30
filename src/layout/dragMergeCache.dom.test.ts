// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { LayoutItem } from '../store/layoutStore';
import {
  captureMergeTargetCache,
  findMergeTargetIdFromCache,
  resolveMergePreviewTargetIdFromCache,
} from './dragMergeCache';

function makeDomRect(left: number, top: number, width: number, height: number): DOMRect {
  return {
    left,
    top,
    right: left + width,
    bottom: top + height,
    width,
    height,
    x: left,
    y: top,
    toJSON: () => ({}),
  };
}

describe('dragMergeCache', () => {
  afterEach(() => {
    document.body.innerHTML = '';
    vi.restoreAllMocks();
  });

  it('captures drop target and merge anchor rects once and hit-tests without DOM reads', () => {
    const targetA = document.createElement('div');
    targetA.dataset.shortcutDropTarget = 'sc-1';
    const anchorA = document.createElement('div');
    anchorA.dataset.shortcutMergeAnchor = 'true';
    targetA.appendChild(anchorA);

    const targetB = document.createElement('div');
    targetB.dataset.shortcutDropTarget = 'sc-2';

    const dropRectSpyA = vi
      .spyOn(targetA, 'getBoundingClientRect')
      .mockReturnValue(makeDomRect(100, 100, 80, 80));
    const anchorRectSpyA = vi
      .spyOn(anchorA, 'getBoundingClientRect')
      .mockReturnValue(makeDomRect(112, 108, 56, 56));
    const dropRectSpyB = vi
      .spyOn(targetB, 'getBoundingClientRect')
      .mockReturnValue(makeDomRect(260, 100, 80, 80));

    document.body.append(targetA, targetB);

    const cache = captureMergeTargetCache();

    expect(dropRectSpyA).toHaveBeenCalledTimes(1);
    expect(anchorRectSpyA).toHaveBeenCalledTimes(1);
    expect(dropRectSpyB).toHaveBeenCalledTimes(1);
    expect(cache.byId.get('sc-1')?.overlayRect).toEqual({
      left: 112,
      top: 108,
      width: 56,
      height: 56,
      centerX: 140,
      centerY: 136,
    });
    expect(cache.byId.get('sc-2')?.overlayRect).toEqual({
      left: 260,
      top: 100,
      width: 80,
      height: 80,
      centerX: 300,
      centerY: 140,
    });

    const queryAllSpy = vi.spyOn(document, 'querySelectorAll');
    const querySpy = vi.spyOn(document, 'querySelector');

    // Inside sc-2 merge zone (center is 300, 140; radius = 40 + 18 = 58)
    expect(findMergeTargetIdFromCache(cache, 300, 140, 'sc-1', null)).toBe('sc-2');

    // Sticky zone keeps sc-2 active past standard MERGE_ZONE_PADDING (40 + 18 = 58)
    // but within MERGE_ZONE_STICKY_PADDING (40 + 30 = 70 * 1.05 = 73.5)
    expect(findMergeTargetIdFromCache(cache, 365, 140, 'sc-1', 'sc-2')).toBe('sc-2');
    expect(findMergeTargetIdFromCache(cache, 365, 140, 'sc-1', null)).toBeNull();

    expect(queryAllSpy).not.toHaveBeenCalled();
    expect(querySpy).not.toHaveBeenCalled();
    expect(dropRectSpyA).toHaveBeenCalledTimes(1);
    expect(dropRectSpyB).toHaveBeenCalledTimes(1);
  });

  it('rejects pinned/unpinned merge mismatches using cached rects', () => {
    const targetB = document.createElement('div');
    targetB.dataset.shortcutDropTarget = 'sc-2';
    vi.spyOn(targetB, 'getBoundingClientRect').mockReturnValue(makeDomRect(200, 100, 80, 80));
    document.body.appendChild(targetB);

    const cache = captureMergeTargetCache();
    const layout: LayoutItem[] = [
      { i: 'sc-1', x: 0, y: 0, w: 1, h: 1, type: 'shortcut', pinned: false },
      { i: 'sc-2', x: 2, y: 0, w: 1, h: 1, type: 'shortcut', pinned: true },
    ];

    expect(resolveMergePreviewTargetIdFromCache(layout, cache, 'sc-1', 240, 140, null)).toBeNull();
  });
});
