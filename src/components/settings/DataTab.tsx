import { useRef, useState } from 'react';
import { Download, FileUp } from 'lucide-react';
import { useLayoutStore } from '../../store/layoutStore';
import {
  createBackup,
  parseBackup,
  restoreBackup,
  saveBackupToDisk,
  summarizeBackup,
} from '../../utils/backup';
import { HintText } from './ui/HintText';

export function DataTab() {
  const backupInputRef = useRef<HTMLInputElement>(null);
  const [backupBusy, setBackupBusy] = useState(false);
  const [backupMessage, setBackupMessage] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);

  const handleExportBackup = async () => {
    setBackupBusy(true);
    setBackupMessage(null);
    try {
      const backup = await createBackup(() => {
        const options = useLayoutStore.persist.getOptions();
        const state = options.partialize
          ? options.partialize(useLayoutStore.getState())
          : useLayoutStore.getState();
        return { state: state as Record<string, unknown>, version: options.version };
      });
      const saved = await saveBackupToDisk(backup);
      if (saved) {
        const summary = summarizeBackup(backup);
        const localImages = summary.localImageCount > 0 ? `、${summary.localImageCount} 张本地图片` : '';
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

  const handleImportBackup = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setBackupMessage(null);
    try {
      const backup = parseBackup(await file.text());
      const summary = summarizeBackup(backup);
      const exportedAt = summary.exportedAt ? new Date(summary.exportedAt).toLocaleString() : '未知时间';
      const confirmed = window.confirm(
        `将用备份覆盖当前所有数据：\n\n` +
          `导出时间：${exportedAt}\n` +
          `页面：${summary.pageCount} 页\n` +
          `快捷方式：${summary.shortcutCount} 个\n` +
          `本地图片：${summary.localImageCount} 张\n` +
          `收藏壁纸：${summary.favoriteCount} 张\n\n` +
          `当前数据会被替换，确定导入吗？`,
      );
      if (!confirmed) return;

      setBackupBusy(true);
      await restoreBackup(backup);
      window.location.reload();
    } catch (error) {
      setBackupMessage({ tone: 'error', text: `导入失败：${(error as Error).message}` });
      setBackupBusy(false);
    }
  };

  return (
    <div data-settings-body className="flex flex-col gap-3">
      <HintText>
        {'导出快捷方式、文件夹、页面布局、搜索与设置（含本地壁纸）到一个 JSON 文件。移动扩展目录或重装扩展后，用“导入备份”即可恢复。'}
      </HintText>
      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => void handleExportBackup()}
          disabled={backupBusy}
          className="flex items-center justify-center gap-2 rounded-[10px] bg-indigo-600 py-2.5 text-sm font-medium text-white transition-colors hover:bg-indigo-500 disabled:opacity-50"
        >
          <Download size={16} />
          <span>导出备份</span>
        </button>
        <button
          type="button"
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
        accept="application/json,.json"
        className="hidden"
        onChange={handleImportBackup}
      />
      {backupMessage && (
        <HintText tone={backupMessage.tone === 'ok' ? 'success' : 'error'}>
          {backupMessage.text}
        </HintText>
      )}
    </div>
  );
}
