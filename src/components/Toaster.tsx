import clsx from 'clsx';
import { useToastStore } from '../store/toastStore';

export function Toaster() {
  const toasts = useToastStore((state) => state.toasts);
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
            'pointer-events-auto rounded-full px-4 py-2 text-sm text-white shadow-lg backdrop-blur-md',
            item.tone === 'error' ? 'bg-red-600/85' : 'bg-zinc-900/80',
          )}
        >
          {item.message}
        </div>
      ))}
    </div>
  );
}
