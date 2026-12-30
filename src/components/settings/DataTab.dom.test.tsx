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

vi.mock('../../utils/storage', () => ({
  default: storageMock.storage,
  flushPending: vi.fn(async () => undefined),
  hasPendingWrites: vi.fn(() => false),
  subscribeStorageChange: vi.fn(() => () => undefined),
}));

vi.mock('../../utils/imageStorage', () => ({
  deleteImage: vi.fn(async () => undefined),
  saveImage: vi.fn(async () => undefined),
  getImage: vi.fn(async () => undefined),
}));

vi.mock('../../wallpaper', () => ({
  wallpaperEngine: engineMocks,
}));

import { DataTab } from './DataTab';
import { useLayoutStore } from '../../store/layoutStore';
import {
  clearRollbackSnapshot,
  LAYOUT_STORAGE_KEY,
  saveRollbackSnapshot,
  type BackupFile,
} from '../../utils/backup';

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
  it('shows initial backup freshness and updates immediately after copying config JSON', async () => {
    render(<DataTab />);

    expect(await screen.findByText('上次备份：尚未备份')).toBeTruthy();

    fireEvent.click(screen.getByTestId('backup-copy-json'));

    await waitFor(() => {
      expect(writeTextMock).toHaveBeenCalledTimes(1);
    });
    expect(screen.getByTestId('backup-freshness-row').textContent).toContain('刚刚');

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
});
