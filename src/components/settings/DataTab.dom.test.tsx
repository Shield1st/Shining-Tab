// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const storageMock = vi.hoisted(() => {
  const values = new Map<string, string>();
  return {
    values,
    storage: {
      getItem: async (name: string) => values.get(name) ?? null,
      setItem: async (name: string, value: string) => {
        values.set(name, value);
      },
      removeItem: async (name: string) => {
        values.delete(name);
      },
    },
  };
});

const engineMocks = vi.hoisted(() => ({
  exportForBackup: vi.fn(),
  importFromBackup: vi.fn(),
  migrateLegacyLocalWallpaper: vi.fn(),
  list: vi.fn(),
}));

vi.mock('../../utils/storage', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../utils/storage')>();
  return {
    ...actual,
    default: storageMock.storage,
    flushPending: vi.fn(async () => undefined),
    hasPendingWrites: vi.fn(() => false),
    subscribeStorageChange: vi.fn(() => () => undefined),
  };
});

vi.mock('../../utils/imageStorage', () => ({
  deleteImage: vi.fn(async () => undefined),
}));

vi.mock('../../wallpaper', () => ({
  wallpaperEngine: engineMocks,
}));

import { DataTab } from './DataTab';
import { useLayoutStore } from '../../store/layoutStore';
import {
  clearRollbackSnapshot,
  getRollbackSnapshot,
  MAX_BACKUP_FILE_BYTES,
  saveRollbackSnapshot,
  type BackupFile,
} from '../../utils/backup';
import { LAYOUT_STORAGE_KEY } from '../../utils/storage';

const sampleBackup = (): BackupFile => ({
  app: 'shining-tab',
  formatVersion: 2,
  exportedAt: '2026-04-01T10:00:00.000Z',
  extensionVersion: '0.3.1',
  layoutStorage: {
    state: {
      pages: [
        [
          {
            i: 'sc-new-1',
            x: 2,
            y: 2,
            w: 1,
            h: 1,
            type: 'shortcut',
            data: { title: 'MDN', url: 'https://developer.mozilla.org' },
          },
          {
            i: 'sc-new-2',
            x: 3,
            y: 2,
            w: 1,
            h: 1,
            type: 'shortcut',
            data: { title: 'Vite', url: 'https://vite.dev' },
          },
        ],
      ],
      currentPage: 0,
    },
    version: 5,
  },
  localWallpaper: null,
  wallpaperLibrary: {
    local: [],
    favorites: [],
  },
});

const writeTextMock = vi.fn<(text: string) => Promise<void>>(async () => undefined);

beforeEach(async () => {
  vi.clearAllMocks();
  storageMock.values.clear();
  await clearRollbackSnapshot();
  engineMocks.list.mockResolvedValue([]);
  engineMocks.exportForBackup.mockResolvedValue({ local: [], favorites: [] });
  engineMocks.importFromBackup.mockResolvedValue(undefined);
  Object.defineProperty(navigator, 'clipboard', {
    value: { writeText: writeTextMock },
    configurable: true,
  });
  useLayoutStore.setState({
    pages: [
      [
        {
          i: 'sc-current',
          x: 2,
          y: 2,
          w: 1,
          h: 1,
          type: 'shortcut',
          data: { title: 'GitHub', url: 'https://github.com' },
        },
      ],
    ],
    currentPage: 0,
  });
});

afterEach(() => {
  cleanup();
});

describe('DataTab', () => {
  it('uses plain Chinese labels and explicit aria-labels on backup and quick transfer controls', async () => {
    render(<DataTab />);

    expect(await screen.findByText('上次备份：尚未备份')).toBeTruthy();

    const exportBtn = screen.getByRole('button', { name: '导出备份' });
    const importBtn = screen.getByRole('button', { name: '导入备份' });
    const copyBtn = screen.getByTestId('backup-copy-json');
    const pasteBtn = screen.getByTestId('backup-paste-json-toggle');

    expect(exportBtn.getAttribute('aria-label')).toBe('导出备份');
    expect(importBtn.getAttribute('aria-label')).toBe('导入备份');
    expect(copyBtn.getAttribute('aria-label')).toBe('复制配置文本');
    expect(copyBtn.textContent).toContain('复制配置文本');
    expect(pasteBtn.getAttribute('aria-label')).toBe('粘贴配置文本');
    expect(pasteBtn.textContent).toContain('粘贴配置文本');
    expect(screen.queryByText(/配置 JSON/)).toBeNull();

    fireEvent.click(pasteBtn);
    const textarea = screen.getByTestId('backup-paste-input');
    expect(textarea.getAttribute('aria-label')).toBe('配置文本');
    expect(textarea.getAttribute('placeholder')).toBe('粘贴配置文本…');
    expect(screen.getByText('配置文本')).toBeTruthy();
  });

  it('shows initial backup freshness and updates immediately after copying config JSON', async () => {
    render(<DataTab />);

    expect(await screen.findByText('上次备份：尚未备份')).toBeTruthy();

    fireEvent.click(screen.getByTestId('backup-copy-json'));

    await waitFor(() => {
      expect(writeTextMock).toHaveBeenCalledTimes(1);
      expect(screen.getByTestId('backup-freshness-row').textContent).toContain('刚刚');
    });

    const copiedPayload = JSON.parse(writeTextMock.mock.calls[0][0] as unknown as string) as BackupFile;
    expect(copiedPayload.wallpaperLibrary.local).toEqual([]);
  });

  it('opens in-drawer preview card on pasted JSON without calling window.confirm and switches between overwrite and merge', async () => {
    const confirmSpy = vi.spyOn(window, 'confirm');
    render(<DataTab />);

    fireEvent.click(screen.getByTestId('backup-paste-json-toggle'));
    fireEvent.change(screen.getByTestId('backup-paste-input'), {
      target: { value: JSON.stringify(sampleBackup()) },
    });
    fireEvent.click(screen.getByTestId('backup-paste-parse'));

    await waitFor(() => {
      expect(screen.getByTestId('backup-preview-card')).toBeTruthy();
    });
    expect(confirmSpy).not.toHaveBeenCalled();

    expect(screen.getByTestId('preview-current-pages').textContent).toBe('1');
    expect(screen.getByTestId('preview-current-shortcuts').textContent).toBe('1');
    expect(screen.getByTestId('preview-incoming-pages').textContent).toBe('1');
    expect(screen.getByTestId('preview-incoming-shortcuts').textContent).toBe('2');

    // Overwrite mode shows selective toggles
    expect(screen.getByTestId('restore-scope-layout')).toBeTruthy();
    expect(screen.getByTestId('restore-scope-settings')).toBeTruthy();
    expect(screen.getByTestId('restore-scope-wallpapers')).toBeTruthy();

    // Unchecking all toggles disables confirm
    fireEvent.click(screen.getByTestId('restore-scope-layout'));
    fireEvent.click(screen.getByTestId('restore-scope-settings'));
    fireEvent.click(screen.getByTestId('restore-scope-wallpapers'));
    expect((screen.getByTestId('backup-preview-confirm') as HTMLButtonElement).disabled).toBe(true);

    // Switching to merge hides overwrite toggles and re-enables confirm
    fireEvent.click(screen.getByTestId('restore-mode-merge'));
    expect(screen.queryByTestId('restore-scope-layout')).toBeNull();
    expect((screen.getByTestId('backup-preview-confirm') as HTMLButtonElement).disabled).toBe(false);

    confirmSpy.mockRestore();
  });

  it('displays rollback status row when a pre-restore snapshot exists and restores it on click', async () => {
    const priorBackup = sampleBackup();
    await saveRollbackSnapshot({
      createdAt: new Date().toISOString(),
      mode: 'overwrite',
      backup: priorBackup,
    });

    render(<DataTab />);

    const rollbackBtn = await screen.findByTestId('backup-rollback-button');
    expect(rollbackBtn.textContent).toContain('撤销上次导入');

    await act(async () => {
      fireEvent.click(rollbackBtn);
    });

    await waitFor(() => {
      expect(storageMock.values.get(LAYOUT_STORAGE_KEY)).toContain('sc-new-1');
    });
  });

  it('parses uploaded Netscape bookmarks HTML, previews folders/duplicates, merges in folder mode, and saves a rollback snapshot', async () => {
    const html = `<!DOCTYPE NETSCAPE-Bookmark-file-1>
      <DL><p>
        <DT><H3>书签栏</H3>
        <DL><p>
          <DT><A HREF="https://GITHUB.com/">GitHub</A>
          <DT><A HREF="https://developer.mozilla.org/">MDN</A>
        </DL><p>
        <DT><H3>工具</H3>
        <DL><p>
          <DT><A HREF="https://vite.dev/">Vite</A>
        </DL><p>
      </DL><p>`;

    render(<DataTab />);

    const file = new File([html], 'bookmarks.html', { type: 'text/html' });
    Object.defineProperty(file, 'text', { value: async () => html });
    fireEvent.change(screen.getByTestId('bookmarks-file-input'), {
      target: { files: [file] },
    });

    await waitFor(() => {
      expect(screen.getByTestId('bookmarks-preview-card')).toBeTruthy();
    });

    expect(screen.getByTestId('bookmarks-preview-selected-folders').textContent).toBe('2');
    expect(screen.getByTestId('bookmarks-preview-new').textContent).toBe('2');
    expect(screen.getByTestId('bookmarks-preview-duplicates').textContent).toBe('1');

    // Unchecking one folder updates counts live.
    fireEvent.click(screen.getByTestId('bookmarks-folder-checkbox-bm-folder-1'));
    expect(screen.getByTestId('bookmarks-preview-selected-folders').textContent).toBe('1');
    expect(screen.getByTestId('bookmarks-preview-new').textContent).toBe('1');

    // Re-check and switch to flat mode then back to folders mode.
    fireEvent.click(screen.getByTestId('bookmarks-folder-checkbox-bm-folder-1'));
    fireEvent.click(screen.getByTestId('bookmarks-mode-flat'));
    expect(screen.getByTestId('bookmarks-preview-new').textContent).toBe('2');
    fireEvent.click(screen.getByTestId('bookmarks-mode-folders'));

    await act(async () => {
      fireEvent.click(screen.getByTestId('bookmarks-preview-confirm'));
    });

    await waitFor(() => {
      expect(screen.queryByTestId('bookmarks-preview-card')).toBeNull();
    });

    expect(screen.getByTestId('bookmarks-message').textContent).toContain(
      '已导入 2 个文件夹（共 2 个书签），跳过 1 个重复。',
    );
    expect(screen.getByTestId('backup-rollback-button')).toBeTruthy();

    const folders = useLayoutStore.getState().pages[0].filter((item) => item.type === 'folder');
    expect(folders).toHaveLength(2);
    expect(await getRollbackSnapshot()).not.toBeNull();
  });

  it('rejects non-bookmark HTML files with an actionable Chinese error without mutating layout state', async () => {
    render(<DataTab />);

    const badHtml = '<html><body><a href="https://example.com">Hello</a></body></html>';
    const file = new File([badHtml], 'page.html', { type: 'text/html' });
    Object.defineProperty(file, 'text', { value: async () => badHtml });
    fireEvent.change(screen.getByTestId('bookmarks-file-input'), {
      target: { files: [file] },
    });

    const message = await screen.findByTestId('bookmarks-message');
    expect(message.textContent).toBe('未识别到有效书签，请选择浏览器导出的书签 HTML 文件');
    expect(screen.queryByTestId('bookmarks-preview-card')).toBeNull();
    expect(useLayoutStore.getState().pages[0]).toHaveLength(1);
  });

  it('uses var(--accent) for primary buttons, toggle-all link, and bookmark folder checkboxes without hardcoded indigo classes', async () => {
    render(<DataTab />);

    const exportBtn = screen.getByRole('button', { name: '导出备份' });
    expect(exportBtn.className).toContain('bg-[var(--accent)]');
    expect(exportBtn.className).not.toMatch(/\bindigo-/);

    const importBookmarksBtn = screen.getByTestId('bookmarks-import-button');
    expect(importBookmarksBtn.className).toContain('bg-[var(--accent)]');
    expect(importBookmarksBtn.className).not.toMatch(/\bindigo-/);

    // Open paste JSON card and check parse button
    fireEvent.click(screen.getByTestId('backup-paste-json-toggle'));
    const parseBtn = screen.getByTestId('backup-paste-parse');
    expect(parseBtn.className).toContain('bg-[var(--accent)]');
    expect(parseBtn.className).not.toMatch(/\bindigo-/);

    // Parse a backup to render backup-preview-confirm
    fireEvent.change(screen.getByTestId('backup-paste-input'), {
      target: { value: JSON.stringify(sampleBackup()) },
    });
    await act(async () => {
      fireEvent.click(parseBtn);
    });
    const backupConfirmBtn = await screen.findByTestId('backup-preview-confirm');
    expect(backupConfirmBtn.className).toContain('bg-[var(--accent)]');
    expect(backupConfirmBtn.className).not.toMatch(/\bindigo-/);

    // Upload bookmarks HTML to render toggle-all, folder checkboxes, and confirm button
    const html = `<!DOCTYPE NETSCAPE-Bookmark-file-1>
      <DL><p>
        <DT><H3>开发</H3>
        <DL><p>
          <DT><A HREF="https://developer.mozilla.org/">MDN</A>
        </DL><p>
      </DL><p>`;
    const file = new File([html], 'bookmarks.html', { type: 'text/html' });
    Object.defineProperty(file, 'text', { value: async () => html });
    fireEvent.change(screen.getByTestId('bookmarks-file-input'), {
      target: { files: [file] },
    });

    await waitFor(() => {
      expect(screen.getByTestId('bookmarks-preview-card')).toBeTruthy();
    });

    const toggleAll = screen.getByTestId('bookmarks-toggle-all');
    expect(toggleAll.className).toContain('text-[var(--accent)]');
    expect(toggleAll.className).not.toMatch(/\bindigo-/);

    const checkbox = screen.getByTestId('bookmarks-folder-checkbox-bm-folder-0');
    expect(checkbox.className).toContain('accent-[var(--accent)]');
    expect(checkbox.className).not.toMatch(/\bindigo-/);

    const bookmarkConfirmBtn = screen.getByTestId('bookmarks-preview-confirm');
    expect(bookmarkConfirmBtn.className).toContain('bg-[var(--accent)]');
    expect(bookmarkConfirmBtn.className).not.toMatch(/\bindigo-/);
  });

  it('rejects oversized backup files before calling file.text() and shows a Simplified Chinese error', async () => {
    const { container } = render(<DataTab />);

    const fileInput = container.querySelector('input[type="file"][accept*="json"]') as HTMLInputElement;
    expect(fileInput).toBeTruthy();

    const oversizedFile = new File(['{}'], 'huge-backup.json', { type: 'application/json' });
    Object.defineProperty(oversizedFile, 'size', { value: MAX_BACKUP_FILE_BYTES + 1 });
    const textSpy = vi.fn(async () => '{}');
    Object.defineProperty(oversizedFile, 'text', { value: textSpy });

    await act(async () => {
      fireEvent.change(fileInput, { target: { files: [oversizedFile] } });
    });

    expect(textSpy).not.toHaveBeenCalled();
    expect(screen.getByTestId('backup-message').textContent).toBe(
      '导入失败：备份文件过大（最大支持 100 MB）',
    );
    expect(screen.queryByTestId('backup-preview-card')).toBeNull();
  });
});
