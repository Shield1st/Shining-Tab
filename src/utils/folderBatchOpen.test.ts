import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useToastStore } from '../store/toastStore';
import {
  FOLDER_BATCH_OPEN_CONFIRM_THRESHOLD,
  collectValidFolderLinks,
  openFolderShortcuts,
} from './folderBatchOpen';
import type { FolderShortcutItem } from '../store/layoutStore';

function makeItems(count: number): FolderShortcutItem[] {
  return Array.from({ length: count }, (_, index) => ({
    id: `item-${index + 1}`,
    title: `Site ${index + 1}`,
    url: `https://site-${index + 1}.example.com`,
  }));
}

describe('folderBatchOpen', () => {
  const openSpy = vi.fn();

  beforeEach(() => {
    vi.stubGlobal('window', { open: openSpy });
    openSpy.mockReset();
    useToastStore.getState().toasts.forEach((t) => useToastStore.getState().remove(t.id));
    useToastStore.setState({ toasts: [] });
  });

  afterEach(() => {
    useToastStore.getState().toasts.forEach((t) => useToastStore.getState().remove(t.id));
    useToastStore.setState({ toasts: [] });
    vi.unstubAllGlobals();
  });

  it('collects only valid http/https links and normalizes bare hostnames while skipping unsafe URLs', () => {
    const items: FolderShortcutItem[] = [
      { id: 'a', title: 'GitHub', url: 'https://github.com' },
      { id: 'b', title: 'Bare', url: 'vite.dev' },
      { id: 'c', title: 'JS', url: 'javascript:alert(1)' },
      { id: 'd', title: 'Empty', url: '   ' },
      { id: 'e', title: 'File', url: 'file:///etc/passwd' },
    ];

    expect(collectValidFolderLinks(items)).toEqual([
      { id: 'a', url: 'https://github.com' },
      { id: 'b', url: 'https://vite.dev' },
    ]);
  });

  it('opens all valid links immediately in new tabs when count is at or below threshold (8)', () => {
    const items: FolderShortcutItem[] = [
      ...makeItems(FOLDER_BATCH_OPEN_CONFIRM_THRESHOLD),
      { id: 'bad', title: 'Bad', url: 'javascript:void(0)' },
    ];
    const launched: string[] = [];

    const result = openFolderShortcuts(items, { onLaunch: (id) => launched.push(id) });

    expect(result).toEqual({
      validCount: FOLDER_BATCH_OPEN_CONFIRM_THRESHOLD,
      openedCount: FOLDER_BATCH_OPEN_CONFIRM_THRESHOLD,
      pendingConfirmation: false,
    });
    expect(openSpy).toHaveBeenCalledTimes(FOLDER_BATCH_OPEN_CONFIRM_THRESHOLD);
    expect(openSpy).toHaveBeenNthCalledWith(
      1,
      'https://site-1.example.com',
      '_blank',
      'noopener,noreferrer',
    );
    expect(launched).toHaveLength(FOLDER_BATCH_OPEN_CONFIRM_THRESHOLD);
    expect(useToastStore.getState().toasts).toHaveLength(0);
  });

  it('guards folders with more than 8 valid links using a confirmation action toast', () => {
    const items = makeItems(FOLDER_BATCH_OPEN_CONFIRM_THRESHOLD + 2);
    const launched: string[] = [];

    const result = openFolderShortcuts(items, { onLaunch: (id) => launched.push(id) });

    expect(result).toEqual({
      validCount: 10,
      openedCount: 0,
      pendingConfirmation: true,
    });
    expect(openSpy).not.toHaveBeenCalled();
    expect(launched).toHaveLength(0);

    const toasts = useToastStore.getState().toasts;
    expect(toasts).toHaveLength(1);
    expect(toasts[0].message).toBe('该文件夹包含 10 个链接，确认全部打开？');
    expect(toasts[0].actionLabel).toBe('确认打开');

    toasts[0].onAction?.();
    expect(openSpy).toHaveBeenCalledTimes(10);
    expect(launched).toHaveLength(10);
  });

  it('shows a feedback toast and opens nothing when a folder has no valid links', () => {
    const result = openFolderShortcuts([
      { id: 'bad-1', title: 'Bad', url: 'javascript:alert(1)' },
      { id: 'bad-2', title: 'Empty', url: '' },
    ]);

    expect(result).toEqual({
      validCount: 0,
      openedCount: 0,
      pendingConfirmation: false,
    });
    expect(openSpy).not.toHaveBeenCalled();
    expect(useToastStore.getState().toasts[0]?.message).toBe('该文件夹暂无可打开的有效链接');
  });
});
