import { useCallback } from 'react';
import { AlertTriangle } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { useLayoutStore } from '../store/layoutStore';
import { Z_INDEX } from '../utils/overlayGuard';
import { getPageDisplayName } from '../utils/workspacePages';
import { WorkspaceIcon } from './WorkspaceIcon';
import { GlassModal } from './ui/GlassModal';

export function DeletePageDialog() {
  const {
    isDeletePageDialogOpen,
    toggleDeletePageDialog,
    removePage,
    currentPage,
    pageMeta,
  } = useLayoutStore(
    useShallow((state) => ({
      isDeletePageDialogOpen: state.isDeletePageDialogOpen,
      toggleDeletePageDialog: state.toggleDeletePageDialog,
      removePage: state.removePage,
      currentPage: state.currentPage,
      pageMeta: state.pageMeta,
    })),
  );

  const handleClose = useCallback(() => {
    if (useLayoutStore.getState().isDeletePageDialogOpen) {
      toggleDeletePageDialog();
    }
  }, [toggleDeletePageDialog]);

  const pageName = getPageDisplayName(currentPage, pageMeta);
  const pageIcon = pageMeta[currentPage]?.icon;

  const handleConfirm = () => {
    removePage(currentPage);
  };

  return (
    <GlassModal
      open={isDeletePageDialogOpen}
      onClose={handleClose}
      layer="delete-page-dialog"
      zIndex={Z_INDEX.dialog}
      maxWidthClassName="max-w-sm"
      title="删除页面"
      titleIcon={
        <div className="rounded-full bg-amber-100/90 p-2 dark:bg-amber-500/20">
          <AlertTriangle size={18} className="text-amber-600 dark:text-amber-400" />
        </div>
      }
      headerClassName="border-b border-slate-200/55 pb-4 dark:border-white/10"
      bodyClassName="px-6 py-4"
      footer={
        <>
          <button
            type="button"
            onClick={handleClose}
            className="flex-1 rounded-xl border border-slate-200/65 bg-white/60 px-4 py-2 text-sm font-medium text-zinc-700 transition-colors hover:bg-white/85 dark:border-white/10 dark:bg-white/10 dark:text-zinc-200 dark:hover:bg-white/15"
          >
            取消
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            className="flex-1 rounded-xl bg-red-500 px-4 py-2 text-sm font-medium text-white shadow-sm shadow-red-500/25 transition-colors hover:bg-red-600"
          >
            删除
          </button>
        </>
      }
    >
      {pageIcon && (
        <div
          data-testid="delete-page-identity"
          className="mb-3 inline-flex items-center gap-1.5 rounded-full border border-white/60 bg-white/60 px-2.5 py-1 text-xs font-medium text-zinc-700 dark:border-white/10 dark:bg-white/10 dark:text-zinc-200"
        >
          <WorkspaceIcon icon={pageIcon} size={14} />
          <span>{pageName}</span>
        </div>
      )}
      <p className="text-sm text-zinc-700 dark:text-zinc-200">
        删除「{pageName}」后，该页面上的所有组件都将被永久删除。
      </p>
      <p className="mt-2 text-sm text-zinc-500 dark:text-zinc-400">
        此操作无法撤销。
      </p>
    </GlassModal>
  );
}
