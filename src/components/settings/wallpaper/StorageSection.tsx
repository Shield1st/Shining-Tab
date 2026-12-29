import { Trash2 } from 'lucide-react';
import { wallpaperEngine } from '../../../wallpaper';
import { SettingsRow } from '../ui/SettingsRow';
import { SettingsSection } from '../ui/SettingsSection';
import { smallButtonClass } from '../ui/styles';

interface StorageSectionProps {
  count: number;
  bytes: number;
  refresh: () => Promise<void>;
}

export function StorageSection({ count, bytes, refresh }: StorageSectionProps) {
  const cacheMb = (bytes / (1024 * 1024)).toFixed(1);
  return (
    <SettingsSection title="存储" testId="wallpaper-section-storage">
      <SettingsRow
        label={<span data-testid="cache-stats">已缓存 {count} 张，共 {cacheMb} MB</span>}
        control={
          <button
            type="button"
            onClick={() => {
              if (!window.confirm('将删除已下载的壁纸（收藏和本地图片保留），确定吗？')) return;
              void wallpaperEngine.clearCache().then(() => refresh());
            }}
            className={smallButtonClass}
          >
            <Trash2 size={13} />
            清理缓存
          </button>
        }
      />
    </SettingsSection>
  );
}
