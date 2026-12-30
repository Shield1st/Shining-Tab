import clsx from 'clsx';
import { useShallow } from 'zustand/react/shallow';
import { useLayoutStore } from '../store/layoutStore';
import { useToastStore } from '../store/toastStore';
import { Z_INDEX } from '../utils/overlayGuard';
import { hasCustomPageMeta } from '../utils/workspacePages';

export function Toaster() {
  const toasts = useToastStore((state) => state.toasts);
  const remove = useToastStore((state) => state.remove);
  const { totalPages, firstPageMeta, isEditMode, isZenMode, pageSwitcherPosition } = useLayoutStore(
    useShallow((state) => ({
      totalPages: state.pages.length,
      firstPageMeta: state.pageMeta[0],
      isEditMode: state.isEditMode,
      isZenMode: state.isZenMode,
      pageSwitcherPosition: state.appearance.pageSwitcherPosition,
    })),
  );

  if (toasts.length === 0) return null;

  const isBottomPageIndicatorVisible =
    !isZenMode &&
    pageSwitcherPosition !== 'top' &&
    (totalPages > 1 || hasCustomPageMeta(firstPageMeta) || isEditMode);

  return (
    <div
      data-testid="toaster"
      style={{ zIndex: Z_INDEX.toast }}
      className={clsx(
        'pointer-events-none fixed left-1/2 flex -translate-x-1/2 flex-col items-center gap-2',
        isBottomPageIndicatorVisible ? 'bottom-28' : 'bottom-6',
      )}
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
