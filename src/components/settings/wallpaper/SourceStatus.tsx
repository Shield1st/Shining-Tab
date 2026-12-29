import { RotateCw } from 'lucide-react';
import { StatusRow, statusActionClass } from '../ui/StatusRow';

const relative = (timestamp: number) => {
  const minutes = Math.max(0, Math.floor((Date.now() - timestamp) / 60000));
  if (minutes < 1) return '刚刚';
  if (minutes < 60) return `${minutes} 分钟前`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} 小时前`;
  return `${Math.floor(hours / 24)} 天前`;
};

interface SourceStatusProps {
  prepared: number;
  failure?: { message: string; lastAt: number };
  refilling: boolean;
  onRetry: () => void;
}

/** Unified status line for the remote sources (DESIGN §13.2, §7.0 状态行). */
export function SourceStatus({ prepared, failure, refilling, onRetry }: SourceStatusProps) {
  if (refilling) {
    return (
      <StatusRow testId="source-status">
        <span className="text-zinc-500 dark:text-zinc-400">正在下载…</span>
      </StatusRow>
    );
  }
  if (failure) {
    return (
      <StatusRow
        testId="source-status"
        action={
          <button
            type="button"
            onClick={onRetry}
            className={`${statusActionClass} bg-red-500/10 text-red-600 hover:bg-red-500/15 dark:text-red-400`}
          >
            <RotateCw size={12} />
            · 重试
          </button>
        }
      >
        <span className="text-red-600 dark:text-red-400">
          上次更新失败：{failure.message}（{relative(failure.lastAt)}）
        </span>
      </StatusRow>
    );
  }
  return (
    <StatusRow testId="source-status">
      <span className="text-zinc-500 dark:text-zinc-400">已准备 {prepared} 张</span>
    </StatusRow>
  );
}
