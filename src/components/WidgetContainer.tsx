import { X, Pin, LayoutTemplate, Edit2 } from 'lucide-react';
import { useLayoutStore } from '../store/layoutStore';
import { twMerge } from 'tailwind-merge';
import clsx from 'clsx';
import { forwardRef, useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { WIDGET_VARIANTS } from './widgetVariants';
import { useOverlayEscape } from '../utils/overlayGuard';

interface WidgetContainerProps {
  id: string;
  type?: string;
  children: React.ReactNode;
  title?: string;
  className?: string;
  contentClassName?: string;  // For controlling content div styles
  style?: React.CSSProperties;
  pinned?: boolean;
  transparent?: boolean;
  onMouseDown?: React.MouseEventHandler;
  onMouseUp?: React.MouseEventHandler;
  onTouchEnd?: React.TouchEventHandler;
}

export const WidgetContainer = forwardRef<HTMLDivElement, WidgetContainerProps>(
  ({ id, type, children, title, className, contentClassName, style, pinned, transparent = false, onMouseDown, onMouseUp, onTouchEnd, ...props }, ref) => {
    const isEditMode = useLayoutStore((state) => state.isEditMode);
    const setEditMode = useLayoutStore((state) => state.setEditMode);
    const removeItem = useLayoutStore((state) => state.removeItem);
    const setContextMenuTarget = useLayoutStore((state) => state.setContextMenuTarget);
    const setEditingWidgetId = useLayoutStore((state) => state.setEditingWidgetId);
    const setEditingFolderShortcut = useLayoutStore((state) => state.setEditingFolderShortcut);
    const toggleAddShortcut = useLayoutStore((state) => state.toggleAddShortcut);
    const togglePinned = useLayoutStore((state) => state.togglePinned);
    const changeVariant = useLayoutStore((state) => state.changeVariant);
    const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const appearanceRef = useRef<HTMLDivElement>(null);
    const currentVariant = useLayoutStore(
      (state) => state.pages.flat().find((item) => item.i === id)?.data?.variant ?? 'default',
    );
    const [appearanceOpen, setAppearanceOpen] = useState(false);
    if (!isEditMode && appearanceOpen) {
      setAppearanceOpen(false);
    }
    const isAppearanceMenuOpen = isEditMode && appearanceOpen;
    const variants = type ? WIDGET_VARIANTS[type as keyof typeof WIDGET_VARIANTS] : undefined;
    const compact = type === 'shortcut' || type === 'folder';

    useOverlayEscape('widget-appearance-popover', isAppearanceMenuOpen, () => {
      setAppearanceOpen(false);
    });

    useEffect(() => {
      if (!isAppearanceMenuOpen) return;
      const handleOutsideMouseDown = (event: MouseEvent) => {
        if (appearanceRef.current && !appearanceRef.current.contains(event.target as Node)) {
          setAppearanceOpen(false);
        }
      };
      document.addEventListener('mousedown', handleOutsideMouseDown);
      return () => document.removeEventListener('mousedown', handleOutsideMouseDown);
    }, [isAppearanceMenuOpen]);

    const handlePointerDown = () => {
      if (isEditMode) return;
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
      timerRef.current = setTimeout(() => {
        setEditMode(true);
        timerRef.current = null;
      }, 800);
    };

    const handlePointerUp = () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };

    const handleContextMenu = () => {
      setContextMenuTarget({ type: 'layout-item', itemId: id });
    };

    const handleTogglePin = (e: React.MouseEvent) => {
      e.stopPropagation();
      e.preventDefault();
      togglePinned(id);
    };

    const handleEditShortcut = (e: React.MouseEvent) => {
      e.stopPropagation();
      e.preventDefault();
      setEditingFolderShortcut(null);
      setEditingWidgetId(id);
      if (!useLayoutStore.getState().isAddShortcutOpen) {
        toggleAddShortcut();
      }
    };

    return (
      <div
        ref={ref}
        style={style}
        onContextMenu={handleContextMenu}
        onMouseDown={(e) => {
          handlePointerDown();
          onMouseDown?.(e);
        }}
        onMouseUp={(e) => {
          handlePointerUp();
          onMouseUp?.(e);
        }}
        onMouseLeave={handlePointerUp}
        onTouchStart={() => handlePointerDown()}
        onTouchEnd={(e) => {
          handlePointerUp();
          onTouchEnd?.(e);
        }}
        onTouchCancel={handlePointerUp}
        className={twMerge(
          clsx(
            'group relative rounded-[var(--widget-radius)] transition-[transform,background-color,border-color,box-shadow,opacity,filter] duration-300 ease-out',
            'h-full w-full',
            'overflow-visible', // Changed to visible so buttons can be outside
            transparent
              ? 'bg-transparent border-none shadow-none ring-0 backdrop-blur-none'
              : 'bg-[var(--glass-bg)] backdrop-blur-[length:var(--glass-blur)] border border-white/40 dark:border-white/10 shadow-xl ring-1 ring-black/5 dark:ring-white/5',
            !isEditMode &&
              !transparent &&
              'hover:brightness-[1.03] hover:scale-[1.02] hover:shadow-2xl hover:border-white/60 dark:hover:border-white/20',
            isEditMode && 'ring-2 ring-[var(--accent)] cursor-grab active:cursor-grabbing z-50',
            className
          )
        )}
        {...props}
      >
        {/* Header / Title - shown in edit mode */}
        {title && (
          <div className="absolute top-0 left-0 w-full p-3 z-10 opacity-0 group-hover:opacity-100 transition-opacity duration-200 pointer-events-none">
            <span className="text-[10px] font-bold tracking-wider text-zinc-500/80 uppercase px-2 bg-white/50 rounded-full py-0.5 ml-1 backdrop-blur-md shadow-sm">
              {title}
            </span>
          </div>
        )}

        {/* Action Buttons - positioned OUTSIDE the widget (top-right corner, offset) */}
        <AnimatePresence>
          {isEditMode && (
            <motion.div
              key="widget-top-actions"
              initial={{ scale: 0, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0, opacity: 0 }}
              // Shortcuts and folders are only one cell wide, so a right-aligned cluster would put the pin over the top of the icon; split them: pin on the left, delete on the right.
              className={clsx(
                'absolute -top-2 z-[60] flex items-center',
                compact ? 'pointer-events-none -inset-x-2 justify-between' : '-right-2 gap-1',
              )}
            >
              {/* Appearance Button (DESIGN §13.7): same list as the context menu */}
              {variants && (
                <div ref={appearanceRef} className="relative">
                  <motion.button
                    whileHover={{ scale: 1.1 }}
                    whileTap={{ scale: 0.9 }}
                    onClick={(e) => {
                      e.stopPropagation();
                      e.preventDefault();
                      setAppearanceOpen((open) => !open);
                    }}
                    onMouseDown={(e) => e.stopPropagation()}
                    className="no-drag p-1.5 rounded-full shadow-lg cursor-pointer flex items-center justify-center transition-colors border-2 border-white dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-700 text-zinc-500 dark:text-zinc-400 hover:bg-zinc-200 dark:hover:bg-zinc-600"
                    title="更改外观"
                    data-testid="widget-appearance"
                  >
                    <LayoutTemplate size={10} strokeWidth={2.5} />
                  </motion.button>
                  {isAppearanceMenuOpen && (
                    <div
                      data-testid="widget-appearance-menu"
                      className="no-drag absolute right-0 top-full z-[70] mt-1 w-40 rounded-xl border border-black/5 bg-white/95 py-1 shadow-xl backdrop-blur-xl dark:border-white/10 dark:bg-zinc-900/95"
                    >
                      {variants.map((variant) => (
                        <button
                          key={variant.id}
                          type="button"
                          onMouseDown={(e) => e.stopPropagation()}
                          onClick={(e) => {
                            e.stopPropagation();
                            setAppearanceOpen(false);
                            changeVariant(id, variant.id, variant.w, variant.h);
                          }}
                          className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-sm text-zinc-700 hover:bg-[var(--accent)] hover:text-white dark:text-zinc-200"
                        >
                          <span
                            className={
                              currentVariant === variant.id
                                ? 'opacity-100'
                                : 'opacity-0'
                            }
                          >
                            •
                          </span>
                          <span>{variant.name}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Pin Button */}
              <motion.button
                whileHover={{ scale: 1.1 }}
                whileTap={{ scale: 0.9 }}
                onClick={handleTogglePin}
                onMouseDown={(e) => e.stopPropagation()}
                className={clsx(
                  "no-drag pointer-events-auto p-1.5 rounded-full shadow-lg cursor-pointer flex items-center justify-center transition-colors border-2 border-white dark:border-zinc-800",
                  pinned
                    ? "bg-[var(--accent)] text-white hover:brightness-95"
                    : "bg-zinc-100 dark:bg-zinc-700 text-zinc-500 dark:text-zinc-400 hover:bg-zinc-200 dark:hover:bg-zinc-600"
                )}
                title={pinned ? "取消固定" : "固定到所有页面"}
              >
                <Pin size={10} strokeWidth={2.5} className={pinned ? "fill-current" : ""} />
              </motion.button>

              {/* Delete Button */}
              <motion.button
                whileHover={{ scale: 1.1 }}
                whileTap={{ scale: 0.9 }}
                onClick={(e) => {
                  e.stopPropagation();
                  e.preventDefault();
                  removeItem(id);
                }}
                onMouseDown={(e) => e.stopPropagation()}
                className="no-drag pointer-events-auto p-1.5 bg-red-500 text-white rounded-full shadow-lg cursor-pointer hover:bg-red-600 flex items-center justify-center border-2 border-white dark:border-zinc-800"
                title="删除"
              >
                <X size={10} strokeWidth={3} />
              </motion.button>
            </motion.div>
          )}
          {isEditMode && type === 'shortcut' && (
            <motion.button
              key="widget-shortcut-edit"
              type="button"
              initial={{ scale: 0, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0, opacity: 0 }}
              whileHover={{ scale: 1.1 }}
              whileTap={{ scale: 0.9 }}
              onClick={handleEditShortcut}
              onMouseDown={(e) => e.stopPropagation()}
              className="no-drag pointer-events-auto absolute -bottom-2 -right-2 z-[60] flex cursor-pointer items-center justify-center rounded-full border-2 border-white bg-zinc-100 p-1.5 text-zinc-600 shadow-lg transition-colors hover:bg-[var(--accent)] hover:text-white dark:border-zinc-800 dark:bg-zinc-700 dark:text-zinc-200 dark:hover:bg-[var(--accent)] dark:hover:text-white"
              title="编辑快捷方式"
              aria-label="编辑快捷方式"
              data-testid="widget-edit"
            >
              <Edit2 size={10} strokeWidth={2.5} />
            </motion.button>
          )}
        </AnimatePresence>

        {/* Content */}
        <div className={clsx("w-full h-full relative", contentClassName)}>
          {children}
        </div>
      </div>
    );
  }
);

WidgetContainer.displayName = 'WidgetContainer';
