import type { FolderShortcutItem } from '../store/layoutStore';
import { toast } from '../store/toastStore';
import { normalizeShortcutUrl, openExternalUrl } from './safeUrl';

export const FOLDER_BATCH_OPEN_CONFIRM_THRESHOLD = 8;

export interface ValidFolderLink {
  id: string;
  url: string;
}

export interface FolderBatchOpenOptions {
  onLaunch?: (shortcutId: string) => void;
}

export interface FolderBatchOpenResult {
  validCount: number;
  openedCount: number;
  pendingConfirmation: boolean;
}

export function collectValidFolderLinks(
  items: readonly FolderShortcutItem[] | undefined,
): ValidFolderLink[] {
  if (!Array.isArray(items) || items.length === 0) return [];

  const valid: ValidFolderLink[] = [];
  for (const item of items) {
    const normalized = normalizeShortcutUrl(item.url);
    if (!normalized) continue;
    valid.push({ id: item.id, url: normalized });
  }
  return valid;
}

function openValidLinks(
  links: readonly ValidFolderLink[],
  onLaunch?: (shortcutId: string) => void,
): number {
  let openedCount = 0;
  for (const link of links) {
    if (openExternalUrl(link.url, true)) {
      openedCount += 1;
      onLaunch?.(link.id);
    }
  }
  return openedCount;
}

export function openFolderShortcuts(
  items: readonly FolderShortcutItem[] | undefined,
  options: FolderBatchOpenOptions = {},
): FolderBatchOpenResult {
  const validLinks = collectValidFolderLinks(items);
  if (validLinks.length === 0) {
    toast('该文件夹暂无可打开的有效链接');
    return {
      validCount: 0,
      openedCount: 0,
      pendingConfirmation: false,
    };
  }

  if (validLinks.length > FOLDER_BATCH_OPEN_CONFIRM_THRESHOLD) {
    toast(`该文件夹包含 ${validLinks.length} 个链接，确认全部打开？`, {
      actionLabel: '确认打开',
      onAction: () => {
        openValidLinks(validLinks, options.onLaunch);
      },
    });
    return {
      validCount: validLinks.length,
      openedCount: 0,
      pendingConfirmation: true,
    };
  }

  const openedCount = openValidLinks(validLinks, options.onLaunch);
  return {
    validCount: validLinks.length,
    openedCount,
    pendingConfirmation: false,
  };
}
