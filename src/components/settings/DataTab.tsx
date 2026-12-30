import { useEffect, useMemo, useRef, useState } from 'react';
import { BookMarked, ClipboardCopy, ClipboardPaste, Download, FileUp, RotateCcw } from 'lucide-react';
import { useLayoutStore } from '../../store/layoutStore';
import { wallpaperEngine } from '../../wallpaper';
import {
  createBackup,
  DEFAULT_OVERWRITE_SCOPE,
  formatBackupFreshness,
  getLastBackupAt,
  getRollbackSnapshot,
  MAX_BACKUP_FILE_BYTES,
  parseBackup,
  recordLastBackupAt,
  restoreBackup,
  rollbackLastRestore,
  saveBackupToDisk,
  saveRollbackSnapshot,
  summarizeBackup,
  summarizeCurrentState,
  type BackupFile,
  type BackupSummary,
  type OverwriteScope,
  type RestoreMode,
  type RollbackSnapshot,
} from '../../utils/backup';
import {
  formatBookmarkImportResult,
  parseBookmarksHtml,
  previewBookmarkImport,
  type BookmarkImportMode,
  type ParsedBookmarksHtml,
} from '../../utils/bookmarksHtml';
import { flushPending } from '../../utils/storage';
import { HintText } from './ui/HintText';
import { SegmentedControl, type SegmentedOption } from './ui/SegmentedControl';
import { SettingsBlock } from './ui/SettingsBlock';
import { SettingsCard } from './ui/SettingsCard';
import { SettingsRow } from './ui/SettingsRow';
import { SettingsSection } from './ui/SettingsSection';
import { StatusRow, statusActionClass } from './ui/StatusRow';
import { Switch } from './ui/Switch';
import { inputClass } from './ui/styles';

const RESTORE_MODES: readonly SegmentedOption<RestoreMode>[] = [
  { id: 'overwrite', name: '覆盖恢复' },
  { id: 'merge', name: '合并快捷方式' },
];

const BOOKMARK_IMPORT_MODES: readonly SegmentedOption<BookmarkImportMode>[] = [
  { id: 'folders', name: '保留文件夹' },
  { id: 'flat', name: '展开为快捷方式' },
];

interface PendingImport {
  source: 'file' | 'json';
  backup: BackupFile;
  incoming: BackupSummary;
  current: BackupSummary;
}

interface PendingBookmarksImport {
  fileName: string;
  parsed: ParsedBookmarksHtml;
}

const getFallbackEnvelope = () => {
  const options = useLayoutStore.persist.getOptions();
  const state = options.partialize
    ? options.partialize(useLayoutStore.getState())
    : useLayoutStore.getState();
  return { state: state as Record<string, unknown>, version: options.version };
};

const copyTextToClipboard = async (text: string): Promise<void> => {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return;
    } catch {
      // Fall back to textarea copy below.
    }
  }
  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.setAttribute('readonly', '');
  textarea.style.position = 'fixed';
  textarea.style.opacity = '0';
  document.body.appendChild(textarea);
  textarea.select();
  const ok = document.execCommand('copy');
  textarea.remove();
  if (!ok) {
    throw new Error('浏览器拒绝了剪贴板写入权限');
  }
};

const formatExportedAt = (iso: string): string => {
  if (!iso) return '未知时间';
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? '未知时间' : date.toLocaleString();
};

const readCurrentSummary = async (): Promise<BackupSummary> => {
  const envelope = getFallbackEnvelope();
  let localImageCount = 0;
  let favoriteCount = 0;
  try {
    if (typeof wallpaperEngine.list === 'function') {
      const [locals, favorites] = await Promise.all([
        wallpaperEngine.list({ origin: 'local' }),
        wallpaperEngine.list({ favorite: true }),
      ]);
      localImageCount = locals.length;
      favoriteCount = favorites.filter((meta) => meta.origin !== 'local').length;
    }
  } catch {
    // Keep 0 counts when wallpaper library is unavailable.
  }
  return summarizeCurrentState(envelope.state, localImageCount, favoriteCount);
};

export function DataTab() {
  const pages = useLayoutStore((state) => state.pages);
  const backupInputRef = useRef<HTMLInputElement>(null);
  const bookmarksInputRef = useRef<HTMLInputElement>(null);
  const [backupBusy, setBackupBusy] = useState(false);
  const [backupMessage, setBackupMessage] = useState<{ tone: 'ok' | 'error'; text: string } | null>(
    null,
  );
  const [lastBackupAt, setLastBackupAt] = useState<string | null>(null);
  const [rollbackSnapshot, setRollbackSnapshot] = useState<RollbackSnapshot | null>(null);
  const [pendingImport, setPendingImport] = useState<PendingImport | null>(null);
  const [restoreMode, setRestoreMode] = useState<RestoreMode>('overwrite');
  const [overwriteScope, setOverwriteScope] = useState<OverwriteScope>(DEFAULT_OVERWRITE_SCOPE);
  const [isPasteOpen, setIsPasteOpen] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [pendingBookmarks, setPendingBookmarks] = useState<PendingBookmarksImport | null>(null);
  const [bookmarkMode, setBookmarkMode] = useState<BookmarkImportMode>('folders');
  const [selectedBookmarkFolders, setSelectedBookmarkFolders] = useState<Set<string>>(
    () => new Set(),
  );
  const [bookmarksMessage, setBookmarksMessage] = useState<{
    tone: 'ok' | 'error';
    text: string;
  } | null>(null);

  useEffect(() => {
    let active = true;
    void getLastBackupAt()
      .catch(() => null)
      .then((lastAt) => {
        if (!active) return;
        setLastBackupAt((prev) => prev ?? lastAt);
      });
    void getRollbackSnapshot()
      .catch(() => null)
      .then((snapshot) => {
        if (!active) return;
        setRollbackSnapshot((prev) => prev ?? snapshot);
      });
    return () => {
      active = false;
    };
  }, []);

  const openPreview = async (backup: BackupFile, source: 'file' | 'json') => {
    const incoming = summarizeBackup(backup);
    const current = await readCurrentSummary();
    setPendingBookmarks(null);
    setRestoreMode('overwrite');
    setOverwriteScope(DEFAULT_OVERWRITE_SCOPE);
    setPendingImport({ source, backup, incoming, current });
  };

  const bookmarkPreview = useMemo(() => {
    if (!pendingBookmarks) return null;
    return previewBookmarkImport(
      pages,
      pendingBookmarks.parsed.folders,
      selectedBookmarkFolders,
      bookmarkMode,
      'bm-preview',
    );
  }, [pages, pendingBookmarks, selectedBookmarkFolders, bookmarkMode]);

  const handleImportBookmarksFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setBookmarksMessage(null);
    try {
      const parsed = parseBookmarksHtml(await file.text());
      setPendingImport(null);
      setIsPasteOpen(false);
      setBookmarkMode('folders');
      setSelectedBookmarkFolders(new Set(parsed.folders.map((folder) => folder.id)));
      setPendingBookmarks({ fileName: file.name, parsed });
    } catch (error) {
      setPendingBookmarks(null);
      setBookmarksMessage({ tone: 'error', text: (error as Error).message });
    }
  };

  const handleToggleBookmarkFolder = (folderId: string) => {
    setSelectedBookmarkFolders((prev) => {
      const next = new Set(prev);
      if (next.has(folderId)) {
        next.delete(folderId);
      } else {
        next.add(folderId);
      }
      return next;
    });
  };

  const handleToggleAllBookmarkFolders = () => {
    if (!pendingBookmarks) return;
    const allIds = pendingBookmarks.parsed.folders.map((folder) => folder.id);
    if (selectedBookmarkFolders.size === allIds.length) {
      setSelectedBookmarkFolders(new Set());
    } else {
      setSelectedBookmarkFolders(new Set(allIds));
    }
  };

  const handleConfirmBookmarksImport = async () => {
    if (!pendingBookmarks || selectedBookmarkFolders.size === 0) return;
    setBackupBusy(true);
    setBookmarksMessage(null);
    try {
      const currentPages = useLayoutStore.getState().pages;
      const applied = previewBookmarkImport(
        currentPages,
        pendingBookmarks.parsed.folders,
        selectedBookmarkFolders,
        bookmarkMode,
      );
      const addedAny =
        applied.summary.addedShortcuts > 0 ||
        applied.summary.addedFolders > 0 ||
        applied.summary.addedFolderItems > 0;

      if (addedAny) {
        const preImportBackup = await createBackup(getFallbackEnvelope, {
          includeLocalWallpapers: true,
        });
        const snapshot: RollbackSnapshot = {
          createdAt: new Date().toISOString(),
          mode: 'merge',
          backup: preImportBackup,
        };
        await saveRollbackSnapshot(snapshot);
        useLayoutStore.setState({ pages: applied.pages });
        await flushPending();
        setRollbackSnapshot(snapshot);
      }

      setPendingBookmarks(null);
      setBookmarksMessage({
        tone: 'ok',
        text: formatBookmarkImportResult(applied.summary, bookmarkMode),
      });
    } catch (error) {
      setBookmarksMessage({ tone: 'error', text: `导入失败：${(error as Error).message}` });
    } finally {
      setBackupBusy(false);
    }
  };

  const handleExportBackup = async () => {
    setBackupBusy(true);
    setBackupMessage(null);
    try {
      const backup = await createBackup(getFallbackEnvelope, { includeLocalWallpapers: true });
      const saved = await saveBackupToDisk(backup);
      if (saved) {
        const exportedAt = await recordLastBackupAt(backup.exportedAt);
        setLastBackupAt(exportedAt);
        const summary = summarizeBackup(backup);
        const localImages =
          summary.localImageCount > 0 ? `、${summary.localImageCount} 张本地图片` : '';
        setBackupMessage({
          tone: 'ok',
          text: `已导出：${summary.pageCount} 页、${summary.shortcutCount} 个快捷方式${localImages}。`,
        });
      }
    } catch (error) {
      setBackupMessage({ tone: 'error', text: `导出失败：${(error as Error).message}` });
    } finally {
      setBackupBusy(false);
    }
  };

  const handleImportFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setBackupMessage(null);
    if (file.size > MAX_BACKUP_FILE_BYTES) {
      const maxMb = Math.round(MAX_BACKUP_FILE_BYTES / (1024 * 1024));
      setBackupMessage({
        tone: 'error',
        text: `导入失败：备份文件过大（最大支持 ${maxMb} MB）`,
      });
      return;
    }
    try {
      const backup = parseBackup(await file.text());
      setIsPasteOpen(false);
      await openPreview(backup, 'file');
    } catch (error) {
      setBackupMessage({ tone: 'error', text: `导入失败：${(error as Error).message}` });
    }
  };

  const handleCopyConfigJson = async () => {
    setBackupBusy(true);
    setBackupMessage(null);
    try {
      const backup = await createBackup(getFallbackEnvelope, { includeLocalWallpapers: false });
      await copyTextToClipboard(JSON.stringify(backup));
      const exportedAt = await recordLastBackupAt(backup.exportedAt);
      setLastBackupAt(exportedAt);
      const summary = summarizeBackup(backup);
      setBackupMessage({
        tone: 'ok',
        text: `已复制配置文本（${summary.pageCount} 页、${summary.shortcutCount} 个快捷方式，不含本地图片）。`,
      });
    } catch (error) {
      setBackupMessage({ tone: 'error', text: `复制失败：${(error as Error).message}` });
    } finally {
      setBackupBusy(false);
    }
  };

  const handleParsePastedJson = async () => {
    const trimmed = pasteText.trim();
    if (!trimmed) {
      setBackupMessage({ tone: 'error', text: '请先粘贴配置文本内容' });
      return;
    }
    setBackupMessage(null);
    try {
      const backup = parseBackup(trimmed);
      setIsPasteOpen(false);
      setPasteText('');
      await openPreview(backup, 'json');
    } catch (error) {
      setBackupMessage({ tone: 'error', text: `解析失败：${(error as Error).message}` });
    }
  };

  const handleConfirmRestore = async () => {
    if (!pendingImport) return;
    setBackupBusy(true);
    setBackupMessage(null);
    try {
      await restoreBackup(pendingImport.backup, {
        mode: restoreMode,
        scope: overwriteScope,
        fallbackEnvelope: getFallbackEnvelope,
        saveSnapshot: true,
      });
      window.location.reload();
    } catch (error) {
      setBackupMessage({ tone: 'error', text: `导入失败：${(error as Error).message}` });
      setBackupBusy(false);
    }
  };

  const handleRollback = async () => {
    setBackupBusy(true);
    setBackupMessage(null);
    try {
      const restored = await rollbackLastRestore();
      if (!restored) {
        setRollbackSnapshot(null);
        setBackupMessage({ tone: 'error', text: '没有可撤销的导入快照' });
        setBackupBusy(false);
        return;
      }
      window.location.reload();
    } catch (error) {
      setBackupMessage({ tone: 'error', text: `撤销失败：${(error as Error).message}` });
      setBackupBusy(false);
    }
  };

  const hasSelectedOverwriteScope =
    overwriteScope.layout || overwriteScope.settings || overwriteScope.wallpapers;
  const confirmDisabled =
    backupBusy || (restoreMode === 'overwrite' && !hasSelectedOverwriteScope);

  return (
    <div className="flex flex-col gap-6">
      <SettingsSection title="备份状态" testId="data-section-status">
        <StatusRow testId="backup-freshness-row">
          <span className="text-zinc-600 dark:text-zinc-300">
            上次备份：{formatBackupFreshness(lastBackupAt)}
          </span>
        </StatusRow>
        {rollbackSnapshot && (
          <StatusRow
            testId="backup-rollback-row"
            action={
              <button
                type="button"
                data-testid="backup-rollback-button"
                onClick={() => void handleRollback()}
                disabled={backupBusy}
                className={`${statusActionClass} bg-amber-500/15 text-amber-700 hover:bg-amber-500/20 disabled:opacity-50 dark:text-amber-300`}
              >
                <RotateCcw size={12} />
                <span>撤销上次导入</span>
              </button>
            }
          >
            <span className="text-amber-700 dark:text-amber-300">
              已保存导入前快照（{formatBackupFreshness(rollbackSnapshot.createdAt)}）
            </span>
          </StatusRow>
        )}
        {backupMessage && (
          <HintText
            testId="backup-message"
            tone={backupMessage.tone === 'ok' ? 'success' : 'error'}
          >
            {backupMessage.text}
          </HintText>
        )}
      </SettingsSection>

      {pendingImport && (
        <SettingsSection title="导入预览" testId="data-section-preview">
          <SettingsCard testId="backup-preview-card">
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-sm font-medium text-zinc-800 dark:text-zinc-100">
                {pendingImport.source === 'file' ? '备份文件预览' : '配置文本预览'}
              </span>
              <span
                data-testid="backup-preview-exported-at"
                className="text-xs tabular-nums text-zinc-500 dark:text-zinc-400"
              >
                导出时间：{formatExportedAt(pendingImport.incoming.exportedAt)}
              </span>
            </div>

            <div
              data-testid="backup-preview-counts"
              className="grid grid-cols-3 gap-x-2 gap-y-1.5 rounded-[10px] bg-black/[0.03] px-3 py-2.5 text-xs dark:bg-white/[0.04]"
            >
              <span className="font-medium text-zinc-500 dark:text-zinc-400">项目</span>
              <span className="text-right font-medium text-zinc-500 dark:text-zinc-400">当前</span>
              <span className="text-right font-medium text-zinc-500 dark:text-zinc-400">备份</span>

              <span className="text-zinc-700 dark:text-zinc-200">页面</span>
              <span
                data-testid="preview-current-pages"
                className="text-right tabular-nums text-zinc-700 dark:text-zinc-200"
              >
                {pendingImport.current.pageCount}
              </span>
              <span
                data-testid="preview-incoming-pages"
                className="text-right tabular-nums text-zinc-900 dark:text-white"
              >
                {pendingImport.incoming.pageCount}
              </span>

              <span className="text-zinc-700 dark:text-zinc-200">快捷方式</span>
              <span
                data-testid="preview-current-shortcuts"
                className="text-right tabular-nums text-zinc-700 dark:text-zinc-200"
              >
                {pendingImport.current.shortcutCount}
              </span>
              <span
                data-testid="preview-incoming-shortcuts"
                className="text-right tabular-nums text-zinc-900 dark:text-white"
              >
                {pendingImport.incoming.shortcutCount}
              </span>

              <span className="text-zinc-700 dark:text-zinc-200">本地图片</span>
              <span
                data-testid="preview-current-local-images"
                className="text-right tabular-nums text-zinc-700 dark:text-zinc-200"
              >
                {pendingImport.current.localImageCount}
              </span>
              <span
                data-testid="preview-incoming-local-images"
                className="text-right tabular-nums text-zinc-900 dark:text-white"
              >
                {pendingImport.incoming.localImageCount}
              </span>

              <span className="text-zinc-700 dark:text-zinc-200">收藏壁纸</span>
              <span
                data-testid="preview-current-favorites"
                className="text-right tabular-nums text-zinc-700 dark:text-zinc-200"
              >
                {pendingImport.current.favoriteCount}
              </span>
              <span
                data-testid="preview-incoming-favorites"
                className="text-right tabular-nums text-zinc-900 dark:text-white"
              >
                {pendingImport.incoming.favoriteCount}
              </span>
            </div>

            <SettingsBlock label="恢复方式">
              <SegmentedControl
                value={restoreMode}
                options={RESTORE_MODES}
                onChange={setRestoreMode}
                testIdPrefix="restore-mode"
                ariaLabel="恢复方式"
              />
            </SettingsBlock>

            {restoreMode === 'overwrite' ? (
              <>
                <SettingsRow
                  label="布局与快捷方式"
                  htmlFor="restore-scope-layout"
                  control={
                    <Switch
                      id="restore-scope-layout"
                      testId="restore-scope-layout"
                      checked={overwriteScope.layout}
                      onChange={(layout) => setOverwriteScope((prev) => ({ ...prev, layout }))}
                    />
                  }
                />
                <SettingsRow
                  label="通用与组件设置"
                  htmlFor="restore-scope-settings"
                  control={
                    <Switch
                      id="restore-scope-settings"
                      testId="restore-scope-settings"
                      checked={overwriteScope.settings}
                      onChange={(settings) => setOverwriteScope((prev) => ({ ...prev, settings }))}
                    />
                  }
                />
                <SettingsRow
                  label="壁纸与收藏"
                  htmlFor="restore-scope-wallpapers"
                  control={
                    <Switch
                      id="restore-scope-wallpapers"
                      testId="restore-scope-wallpapers"
                      checked={overwriteScope.wallpapers}
                      onChange={(wallpapers) =>
                        setOverwriteScope((prev) => ({ ...prev, wallpapers }))
                      }
                    />
                  }
                />
                <HintText>导入前会自动保存当前状态快照，恢复后可随时一键撤销。</HintText>
              </>
            ) : (
              <HintText>
                仅合并新快捷方式与文件夹内容，自动去重并放入空位，保留当前组件、设置与本地壁纸。
              </HintText>
            )}

            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                data-testid="backup-preview-cancel"
                onClick={() => setPendingImport(null)}
                disabled={backupBusy}
                className="flex items-center justify-center rounded-[10px] bg-zinc-100 py-2 text-sm font-medium text-zinc-700 transition-colors hover:bg-zinc-200 disabled:opacity-50 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
              >
                取消
              </button>
              <button
                type="button"
                data-testid="backup-preview-confirm"
                onClick={() => void handleConfirmRestore()}
                disabled={confirmDisabled}
                className="flex items-center justify-center rounded-[10px] bg-[var(--accent)] py-2 text-sm font-medium text-white transition-[filter,opacity] hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-50"
              >
                确认导入
              </button>
            </div>
          </SettingsCard>
        </SettingsSection>
      )}

      <SettingsSection title="文件备份" testId="data-section-file">
        <HintText>
          {
            '导出快捷方式、文件夹、页面布局、搜索与设置（含本地壁纸）到一个 JSON 文件。移动扩展目录或重装扩展后，用“导入备份”即可恢复。'
          }
        </HintText>
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            aria-label="导出备份"
            onClick={() => void handleExportBackup()}
            disabled={backupBusy}
            className="flex items-center justify-center gap-2 rounded-[10px] bg-[var(--accent)] py-2.5 text-sm font-medium text-white transition-[filter,opacity] hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Download size={16} />
            <span>导出备份</span>
          </button>
          <button
            type="button"
            aria-label="导入备份"
            onClick={() => backupInputRef.current?.click()}
            disabled={backupBusy}
            className="flex items-center justify-center gap-2 rounded-[10px] bg-zinc-100 py-2.5 text-sm font-medium text-zinc-700 transition-colors hover:bg-zinc-200 disabled:opacity-50 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
          >
            <FileUp size={16} />
            <span>导入备份</span>
          </button>
        </div>
        <input
          ref={backupInputRef}
          type="file"
          aria-label="选择备份文件"
          accept="application/json,.json"
          className="hidden"
          onChange={handleImportFile}
        />
      </SettingsSection>

      <SettingsSection title="快速配置传输" testId="data-section-quick">
        <HintText>
          仅包含布局、快捷方式、设置与壁纸收藏元数据，不含本地图片，适合跨设备快速迁移。
        </HintText>
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            data-testid="backup-copy-json"
            aria-label="复制配置文本"
            onClick={() => void handleCopyConfigJson()}
            disabled={backupBusy}
            className="flex items-center justify-center gap-2 rounded-[10px] bg-zinc-100 py-2.5 text-sm font-medium text-zinc-700 transition-colors hover:bg-zinc-200 disabled:opacity-50 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
          >
            <ClipboardCopy size={16} />
            <span>复制配置文本</span>
          </button>
          <button
            type="button"
            data-testid="backup-paste-json-toggle"
            aria-label="粘贴配置文本"
            onClick={() => {
              setBackupMessage(null);
              setIsPasteOpen((prev) => !prev);
            }}
            disabled={backupBusy}
            className="flex items-center justify-center gap-2 rounded-[10px] bg-zinc-100 py-2.5 text-sm font-medium text-zinc-700 transition-colors hover:bg-zinc-200 disabled:opacity-50 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
          >
            <ClipboardPaste size={16} />
            <span>粘贴配置文本</span>
          </button>
        </div>

        {isPasteOpen && (
          <SettingsCard testId="backup-paste-card">
            <SettingsBlock
              label="配置文本"
              htmlFor="backup-paste-input"
              hint="粘贴从其他设备复制的配置文本，解析后可预览并选择覆盖或合并。"
            >
              <textarea
                id="backup-paste-input"
                data-testid="backup-paste-input"
                aria-label="配置文本"
                rows={4}
                value={pasteText}
                onChange={(event) => setPasteText(event.target.value)}
                placeholder="粘贴配置文本…"
                className={`${inputClass} resize-y font-mono text-xs`}
              />
            </SettingsBlock>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                data-testid="backup-paste-cancel"
                onClick={() => {
                  setIsPasteOpen(false);
                  setPasteText('');
                }}
                disabled={backupBusy}
                className="flex items-center justify-center rounded-[10px] bg-zinc-100 py-2 text-sm font-medium text-zinc-700 transition-colors hover:bg-zinc-200 disabled:opacity-50 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
              >
                取消
              </button>
              <button
                type="button"
                data-testid="backup-paste-parse"
                onClick={() => void handleParsePastedJson()}
                disabled={backupBusy}
                className="flex items-center justify-center rounded-[10px] bg-[var(--accent)] py-2 text-sm font-medium text-white transition-[filter,opacity] hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-50"
              >
                解析预览
              </button>
            </div>
          </SettingsCard>
        )}
      </SettingsSection>

      <SettingsSection title="浏览器书签导入" testId="data-section-bookmarks">
        <HintText>
          支持导入 Edge、Chrome、Firefox、Safari 导出的书签 HTML 文件（可在浏览器书签管理器中选择“导出书签”获取）。
        </HintText>
        <button
          type="button"
          data-testid="bookmarks-import-button"
          onClick={() => bookmarksInputRef.current?.click()}
          disabled={backupBusy}
          className="flex w-full items-center justify-center gap-2 rounded-[10px] bg-[var(--accent)] py-2.5 text-sm font-medium text-white transition-[filter,opacity] hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <BookMarked size={16} />
          <span>导入书签 HTML</span>
        </button>
        <input
          ref={bookmarksInputRef}
          type="file"
          data-testid="bookmarks-file-input"
          accept=".html,.htm,text/html"
          className="hidden"
          onChange={handleImportBookmarksFile}
        />

        {bookmarksMessage && (
          <HintText
            testId="bookmarks-message"
            tone={bookmarksMessage.tone === 'ok' ? 'success' : 'error'}
          >
            {bookmarksMessage.text}
          </HintText>
        )}

        {pendingBookmarks && bookmarkPreview && (
          <SettingsCard testId="bookmarks-preview-card">
            <div className="flex items-baseline justify-between gap-2">
              <span className="min-w-0 truncate text-sm font-medium text-zinc-800 dark:text-zinc-100">
                {pendingBookmarks.fileName || '书签文件预览'}
              </span>
              <span
                data-testid="bookmarks-preview-discovered"
                className="shrink-0 text-xs tabular-nums text-zinc-500 dark:text-zinc-400"
              >
                {pendingBookmarks.parsed.folders.length} 个文件夹 ·{' '}
                {pendingBookmarks.parsed.totalLinks} 条书签
              </span>
            </div>

            <div
              data-testid="bookmarks-preview-counts"
              className="grid grid-cols-3 gap-x-2 gap-y-1.5 rounded-[10px] bg-black/[0.03] px-3 py-2.5 text-xs dark:bg-white/[0.04]"
            >
              <span className="font-medium text-zinc-500 dark:text-zinc-400">已选文件夹</span>
              <span className="text-right font-medium text-zinc-500 dark:text-zinc-400">新增书签</span>
              <span className="text-right font-medium text-zinc-500 dark:text-zinc-400">重复跳过</span>

              <span
                data-testid="bookmarks-preview-selected-folders"
                className="tabular-nums text-zinc-900 dark:text-white"
              >
                {bookmarkPreview.selectedFolderCount}
              </span>
              <span
                data-testid="bookmarks-preview-new"
                className="text-right tabular-nums text-emerald-600 dark:text-emerald-400"
              >
                {bookmarkPreview.newLinkCount}
              </span>
              <span
                data-testid="bookmarks-preview-duplicates"
                className="text-right tabular-nums text-zinc-700 dark:text-zinc-200"
              >
                {bookmarkPreview.duplicateCount}
              </span>
            </div>

            <SettingsBlock label="导入方式">
              <SegmentedControl
                value={bookmarkMode}
                options={BOOKMARK_IMPORT_MODES}
                onChange={setBookmarkMode}
                testIdPrefix="bookmarks-mode"
                ariaLabel="书签导入方式"
              />
            </SettingsBlock>

            <SettingsBlock
              label="选择文件夹"
              labelRight={
                <button
                  type="button"
                  data-testid="bookmarks-toggle-all"
                  onClick={handleToggleAllBookmarkFolders}
                  className="text-xs text-[var(--accent)] hover:underline"
                >
                  {selectedBookmarkFolders.size === pendingBookmarks.parsed.folders.length
                    ? '取消全选'
                    : '全选'}
                </button>
              }
            >
              <div
                data-testid="bookmarks-folder-list"
                className="flex max-h-44 flex-col gap-1 overflow-y-auto rounded-[10px] bg-black/[0.03] p-2 dark:bg-white/[0.04]"
              >
                {pendingBookmarks.parsed.folders.map((folder) => {
                  const checked = selectedBookmarkFolders.has(folder.id);
                  const displayName = folder.path.join(' / ');
                  return (
                    <label
                      key={folder.id}
                      className="flex cursor-pointer items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-xs transition-colors hover:bg-black/[0.04] dark:hover:bg-white/[0.06]"
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <input
                          type="checkbox"
                          data-testid={`bookmarks-folder-checkbox-${folder.id}`}
                          checked={checked}
                          onChange={() => handleToggleBookmarkFolder(folder.id)}
                          className="h-3.5 w-3.5 shrink-0 rounded accent-[var(--accent)]"
                        />
                        <span
                          title={displayName}
                          className="min-w-0 truncate text-zinc-700 dark:text-zinc-200"
                        >
                          {displayName}
                        </span>
                      </span>
                      <span className="shrink-0 tabular-nums text-zinc-500 dark:text-zinc-400">
                        {folder.links.length} 个
                      </span>
                    </label>
                  );
                })}
              </div>
            </SettingsBlock>

            {bookmarkPreview.skippedFullCount > 0 ? (
              <HintText tone="warning" testId="bookmarks-preview-full-warning">
                网格空位不足，将有 {bookmarkPreview.skippedFullCount}{' '}
                {bookmarkMode === 'folders' ? '个文件夹' : '个快捷方式'}无法导入。
              </HintText>
            ) : (
              <HintText>
                {bookmarkMode === 'folders'
                  ? '每个已选文件夹将合并为一个桌面文件夹，导入前自动保存快照并保留现有组件、设置与壁纸。'
                  : '所有已选书签将展开为独立快捷方式并放入空位，导入前自动保存快照并保留现有组件、设置与壁纸。'}
              </HintText>
            )}

            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                data-testid="bookmarks-preview-cancel"
                onClick={() => setPendingBookmarks(null)}
                disabled={backupBusy}
                className="flex items-center justify-center rounded-[10px] bg-zinc-100 py-2 text-sm font-medium text-zinc-700 transition-colors hover:bg-zinc-200 disabled:opacity-50 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
              >
                取消
              </button>
              <button
                type="button"
                data-testid="bookmarks-preview-confirm"
                onClick={() => void handleConfirmBookmarksImport()}
                disabled={backupBusy || selectedBookmarkFolders.size === 0}
                className="flex items-center justify-center rounded-[10px] bg-[var(--accent)] py-2 text-sm font-medium text-white transition-[filter,opacity] hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-50"
              >
                确认导入
              </button>
            </div>
          </SettingsCard>
        )}
      </SettingsSection>
    </div>
  );
}
