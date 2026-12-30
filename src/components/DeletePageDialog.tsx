import { AlertTriangle, X } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import clsx from 'clsx';
import { useLayoutStore } from '../store/layoutStore';
import { Z_INDEX, useOverlayEscape } from '../utils/overlayGuard';
import { getPageDisplayName } from '../utils/workspacePages';
import { WorkspaceIcon } from './WorkspaceIcon';
import { useAnimatedPresence } from '../hooks/useAnimatedPresence';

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

    useOverlayEscape('delete-page-dialog', isDeletePageDialogOpen, () => {
        if (useLayoutStore.getState().isDeletePageDialogOpen) {
            toggleDeletePageDialog();
        }
    });

    const pageName = getPageDisplayName(currentPage, pageMeta);
    const pageIcon = pageMeta[currentPage]?.icon;
    const { shouldRender, isVisible } = useAnimatedPresence(isDeletePageDialogOpen, 180);

    const handleConfirm = () => {
        removePage(currentPage);
    };

    if (!shouldRender) {
        return null;
    }

    return (
        <>
            {/* Backdrop */}
            <div
                onClick={toggleDeletePageDialog}
                style={{ zIndex: Z_INDEX.dialog }}
                className={clsx(
                    'fixed inset-0 bg-black/50 backdrop-blur-sm transition-opacity duration-200 ease-out motion-reduce:transition-none',
                    isVisible ? 'opacity-100' : 'pointer-events-none opacity-0',
                )}
            />

            {/* Dialog */}
            <div
                role="dialog"
                aria-modal="true"
                aria-label="删除页面"
                data-overlay-surface
                style={{ zIndex: Z_INDEX.dialog + 1 }}
                className={clsx(
                    'fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[90%] max-w-sm transition-[transform,opacity] duration-200 ease-out motion-reduce:transition-none',
                    isVisible ? 'scale-100 opacity-100' : 'pointer-events-none scale-90 opacity-0',
                )}
            >
                        <div className="bg-white dark:bg-zinc-900 rounded-2xl shadow-2xl border border-zinc-200 dark:border-zinc-700 overflow-hidden">
                            {/* Header */}
                            <div className="flex items-center gap-3 px-5 py-4 border-b border-zinc-100 dark:border-zinc-800">
                                <div className="p-2 rounded-full bg-amber-100 dark:bg-amber-500/20">
                                    <AlertTriangle size={20} className="text-amber-600 dark:text-amber-400" />
                                </div>
                                <h3 className="text-lg font-semibold text-zinc-800 dark:text-white">
                                    删除页面
                                </h3>
                                <button
                                    type="button"
                                    onClick={toggleDeletePageDialog}
                                    title="关闭"
                                    aria-label="关闭"
                                    className="ml-auto p-1.5 rounded-full hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
                                >
                                    <X size={18} className="text-zinc-500" />
                                </button>
                            </div>

                            {/* Content */}
                            <div className="px-5 py-4">
                                {pageIcon && (
                                    <div
                                        data-testid="delete-page-identity"
                                        className="mb-3 inline-flex items-center gap-1.5 rounded-full border border-zinc-200/80 bg-zinc-100/80 px-2.5 py-1 text-xs font-medium text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
                                    >
                                        <WorkspaceIcon icon={pageIcon} size={14} />
                                        <span>{pageName}</span>
                                    </div>
                                )}
                                <p className="text-sm text-zinc-600 dark:text-zinc-300">
                                    删除「{pageName}」后，该页面上的所有组件都将被永久删除。
                                </p>
                                <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-2">
                                    此操作无法撤销。
                                </p>
                            </div>

                            {/* Actions */}
                            <div className="flex gap-3 px-5 py-4 bg-zinc-50 dark:bg-zinc-800/50">
                                <button
                                    onClick={toggleDeletePageDialog}
                                    className="flex-1 px-4 py-2.5 rounded-xl text-sm font-medium text-zinc-700 dark:text-zinc-300 bg-zinc-200/50 dark:bg-zinc-700 hover:bg-zinc-300/50 dark:hover:bg-zinc-600 transition-colors"
                                >
                                    取消
                                </button>
                                <button
                                    onClick={handleConfirm}
                                    className="flex-1 px-4 py-2.5 rounded-xl text-sm font-medium text-white bg-red-500 hover:bg-red-600 transition-colors"
                                >
                                    删除
                                </button>
                            </div>
                        </div>
                    </div>
        </>
    );
}
