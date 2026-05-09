import { X, Pin } from 'lucide-react';
import { useLayoutStore } from '../store/layoutStore';
import { twMerge } from 'tailwind-merge';
import clsx from 'clsx';
import { forwardRef, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

interface WidgetContainerProps {
  id: string;
  children: React.ReactNode;
  title?: string;
  className?: string;
  contentClassName?: string;  // For controlling content div styles
  style?: React.CSSProperties;
  pinned?: boolean;
  onMouseDown?: React.MouseEventHandler;
  onMouseUp?: React.MouseEventHandler;
  onTouchEnd?: React.TouchEventHandler;
}

export const WidgetContainer = forwardRef<HTMLDivElement, WidgetContainerProps>(
  ({ id, children, title, className, contentClassName, style, pinned, onMouseDown, onMouseUp, onTouchEnd, ...props }, ref) => {
    const { isEditMode, setEditMode, removeItem, setContextMenuTarget, togglePinned } = useLayoutStore();
    const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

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
            'group relative rounded-[2rem] transition-[transform,background-color,border-color,box-shadow,opacity] duration-300 ease-out',
            'overflow-visible', // Changed to visible so buttons can be outside
            'bg-white/60 dark:bg-black/25 backdrop-blur-2xl border border-white/40 dark:border-white/10 shadow-xl ring-1 ring-black/5 dark:ring-white/5',
            !isEditMode && 'hover:bg-white/70 dark:hover:bg-black/35 hover:scale-[1.02] hover:shadow-2xl hover:border-white/60 dark:hover:border-white/20',
            isEditMode && 'ring-2 ring-indigo-500/50 cursor-grab active:cursor-grabbing z-50',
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
              initial={{ scale: 0, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0, opacity: 0 }}
              className="absolute -top-2 -right-2 flex items-center gap-1 z-[60]"
            >
              {/* Pin Button */}
              <motion.button
                whileHover={{ scale: 1.1 }}
                whileTap={{ scale: 0.9 }}
                onClick={handleTogglePin}
                onMouseDown={(e) => e.stopPropagation()}
                className={clsx(
                  "no-drag p-1.5 rounded-full shadow-lg cursor-pointer flex items-center justify-center transition-colors border-2 border-white dark:border-zinc-800",
                  pinned
                    ? "bg-indigo-500 text-white hover:bg-indigo-600"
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
                className="no-drag p-1.5 bg-red-500 text-white rounded-full shadow-lg cursor-pointer hover:bg-red-600 flex items-center justify-center border-2 border-white dark:border-zinc-800"
              >
                <X size={10} strokeWidth={3} />
              </motion.button>
            </motion.div>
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
