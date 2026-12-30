import clsx from 'clsx';
import { useToastStore } from '../store/toastStore';

export function Toaster() {
  const toasts = useToastStore((state) => state.toasts);
  const remove = useToastStore((state) => state.remove);
  if (toasts.length === 0) return null;

  return (
    <div
      data-testid="toaster"
      className="pointer-events-none fixed bottom-6 left-1/2 z-[9999] flex -translate-x-1/2 flex-col items-center gap-2"
    >
      {toasts.map((item) => (
        <div
          key={item.id}
          className={clsx(
            'pointer-events-auto inline-flex items-center gap-3 rounded-full px-4 py-2 text-sm text-white shadow-lg backdrop-blur-md',
            item.tone === 'error' ? 'bg-red-600/85' : 'bg-zinc-900/80',
          )}
        >
          <span>{item.message}</span>
          {item.actionLabel && item.onAction && (
            <button
              type="button"
              data-testid="toast-action"
              onClick={() => {
                remove(item.id);
                item.onAction?.();
              }}
              className="cursor-pointer rounded-full bg-white/15 px-2.5 py-0.5 text-xs font-medium text-white transition-colors hover:bg-white/25 active:scale-95"
            >
              {item.actionLabel}
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
