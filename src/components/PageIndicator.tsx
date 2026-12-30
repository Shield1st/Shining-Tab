import { useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Minus, Pencil, Plus } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import clsx from 'clsx';
import { useAnimatedPresence } from '../hooks/useAnimatedPresence';
import { Z_INDEX } from '../utils/overlayGuard';
import {
  getWorkspaceTabAriaLabel,
  getWorkspaceTabTooltip,
} from '../utils/shortcutRegistry';
import { MAX_PAGES, useLayoutStore } from '../store/layoutStore';
import { getPageDisplayName, hasCustomPageMeta } from '../utils/workspacePages';
import type { WorkspaceTemplateId } from '../data/workspaceTemplates';
import { WorkspaceIcon } from './WorkspaceIcon';
import { WorkspaceMetaPopover } from './WorkspaceMetaPopover';
import { WorkspaceTemplatePopover } from './WorkspaceTemplatePopover';

export function PageIndicator() {
  const {
    totalPages,
    pageMeta,
    currentPage,
    setCurrentPage,
    addPageFromTemplate,
    reorderPage,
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
      addPageFromTemplate: state.addPageFromTemplate,
      reorderPage: state.reorderPage,
      isEditMode: state.isEditMode,
      isZenMode: state.isZenMode,
      toggleDeletePageDialog: state.toggleDeletePageDialog,
      hasNonPinnedItems: state.hasNonPinnedItems,
      pageSwitcherPosition: state.appearance.pageSwitcherPosition,
    })),
  );

  const [editingPageIndex, setEditingPageIndex] = useState<number | null>(null);
  const [metaPopoverSession, setMetaPopoverSession] = useState(0);
  const [isTemplatePopoverOpen, setIsTemplatePopoverOpen] = useState(false);
  const switcherNavRef = useRef<HTMLElement>(null);
  const addPageButtonRef = useRef<HTMLButtonElement>(null);
  const { shouldRender: showEditControls, isVisible: editControlsVisible } = useAnimatedPresence(
    isEditMode,
    180,
  );

  const canAddPage = totalPages < MAX_PAGES;
  const canRemovePage = totalPages > 1 && currentPage !== 0;
  const canMoveLeft = currentPage > 0;
  const canMoveRight = currentPage < totalPages - 1;
  const position = pageSwitcherPosition === 'top' ? 'top' : 'bottom';
  const singlePageCustomized = hasCustomPageMeta(pageMeta[0]);

  const activeEditPageIndex =
    !isZenMode && editingPageIndex !== null && editingPageIndex < totalPages
      ? editingPageIndex
      : null;
  const templatePopoverOpen =
    isEditMode && !isZenMode && canAddPage && isTemplatePopoverOpen;

  const openMetaPopover = (pageIndex: number) => {
    setIsTemplatePopoverOpen(false);
    setEditingPageIndex(pageIndex);
    setMetaPopoverSession((prev) => prev + 1);
  };

  const handleRemovePage = () => {
    setEditingPageIndex(null);
    setIsTemplatePopoverOpen(false);
    if (hasNonPinnedItems(currentPage)) {
      toggleDeletePageDialog();
    } else {
      const { removePage } = useLayoutStore.getState();
      removePage(currentPage);
    }
  };

  const handleMoveCurrentPage = (delta: -1 | 1) => {
    const targetIndex = currentPage + delta;
    setIsTemplatePopoverOpen(false);
    if (reorderPage(currentPage, targetIndex)) {
      setEditingPageIndex((prev) => (prev === currentPage ? targetIndex : prev));
    }
  };

  const handleSelectTemplate = (templateId: WorkspaceTemplateId) => {
    addPageFromTemplate(templateId);
    setIsTemplatePopoverOpen(false);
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
            key={metaPopoverSession}
            pageIndex={activeEditPageIndex}
            position={position}
            anchorRef={switcherNavRef}
            onPageIndexChange={(nextIndex) => setEditingPageIndex(nextIndex)}
            onClose={() => setEditingPageIndex(null)}
          />
        )}

        {templatePopoverOpen && (
          <WorkspaceTemplatePopover
            position={position}
            anchorRef={addPageButtonRef}
            onSelect={handleSelectTemplate}
            onClose={() => setIsTemplatePopoverOpen(false)}
          />
        )}

        <nav
          ref={switcherNavRef}
          data-testid="page-indicator"
          aria-label="工作区切换"
          className={clsx(
            position === 'top' ? 'page-indicator-enter-top' : 'page-indicator-enter-bottom',
            'flex min-w-0 max-w-full items-center gap-1.5 rounded-[var(--widget-radius)] border border-[var(--glass-border)] bg-[var(--glass-bg)] px-2 py-1.5 shadow-lg backdrop-blur-[length:var(--glass-blur)]',
          )}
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
                    setIsTemplatePopoverOpen(false);
                  }}
                  onDoubleClick={() => {
                    setCurrentPage(index);
                    openMetaPopover(index);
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
          {showEditControls && (
            <div
              className={clsx(
                'grid shrink-0 transition-[grid-template-columns,opacity,margin] duration-200 ease-out motion-reduce:transition-none',
                editControlsVisible
                  ? 'ml-1 grid-cols-[1fr] opacity-100'
                  : 'pointer-events-none ml-0 grid-cols-[0fr] opacity-0',
              )}
            >
              <div className="min-w-0 overflow-hidden">
                <div className="flex shrink-0 items-center gap-1 border-l border-zinc-300/50 pl-2 dark:border-white/20">
                {totalPages > 1 && (
                  <>
                    <button
                      type="button"
                      data-testid="move-page-left"
                      onClick={() => handleMoveCurrentPage(-1)}
                      disabled={!canMoveLeft}
                      className={clsx(
                        'rounded-full p-1.5 transition-all',
                        !canMoveLeft
                          ? 'cursor-not-allowed text-zinc-400/70 dark:text-white/25'
                          : 'text-zinc-600 hover:bg-black/5 hover:text-zinc-900 active:scale-90 dark:text-white/75 dark:hover:bg-white/10 dark:hover:text-white',
                      )}
                      title="左移页面"
                      aria-label="左移页面"
                    >
                      <ChevronLeft size={15} />
                    </button>

                    <button
                      type="button"
                      data-testid="move-page-right"
                      onClick={() => handleMoveCurrentPage(1)}
                      disabled={!canMoveRight}
                      className={clsx(
                        'rounded-full p-1.5 transition-all',
                        !canMoveRight
                          ? 'cursor-not-allowed text-zinc-400/70 dark:text-white/25'
                          : 'text-zinc-600 hover:bg-black/5 hover:text-zinc-900 active:scale-90 dark:text-white/75 dark:hover:bg-white/10 dark:hover:text-white',
                      )}
                      title="右移页面"
                      aria-label="右移页面"
                    >
                      <ChevronRight size={15} />
                    </button>
                  </>
                )}

                <button
                  type="button"
                  data-testid="edit-workspace-meta"
                  onMouseDown={(event) => event.stopPropagation()}
                  onClick={() => {
                    if (activeEditPageIndex === currentPage) {
                      setEditingPageIndex(null);
                    } else {
                      openMetaPopover(currentPage);
                    }
                  }}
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
                  ref={addPageButtonRef}
                  type="button"
                  data-testid="add-workspace-page"
                  onMouseDown={(event) => event.stopPropagation()}
                  onClick={() => {
                    setEditingPageIndex(null);
                    setIsTemplatePopoverOpen((prev) => !prev);
                  }}
                  disabled={!canAddPage}
                  className={clsx(
                    'rounded-full p-1.5 transition-all',
                    !canAddPage
                      ? 'cursor-not-allowed text-zinc-400/70 dark:text-white/25'
                      : templatePopoverOpen
                        ? 'bg-[var(--accent-soft)] text-[var(--accent)] active:scale-90'
                        : 'text-[var(--accent)] hover:bg-[var(--accent-soft)] active:scale-90',
                  )}
                  title="添加新页面"
                  aria-label="添加新页面"
                  aria-expanded={templatePopoverOpen}
                  aria-haspopup="dialog"
                >
                  <Plus size={15} />
                </button>
                </div>
              </div>
            </div>
          )}
        </nav>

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
