import type { LayoutItem } from '../store/layoutStore';

export const MERGE_ZONE_PADDING = 18;
export const MERGE_ZONE_STICKY_PADDING = 30;
export const MERGE_ZONE_MAX_DISTANCE = 1.05;

export interface CachedRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface MergePreviewAnchorRect {
  left: number;
  top: number;
  width: number;
  height: number;
  centerX: number;
  centerY: number;
}

export interface CachedMergeTarget {
  id: string;
  dropRect: CachedRect;
  overlayRect: MergePreviewAnchorRect;
}

export interface MergeTargetCache {
  targets: CachedMergeTarget[];
  byId: Map<string, CachedMergeTarget>;
  viewportWidth: number;
  viewportHeight: number;
}

function toOverlayRect(rect: CachedRect): MergePreviewAnchorRect {
  return {
    left: rect.left,
    top: rect.top,
    width: rect.width,
    height: rect.height,
    centerX: rect.left + rect.width / 2,
    centerY: rect.top + rect.height / 2,
  };
}

export function captureMergeTargetCache(): MergeTargetCache {
  const elements = Array.from(
    document.querySelectorAll<HTMLElement>('[data-shortcut-drop-target]'),
  );
  const targets: CachedMergeTarget[] = [];
  const byId = new Map<string, CachedMergeTarget>();

  for (const element of elements) {
    const id = element.dataset.shortcutDropTarget;
    if (!id) continue;

    const domDropRect = element.getBoundingClientRect();
    const dropRect: CachedRect = {
      left: domDropRect.left,
      top: domDropRect.top,
      width: domDropRect.width,
      height: domDropRect.height,
    };

    const anchorElement = element.querySelector<HTMLElement>('[data-shortcut-merge-anchor]');
    const overlaySource = anchorElement ? anchorElement.getBoundingClientRect() : dropRect;
    const entry: CachedMergeTarget = {
      id,
      dropRect,
      overlayRect: toOverlayRect({
        left: overlaySource.left,
        top: overlaySource.top,
        width: overlaySource.width,
        height: overlaySource.height,
      }),
    };

    targets.push(entry);
    byId.set(id, entry);
  }

  return {
    targets,
    byId,
    viewportWidth: typeof window !== 'undefined' ? window.innerWidth : 0,
    viewportHeight: typeof window !== 'undefined' ? window.innerHeight : 0,
  };
}

export function getMergeTargetScoreFromRect(
  rect: CachedRect,
  clientX: number,
  clientY: number,
  padding: number,
): number | null {
  const centerX = rect.left + rect.width / 2;
  const centerY = rect.top + rect.height / 2;
  const radiusX = rect.width / 2 + padding;
  const radiusY = rect.height / 2 + padding;

  if (radiusX <= 0 || radiusY <= 0) {
    return null;
  }

  const normalizedDistance = Math.hypot(
    (clientX - centerX) / radiusX,
    (clientY - centerY) / radiusY,
  );

  if (normalizedDistance > MERGE_ZONE_MAX_DISTANCE) {
    return null;
  }

  return normalizedDistance;
}

export function findMergeTargetIdFromCache(
  cache: MergeTargetCache,
  clientX: number,
  clientY: number,
  draggedId: string,
  currentTargetId?: string | null,
): string | null {
  if (currentTargetId && currentTargetId !== draggedId) {
    const currentTarget = cache.byId.get(currentTargetId);
    if (currentTarget) {
      const stickyScore = getMergeTargetScoreFromRect(
        currentTarget.dropRect,
        clientX,
        clientY,
        MERGE_ZONE_STICKY_PADDING,
      );
      if (stickyScore !== null) {
        return currentTargetId;
      }
    }
  }

  let bestTargetId: string | null = null;
  let bestScore = Number.POSITIVE_INFINITY;

  for (const target of cache.targets) {
    if (target.id === draggedId) continue;

    const score = getMergeTargetScoreFromRect(
      target.dropRect,
      clientX,
      clientY,
      MERGE_ZONE_PADDING,
    );
    if (score !== null && score < bestScore) {
      bestScore = score;
      bestTargetId = target.id;
    }
  }

  return bestTargetId;
}

export function resolveMergePreviewTargetIdFromCache(
  visibleLayout: readonly LayoutItem[],
  cache: MergeTargetCache,
  draggedId: string,
  clientX: number,
  clientY: number,
  currentTargetId?: string | null,
): string | null {
  const draggedItem = visibleLayout.find((item) => item.i === draggedId);
  if (!draggedItem || draggedItem.type !== 'shortcut') {
    return null;
  }

  const targetId = findMergeTargetIdFromCache(
    cache,
    clientX,
    clientY,
    draggedId,
    currentTargetId,
  );
  if (!targetId) {
    return null;
  }

  const targetItem = visibleLayout.find((item) => item.i === targetId);
  if (!targetItem || !['shortcut', 'folder'].includes(targetItem.type)) {
    return null;
  }

  if (Boolean(draggedItem.pinned) !== Boolean(targetItem.pinned)) {
    return null;
  }

  return targetId;
}
