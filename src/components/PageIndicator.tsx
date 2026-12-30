import { useCallback, useEffect, useRef, useState } from 'react';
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

const OVERFLOW_EPSILON = 2;

function getScrollBehavior(): ScrollBehavior {
  if (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  ) {
    return 'auto';
  }
  return 'smooth';
}

function getTabStripFadeMask(canScrollLeft: boolean, canScrollRight: boolean): string | undefined {
  if (canScrollLeft && canScrollRight) {
    return 'linear-gradient(to right, transparent 0%, #000 24px, #000 calc(100% - 24px), transparent 100%)';
  }
  if (canScrollLeft) {
    return 'linear-gradient(to right, transparent 0%, #000 24px, #000 100%)';
  }
  if (canScrollRight) {
    return 'linear-gradient(to right, #000 0%, #000 calc(100% - 24px), transparent 100%)';
  }
  return undefined;
}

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
  const [overflowState, setOverflowState] = useState({
    canScrollLeft: false,
    canScrollRight: false,
  });
  const switcherNavRef = useRef<HTMLElement>(null);
  const tabStripRef = useRef<HTMLDivElement>(null);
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
  const isHidden =
    isZenMode ||
    (totalPages === 1 && !singlePageCustomized && !isEditMode && activeEditPageIndex === null);

  const updateOverflowState = useCallback(() => {
    const strip = tabStripRef.current;
    if (!strip) {
      setOverflowState((prev) =>
        prev.canScrollLeft || prev.canScrollRight
          ? { canScrollLeft: false, canScrollRight: false }
          : prev,
      );
      return;
    }

    const maxScrollLeft = strip.scrollWidth - strip.clientWidth;
    const hasOverflow = maxScrollLeft > OVERFLOW_EPSILON;
    const nextLeft = hasOverflow && strip.scrollLeft > OVERFLOW_EPSILON;
    const nextRight = hasOverflow && strip.scrollLeft < maxScrollLeft - OVERFLOW_EPSILON;

    setOverflowState((prev) =>
      prev.canScrollLeft === nextLeft && prev.canScrollRight === nextRight
        ? prev
        : { canScrollLeft: nextLeft, canScrollRight: nextRight },
    );
  }, []);

  useEffect(() => {
    if (isHidden) {
      return;
    }
    const strip = tabStripRef.current;
    if (!strip) {
      return;
    }

    updateOverflowState();
    const rafId =
      typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function'
        ? window.requestAnimationFrame(updateOverflowState)
        : null;

    const handleScroll = () => updateOverflowState();
    strip.addEventListener('scroll', handleScroll, { passive: true });
    window.addEventListener('resize', updateOverflowState);

    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => updateOverflowState());
      resizeObserver.observe(strip);
      if (switcherNavRef.current) {
        resizeObserver.observe(switcherNavRef.current);
      }
    }

    return () => {
      if (rafId !== null && typeof window.cancelAnimationFrame === 'function') {
        window.cancelAnimationFrame(rafId);
      }
      strip.removeEventListener('scroll', handleScroll);
      window.removeEventListener('resize', updateOverflowState);
      resizeObserver?.disconnect();
    };
  }, [isHidden, totalPages, pageMeta, isEditMode, position, updateOverflowState]);

  useEffect(() => {
    if (isHidden) {
      return;
    }
    const strip = tabStripRef.current;
    if (!strip) {
      return;
    }
    const activeTab = strip.querySelector<HTMLElement>(`[data-workspace-tab="${currentPage}"]`);
    if (activeTab && typeof activeTab.scrollIntoView === 'function') {
      activeTab.scrollIntoView({
        behavior: getScrollBehavior(),
        block: 'nearest',
        inline: 'nearest',
      });
    }
  }, [isHidden, currentPage, totalPages, position]);

  const handleScrollTabs = (direction: -1 | 1) => {
    const strip = tabStripRef.current;
    if (!strip) return;
    const step = Math.max(120, Math.min(200, Math.round(strip.clientWidth * 0.7) || 140));
    const delta = direction * step;
    if (typeof strip.scrollBy === 'function') {
      strip.scrollBy({ left: delta, behavior: getScrollBehavior() });
    } else {
      strip.scrollLeft += delta;
    }
    updateOverflowState();
  };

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
  if (isHidden) {
    return null;
  }

  const { canScrollLeft, canScrollRight } = overflowState;
  const hasHorizontalOverflow = canScrollLeft || canScrollRight;
  const fadeMask = getTabStripFadeMask(canScrollLeft, canScrollRight);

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
          {hasHorizontalOverflow && (
            <button
              type="button"
              data-testid="workspace-tab-scroll-left"
              aria-label="向左滚动工作区"
              title="向左滚动工作区"
              disabled={!canScrollLeft}
              onClick={() => handleScrollTabs(-1)}
              className={clsx(
                'flex h-6 w-6 shrink-0 items-center justify-center rounded-full transition-colors',
                canScrollLeft
                  ? 'text-zinc-600 hover:bg-black/5 hover:text-zinc-900 active:scale-90 dark:text-white/75 dark:hover:bg-white/10 dark:hover:text-white'
                  : 'cursor-default text-zinc-400/50 dark:text-white/25',
              )}
            >
              <ChevronLeft size={14} aria-hidden="true" />
            </button>
          )}

          <div
            ref={tabStripRef}
            data-testid="workspace-tab-strip"
            data-overflow-left={canScrollLeft ? 'true' : 'false'}
            data-overflow-right={canScrollRight ? 'true' : 'false'}
            style={fadeMask ? { maskImage: fadeMask, WebkitMaskImage: fadeMask } : undefined}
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

          {hasHorizontalOverflow && (
            <button
              type="button"
              data-testid="workspace-tab-scroll-right"
              aria-label="向右滚动工作区"
              title="向右滚动工作区"
              disabled={!canScrollRight}
              onClick={() => handleScrollTabs(1)}
              className={clsx(
                'flex h-6 w-6 shrink-0 items-center justify-center rounded-full transition-colors',
                canScrollRight
                  ? 'text-zinc-600 hover:bg-black/5 hover:text-zinc-900 active:scale-90 dark:text-white/75 dark:hover:bg-white/10 dark:hover:text-white'
                  : 'cursor-default text-zinc-400/50 dark:text-white/25',
              )}
            >
              <ChevronRight size={14} aria-hidden="true" />
            </button>
          )}

          {position === 'top' && totalPages > 1 && (
            <div className="flex shrink-0 items-center gap-1.5">
              <div
                aria-hidden="true"
                className="h-3.5 w-px shrink-0 bg-zinc-300/60 dark:bg-white/20"
              />
              <span
                data-testid="page-counter"
                className="shrink-0 pr-1 text-[11px] font-medium tabular-nums whitespace-nowrap text-zinc-500 dark:text-white/65"
              >
                {currentPage + 1} / {totalPages}
              </span>
            </div>
          )}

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

        {/* Subtle Page Counter - bottom-docked keeps counter below the pill */}
        {position === 'bottom' && totalPages > 1 && (
          <div
            data-testid="page-counter"
            style={{
              color: 'var(--fg-muted)',
              textShadow: 'var(--text-halo)',
            }}
            className="mt-1.5 text-center text-xs font-medium"
          >
            {currentPage + 1} / {totalPages}
          </div>
        )}
      </div>
    </div>
  );
}
