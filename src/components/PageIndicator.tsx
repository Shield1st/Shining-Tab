import { Plus, Minus } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { useLayoutStore, MAX_PAGES } from '../store/layoutStore';
import { motion, AnimatePresence } from 'framer-motion';
import clsx from 'clsx';

export function PageIndicator() {
    const {
        totalPages,
        currentPage,
        setCurrentPage,
        addPage,
        isEditMode,
        isZenMode,
        toggleDeletePageDialog,
        hasNonPinnedItems
    } = useLayoutStore(
        useShallow((state) => ({
            totalPages: state.pages.length,
            currentPage: state.currentPage,
            setCurrentPage: state.setCurrentPage,
            addPage: state.addPage,
            isEditMode: state.isEditMode,
            isZenMode: state.isZenMode,
            toggleDeletePageDialog: state.toggleDeletePageDialog,
            hasNonPinnedItems: state.hasNonPinnedItems,
        })),
    );

    const canAddPage = totalPages < MAX_PAGES;
    const canRemovePage = totalPages > 1 && currentPage !== 0;

    const handleRemovePage = () => {
        if (hasNonPinnedItems(currentPage)) {
            toggleDeletePageDialog();
        } else {
            const { removePage } = useLayoutStore.getState();
            removePage(currentPage);
        }
    };

    // Don't show anything in Zen mode, or if only 1 page and not in edit mode
    if (isZenMode || (totalPages === 1 && !isEditMode)) {
        return null;
    }

    return (
        <div
            data-testid="page-indicator"
            className="fixed bottom-8 left-1/2 -translate-x-1/2 z-50"
        >
            <motion.div
                data-testid="page-indicator-pill"
                initial={{ y: 20, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                className="flex items-center gap-3 px-4 py-2.5 rounded-full bg-white/60 dark:bg-black/40 backdrop-blur-xl border border-white/40 dark:border-white/10 shadow-lg"
            >
                {/* Page Dots - only show if more than 1 page */}
                {totalPages > 1 && (
                    <div className="flex items-center gap-2">
                        {Array.from({ length: totalPages }, (_, index) => (
                            <button
                                key={index}
                                data-testid={`page-indicator-dot-${index}`}
                                data-active={currentPage === index ? 'true' : 'false'}
                                onClick={() => setCurrentPage(index)}
                                className={clsx(
                                    "w-2.5 h-2.5 rounded-full transition-all duration-300",
                                    currentPage === index
                                        ? "bg-indigo-500 scale-125 shadow-md"
                                        : "bg-zinc-400/50 dark:bg-white/30 hover:bg-zinc-500 dark:hover:bg-white/50"
                                )}
                            />
                        ))}
                    </div>
                )}

                {/* Edit Mode: Add/Remove Page Buttons with + - icons */}
                <AnimatePresence>
                    {isEditMode && (
                        <motion.div
                            initial={{ width: 0, opacity: 0 }}
                            animate={{ width: 'auto', opacity: 1 }}
                            exit={{ width: 0, opacity: 0 }}
                            className={clsx(
                                "flex items-center gap-1 overflow-hidden",
                                totalPages > 1 && "ml-2 pl-2 border-l border-zinc-300/50 dark:border-white/20"
                            )}
                        >
                            {/* Remove Page Button */}
                            <button
                                onClick={handleRemovePage}
                                disabled={!canRemovePage}
                                className={clsx(
                                    "p-1.5 rounded-full transition-all",
                                    !canRemovePage
                                        ? "cursor-not-allowed text-zinc-400/70 dark:text-white/25"
                                        : "hover:bg-red-100 dark:hover:bg-red-500/20 text-red-500 active:scale-90"
                                )}
                                title="删除当前页"
                            >
                                <Minus size={16} />
                            </button>

                            {/* Add Page Button */}
                            <button
                                onClick={addPage}
                                disabled={!canAddPage}
                                className={clsx(
                                    "p-1.5 rounded-full transition-all",
                                    !canAddPage
                                        ? "cursor-not-allowed text-zinc-400/70 dark:text-white/25"
                                        : "hover:bg-indigo-100 dark:hover:bg-indigo-500/20 text-indigo-500 active:scale-90"
                                )}
                                title="添加新页面"
                            >
                                <Plus size={16} />
                            </button>
                        </motion.div>
                    )}
                </AnimatePresence>
            </motion.div>

            {/* Page Number Text - only show if more than 1 page */}
            {totalPages > 1 && (
                <div className="text-center mt-2 text-xs font-medium text-zinc-500 dark:text-white/50">
                    {currentPage + 1} / {totalPages}
                </div>
            )}
        </div>
    );
}
