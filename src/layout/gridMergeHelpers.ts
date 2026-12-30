import type { FolderShortcutItem, LayoutItem } from '../store/layoutStore';
import {
  MERGE_ZONE_MAX_DISTANCE,
  MERGE_ZONE_PADDING,
  MERGE_ZONE_STICKY_PADDING,
  getMergeTargetScoreFromRect,
  type MergePreviewAnchorRect,
} from './dragMergeCache';

export {
  MERGE_ZONE_MAX_DISTANCE,
  MERGE_ZONE_PADDING,
  MERGE_ZONE_STICKY_PADDING,
  type MergePreviewAnchorRect,
};

export function getMergeTargetScore(
  targetEl: HTMLElement,
  clientX: number,
  clientY: number,
  padding: number,
): number | null {
  return getMergeTargetScoreFromRect(
    targetEl.getBoundingClientRect(),
    clientX,
    clientY,
    padding,
  );
}

export function findMergeTargetId(
  clientX: number,
  clientY: number,
  draggedId: string,
  currentTargetId?: string | null,
): string | null {
  const candidates = Array.from(
    document.querySelectorAll<HTMLElement>('[data-shortcut-drop-target]'),
  );

  if (currentTargetId && currentTargetId !== draggedId) {
    const currentTargetEl = candidates.find(
      (element) => element.dataset.shortcutDropTarget === currentTargetId,
    );
    if (currentTargetEl) {
      const stickyScore = getMergeTargetScore(
        currentTargetEl,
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

  for (const element of candidates) {
    const targetId = element.dataset.shortcutDropTarget;
    if (!targetId || targetId === draggedId) continue;

    const score = getMergeTargetScore(element, clientX, clientY, MERGE_ZONE_PADDING);
    if (score !== null && score < bestScore) {
      bestScore = score;
      bestTargetId = targetId;
    }
  }

  return bestTargetId;
}

export function getMergeTargetOverlayRect(targetId: string): MergePreviewAnchorRect | null {
  const elements = Array.from(
    document.querySelectorAll<HTMLElement>('[data-shortcut-drop-target]'),
  );
  const targetElement = elements.find(
    (element) => element.dataset.shortcutDropTarget === targetId,
  );
  if (!targetElement) {
    return null;
  }

  const anchorElement = targetElement.querySelector<HTMLElement>('[data-shortcut-merge-anchor]');
  const rect = (anchorElement ?? targetElement).getBoundingClientRect();

  return {
    left: rect.left,
    top: rect.top,
    width: rect.width,
    height: rect.height,
    centerX: rect.left + rect.width / 2,
    centerY: rect.top + rect.height / 2,
  };
}

export function areMergePreviewRectsEqual(
  previousRect: MergePreviewAnchorRect | null,
  nextRect: MergePreviewAnchorRect | null,
): boolean {
  if (!previousRect || !nextRect) {
    return previousRect === nextRect;
  }

  return (
    previousRect.left === nextRect.left &&
    previousRect.top === nextRect.top &&
    previousRect.width === nextRect.width &&
    previousRect.height === nextRect.height
  );
}

export function toFolderShortcutItem(item: LayoutItem): FolderShortcutItem | null {
  if (item.type !== 'shortcut') {
    return null;
  }

  return {
    id: item.i,
    title: item.data?.title,
    url: item.data?.url,
    iconUrl: item.data?.iconUrl,
    base64Icon: item.data?.base64Icon,
    iconMode: item.data?.iconMode,
  };
}

export function resolveMergePreviewTargetId(
  visibleLayout: readonly LayoutItem[],
  draggedId: string,
  clientX: number,
  clientY: number,
  currentTargetId?: string | null,
): string | null {
  const draggedItem = visibleLayout.find((item) => item.i === draggedId);
  if (!draggedItem || draggedItem.type !== 'shortcut') {
    return null;
  }

  const targetId = findMergeTargetId(clientX, clientY, draggedId, currentTargetId);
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

export function buildMergePreviewPayload(
  visibleLayout: readonly LayoutItem[],
  sourceId: string,
  targetId: string,
): {
  items: FolderShortcutItem[];
  count: number;
} | null {
  const sourceItem = visibleLayout.find((item) => item.i === sourceId);
  const targetItem = visibleLayout.find((item) => item.i === targetId);

  if (!sourceItem || !targetItem || sourceItem.type !== 'shortcut') {
    return null;
  }

  const sourceShortcut = toFolderShortcutItem(sourceItem);
  if (!sourceShortcut) {
    return null;
  }

  if (targetItem.type === 'shortcut') {
    const targetShortcut = toFolderShortcutItem(targetItem);
    if (!targetShortcut) {
      return null;
    }

    return {
      items: [targetShortcut, sourceShortcut],
      count: 2,
    };
  }

  const targetFolderItems = Array.isArray(targetItem.data?.items) ? targetItem.data.items : [];

  return {
    items: [sourceShortcut, ...targetFolderItems].slice(0, 4),
    count: targetFolderItems.length + 1,
  };
}
