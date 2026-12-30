// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { LayoutItem } from '../store/layoutStore';
import {
  MERGE_ZONE_PADDING,
  MERGE_ZONE_STICKY_PADDING,
  areMergePreviewRectsEqual,
  buildMergePreviewPayload,
  findMergeTargetId,
  getMergeTargetOverlayRect,
  getMergeTargetScore,
  resolveMergePreviewTargetId,
  toFolderShortcutItem,
} from './gridMergeHelpers';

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

function createDropTarget(
  id: string,
  rect: DOMRect,
  anchorRect?: DOMRect,
): HTMLElement {
  const el = document.createElement('div');
  el.dataset.shortcutDropTarget = id;
  vi.spyOn(el, 'getBoundingClientRect').mockReturnValue(rect);

  if (anchorRect) {
    const anchor = document.createElement('div');
    anchor.dataset.shortcutMergeAnchor = 'true';
    vi.spyOn(anchor, 'getBoundingClientRect').mockReturnValue(anchorRect);
    el.appendChild(anchor);
  }

  document.body.appendChild(el);
  return el;
}

describe('gridMergeHelpers', () => {
  afterEach(() => {
    document.body.innerHTML = '';
    vi.restoreAllMocks();
  });

  describe('getMergeTargetScore', () => {
    it('computes elliptical normalized distance and rejects points beyond 1.05', () => {
      // Rectangular element: center (160, 130), half-width 60, half-height 30
      const el = createDropTarget('sc-1', makeDomRect(100, 100, 120, 60));

      expect(getMergeTargetScore(el, 160, 130, 0)).toBe(0);

      // With padding = 20: radiusX = 80, radiusY = 50
      // Offset (40, 30) -> hypot(40/80, 30/50) = hypot(0.5, 0.6)
      const score = getMergeTargetScore(el, 200, 160, 20);
      expect(score).toBeCloseTo(Math.hypot(0.5, 0.6), 6);

      // Same 55px offset: within horizontal radius (55/80 = 0.6875 <= 1.05),
      // but beyond vertical radius (55/50 = 1.1 > 1.05) -> elliptical rejection
      expect(getMergeTargetScore(el, 215, 130, 20)).toBeCloseTo(55 / 80, 6);
      expect(getMergeTargetScore(el, 160, 185, 20)).toBeNull();
    });

    it('returns null when effective radii are non-positive', () => {
      const zeroEl = createDropTarget('zero', makeDomRect(10, 10, 0, 0));
      expect(getMergeTargetScore(zeroEl, 10, 10, 0)).toBeNull();
    });
  });

  describe('findMergeTargetId', () => {
    it('selects the closest target and excludes the dragged item itself', () => {
      createDropTarget('sc-dragged', makeDomRect(100, 100, 80, 80)); // center (140, 140)
      createDropTarget('sc-near', makeDomRect(150, 100, 80, 80)); // center (190, 140)
      createDropTarget('sc-far', makeDomRect(200, 100, 80, 80)); // center (240, 140)

      // Pointer at center of sc-dragged (140, 140): must exclude sc-dragged and pick sc-near
      expect(findMergeTargetId(140, 140, 'sc-dragged', null)).toBe('sc-near');

      // Pointer at (225, 140): closer to sc-far (15px away) than sc-near (35px away)
      expect(findMergeTargetId(225, 140, 'sc-dragged', null)).toBe('sc-far');
    });

    it('retains currentTargetId within 30px sticky merge padding and releases beyond it', () => {
      // center (240, 140), half-width 40
      // Standard radius: 40 + 18 = 58 -> max dx = 58 * 1.05 = 60.9
      // Sticky radius:   40 + 30 = 70 -> max dx = 70 * 1.05 = 73.5
      expect(MERGE_ZONE_PADDING).toBe(18);
      expect(MERGE_ZONE_STICKY_PADDING).toBe(30);

      createDropTarget('sc-target', makeDomRect(200, 100, 80, 80));

      // dx = 68: outside standard zone (68 > 60.9), inside sticky zone (68 <= 73.5)
      expect(findMergeTargetId(308, 140, 'sc-dragged', null)).toBeNull();
      expect(findMergeTargetId(308, 140, 'sc-dragged', 'sc-target')).toBe('sc-target');

      // dx = 75: beyond sticky zone (75 > 73.5) -> releases
      expect(findMergeTargetId(315, 140, 'sc-dragged', 'sc-target')).toBeNull();
    });
  });

  describe('getMergeTargetOverlayRect & areMergePreviewRectsEqual', () => {
    it('prefers merge anchor rect when present and falls back to drop target rect', () => {
      createDropTarget(
        'sc-anchored',
        makeDomRect(100, 100, 80, 96),
        makeDomRect(112, 106, 56, 56),
      );
      createDropTarget('sc-plain', makeDomRect(260, 100, 80, 80));

      expect(getMergeTargetOverlayRect('sc-anchored')).toEqual({
        left: 112,
        top: 106,
        width: 56,
        height: 56,
        centerX: 140,
        centerY: 134,
      });

      expect(getMergeTargetOverlayRect('sc-plain')).toEqual({
        left: 260,
        top: 100,
        width: 80,
        height: 80,
        centerX: 300,
        centerY: 140,
      });

      expect(getMergeTargetOverlayRect('missing')).toBeNull();
    });

    it('compares preview rects accurately including null values', () => {
      const rectA = { left: 10, top: 20, width: 56, height: 56, centerX: 38, centerY: 48 };
      const rectSame = { left: 10, top: 20, width: 56, height: 56, centerX: 38, centerY: 48 };
      const rectDiff = { left: 12, top: 20, width: 56, height: 56, centerX: 40, centerY: 48 };

      expect(areMergePreviewRectsEqual(null, null)).toBe(true);
      expect(areMergePreviewRectsEqual(rectA, null)).toBe(false);
      expect(areMergePreviewRectsEqual(null, rectA)).toBe(false);
      expect(areMergePreviewRectsEqual(rectA, rectSame)).toBe(true);
      expect(areMergePreviewRectsEqual(rectA, rectDiff)).toBe(false);
    });
  });

  describe('resolveMergePreviewTargetId', () => {
    it('rejects pinned-vs-unpinned mismatches in both directions and non-mergeable types', () => {
      createDropTarget('sc-pinned', makeDomRect(200, 100, 80, 80));
      createDropTarget('folder-unpinned', makeDomRect(360, 100, 80, 80));
      createDropTarget('clock-1', makeDomRect(520, 100, 80, 80));

      const layout: LayoutItem[] = [
        { i: 'sc-unpinned', x: 0, y: 0, w: 1, h: 1, type: 'shortcut', pinned: false },
        { i: 'sc-pinned', x: 2, y: 0, w: 1, h: 1, type: 'shortcut', pinned: true },
        { i: 'sc-pinned-2', x: 3, y: 0, w: 1, h: 1, type: 'shortcut', pinned: true },
        { i: 'folder-unpinned', x: 4, y: 0, w: 1, h: 1, type: 'folder', pinned: false },
        { i: 'clock-1', x: 6, y: 0, w: 2, h: 2, type: 'clock', pinned: false },
      ];

      // Unpinned shortcut onto pinned shortcut -> rejected
      expect(resolveMergePreviewTargetId(layout, 'sc-unpinned', 240, 140, null)).toBeNull();

      // Pinned shortcut onto unpinned folder -> rejected
      expect(resolveMergePreviewTargetId(layout, 'sc-pinned-2', 400, 140, null)).toBeNull();

      // Pinned shortcut onto pinned shortcut -> allowed
      expect(resolveMergePreviewTargetId(layout, 'sc-pinned-2', 240, 140, null)).toBe('sc-pinned');

      // Unpinned shortcut onto unpinned folder -> allowed
      expect(resolveMergePreviewTargetId(layout, 'sc-unpinned', 400, 140, null)).toBe('folder-unpinned');

      // Shortcut onto non-shortcut/non-folder target -> rejected
      expect(resolveMergePreviewTargetId(layout, 'sc-unpinned', 560, 140, null)).toBeNull();

      // Non-shortcut source (folder) -> rejected
      expect(resolveMergePreviewTargetId(layout, 'folder-unpinned', 240, 140, null)).toBeNull();
    });
  });

  describe('toFolderShortcutItem & buildMergePreviewPayload', () => {
    it('converts shortcut items and builds payloads for shortcut and folder targets', () => {
      const source: LayoutItem = {
        i: 'sc-1',
        x: 0,
        y: 0,
        w: 1,
        h: 1,
        type: 'shortcut',
        data: {
          title: 'GitHub',
          url: 'https://github.com',
          iconUrl: 'https://github.com/favicon.ico',
          iconMode: 'auto',
        },
      };
      const targetShortcut: LayoutItem = {
        i: 'sc-2',
        x: 1,
        y: 0,
        w: 1,
        h: 1,
        type: 'shortcut',
        data: {
          title: 'Linear',
          url: 'https://linear.app',
          iconMode: 'letter',
        },
      };
      const targetFolder: LayoutItem = {
        i: 'folder-1',
        x: 2,
        y: 0,
        w: 1,
        h: 1,
        type: 'folder',
        data: {
          title: '工作区',
          items: [
            { id: 'f-1', title: 'One', url: 'https://one.example' },
            { id: 'f-2', title: 'Two', url: 'https://two.example' },
            { id: 'f-3', title: 'Three', url: 'https://three.example' },
            { id: 'f-4', title: 'Four', url: 'https://four.example' },
          ],
        },
      };
      const clock: LayoutItem = {
        i: 'clock-1',
        x: 4,
        y: 0,
        w: 2,
        h: 2,
        type: 'clock',
      };

      expect(toFolderShortcutItem(clock)).toBeNull();
      expect(toFolderShortcutItem(source)).toEqual({
        id: 'sc-1',
        title: 'GitHub',
        url: 'https://github.com',
        iconUrl: 'https://github.com/favicon.ico',
        base64Icon: undefined,
        iconMode: 'auto',
      });

      const layout = [source, targetShortcut, targetFolder, clock];

      // Shortcut onto shortcut: target first, then source, count = 2
      expect(buildMergePreviewPayload(layout, 'sc-1', 'sc-2')).toEqual({
        items: [
          {
            id: 'sc-2',
            title: 'Linear',
            url: 'https://linear.app',
            iconUrl: undefined,
            base64Icon: undefined,
            iconMode: 'letter',
          },
          {
            id: 'sc-1',
            title: 'GitHub',
            url: 'https://github.com',
            iconUrl: 'https://github.com/favicon.ico',
            base64Icon: undefined,
            iconMode: 'auto',
          },
        ],
        count: 2,
      });

      // Shortcut onto folder with 4 existing items: prepends source, slices preview to 4, count = 5
      const folderPayload = buildMergePreviewPayload(layout, 'sc-1', 'folder-1');
      expect(folderPayload).not.toBeNull();
      expect(folderPayload?.count).toBe(5);
      expect(folderPayload?.items).toHaveLength(4);
      expect(folderPayload?.items.map((item) => item.id)).toEqual(['sc-1', 'f-1', 'f-2', 'f-3']);

      // Invalid source returns null
      expect(buildMergePreviewPayload(layout, 'clock-1', 'sc-2')).toBeNull();
      expect(buildMergePreviewPayload(layout, 'missing', 'sc-2')).toBeNull();
    });
  });
});
