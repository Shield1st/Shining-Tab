import { useRef, useState } from 'react';
import { Minus, Pencil, Plus } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { AnimatePresence, motion } from 'framer-motion';
import clsx from 'clsx';
import { Z_INDEX } from '../utils/overlayGuard';
import {
  getWorkspaceTabAriaLabel,
  getWorkspaceTabTooltip,
} from '../utils/shortcutRegistry';
import { MAX_PAGES, useLayoutStore } from '../store/layoutStore';
import { getPageDisplayName, hasCustomPageMeta } from '../utils/workspacePages';
import { WorkspaceIcon } from './WorkspaceIcon';
import { WorkspaceMetaPopover } from './WorkspaceMetaPopover';

export function PageIndicator() {
  const {
    totalPages,
    pageMeta,
    currentPage,
    setCurrentPage,
    addPage,
    isEditMode,
    isZenMode,
    toggleDeletePageDialog,
    hasNonPinnedItems,
    pageSwitcherPosition,
  } = useLayoutStore(
    useShallow((state) => ({
      totalPages: state.pages.length,
      pageMeta: state.pageMeta,
      currentPage: state.currentPage,
      setCurrentPage: state.setCurrentPage,
      addPage: state.addPage,
      isEditMode: state.isEditMode,
      isZenMode: state.isZenMode,
      toggleDeletePageDialog: state.toggleDeletePageDialog,
      hasNonPinnedItems: state.hasNonPinnedItems,
      pageSwitcherPosition: state.appearance.pageSwitcherPosition,
    })),
  );

  const [editingPageIndex, setEditingPageIndex] = useState<number | null>(null);
  const switcherNavRef = useRef<HTMLElement>(null);

  const canAddPage = totalPages < MAX_PAGES;
  const canRemovePage = totalPages > 1 && currentPage !== 0;
  const position = pageSwitcherPosition === 'top' ? 'top' : 'bottom';
  const singlePageCustomized = hasCustomPageMeta(pageMeta[0]);

  const activeEditPageIndex =
    !isZenMode && editingPageIndex !== null && editingPageIndex < totalPages
      ? editingPageIndex
      : null;

  const handleRemovePage = () => {
    setEditingPageIndex(null);
    if (hasNonPinnedItems(currentPage)) {
      toggleDeletePageDialog();
    } else {
      const { removePage } = useLayoutStore.getState();
      removePage(currentPage);
    }
  };

  // Preserve calm single-page defaults: hide in Zen mode, or on an unnamed single page outside edit mode
  // unless the user is actively editing workspace metadata.
  if (
    isZenMode ||
    (totalPages === 1 && !singlePageCustomized && !isEditMode && activeEditPageIndex === null)
  ) {
    return null;
  }

  return (
    <div
      data-testid="workspace-switcher"
      data-position={position}
      style={position === 'bottom' ? { zIndex: Z_INDEX.fixedChrome } : undefined}
      className={clsx(
        position === 'top'
          ? 'relative min-w-0 max-w-full'
          : 'fixed bottom-8 left-1/2 max-w-[calc(100vw-2rem)] -translate-x-1/2',
      )}
    >
      <div className="relative min-w-0 max-w-full">
        {activeEditPageIndex !== null && (
          <WorkspaceMetaPopover
            key={activeEditPageIndex}
            pageIndex={activeEditPageIndex}
            position={position}
            anchorRef={switcherNavRef}
            onClose={() => setEditingPageIndex(null)}
          />
        )}

        <motion.nav
          ref={switcherNavRef}
          data-testid="page-indicator"
          aria-label="工作区切换"
          initial={{ y: position === 'top' ? -12 : 16, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          className="flex min-w-0 max-w-full items-center gap-1.5 rounded-[var(--widget-radius)] border border-[var(--glass-border)] bg-[var(--glass-bg)] px-2 py-1.5 shadow-lg backdrop-blur-[length:var(--glass-blur)]"
        >
          <div
            data-testid="workspace-tab-strip"
            className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {Array.from({ length: totalPages }, (_, index) => {
              const meta = pageMeta[index];
              const label = getPageDisplayName(index, pageMeta);
              const isActive = currentPage === index;
              const tabTooltip = getWorkspaceTabTooltip(label, index);
              const tabAriaLabel = getWorkspaceTabAriaLabel(label, index);

              return (
                <button
                  key={index}
                  type="button"
                  data-testid={`workspace-tab-${index}`}
                  data-workspace-tab={index}
                  aria-label={tabAriaLabel}
                  aria-current={isActive ? 'page' : undefined}
                  title={tabTooltip}
                  onClick={() => {
                    setCurrentPage(index);
                    setEditingPageIndex(null);
                  }}
                  onDoubleClick={() => {
                    setCurrentPage(index);
                    setEditingPageIndex(index);
                  }}
                  className={clsx(
                    'inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1 text-xs font-medium transition-all duration-200 active:scale-95',
                    isActive
                      ? 'bg-white text-[var(--accent)] shadow-sm dark:bg-white/20 dark:text-white'
                      : 'text-zinc-600 hover:bg-black/5 hover:text-zinc-900 dark:text-white/70 dark:hover:bg-white/10 dark:hover:text-white',
                  )}
                >
                  {meta?.icon && <WorkspaceIcon icon={meta.icon} size={13} />}
                  <span className="max-w-[96px] truncate">{label}</span>
                </button>
              );
            })}
          </div>

          {/* Edit Mode: Rename + Add/Remove Page Buttons */}
          <AnimatePresence>
            {isEditMode && (
              <motion.div
                initial={{ width: 0, opacity: 0 }}
                animate={{ width: 'auto', opacity: 1 }}
                exit={{ width: 0, opacity: 0 }}
                className="ml-1 flex shrink-0 items-center gap-1 overflow-hidden border-l border-zinc-300/50 pl-2 dark:border-white/20"
              >
                <button
                  type="button"
                  data-testid="edit-workspace-meta"
                  onMouseDown={(event) => event.stopPropagation()}
                  onClick={() =>
                    setEditingPageIndex((prev) => (prev === currentPage ? null : currentPage))
                  }
                  className={clsx(
                    'rounded-full p-1.5 transition-all active:scale-90',
                    activeEditPageIndex === currentPage
                      ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'text-zinc-600 hover:bg-black/5 hover:text-zinc-900 dark:text-white/75 dark:hover:bg-white/10 dark:hover:text-white',
                  )}
                  title="重命名页面"
                  aria-label="重命名页面"
                >
                  <Pencil size={14} />
                </button>

                <button
                  type="button"
                  onClick={handleRemovePage}
                  disabled={!canRemovePage}
                  className={clsx(
                    'rounded-full p-1.5 transition-all',
                    !canRemovePage
                      ? 'cursor-not-allowed text-zinc-400/70 dark:text-white/25'
                      : 'text-red-500 hover:bg-red-100 active:scale-90 dark:hover:bg-red-500/20',
                  )}
                  title="删除当前页"
                  aria-label="删除当前页"
                >
                  <Minus size={15} />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setEditingPageIndex(null);
                    addPage();
                  }}
                  disabled={!canAddPage}
                  className={clsx(
                    'rounded-full p-1.5 transition-all',
                    !canAddPage
                      ? 'cursor-not-allowed text-zinc-400/70 dark:text-white/25'
                      : 'text-[var(--accent)] hover:bg-[var(--accent-soft)] active:scale-90',
                  )}
                  title="添加新页面"
                  aria-label="添加新页面"
                >
                  <Plus size={15} />
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.nav>

        {/* Subtle Page Counter - only show if more than 1 page */}
        {totalPages > 1 && (
          <div
            data-testid="page-counter"
            style={{
              color: 'var(--fg-muted)',
              textShadow: 'var(--text-halo)',
            }}
            className={clsx(
              'text-center text-xs font-medium',
              position === 'top'
                ? 'pointer-events-none absolute left-1/2 top-full mt-1 -translate-x-1/2 whitespace-nowrap'
                : 'mt-1.5',
            )}
          >
            {currentPage + 1} / {totalPages}
          </div>
        )}
      </div>
    </div>
  );
}
