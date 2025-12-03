import { X } from 'lucide-react';
import { useLayoutStore } from '../store/layoutStore';
import clsx from 'clsx';
import { forwardRef, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

interface WidgetContainerProps {
  id: string;
  children: React.ReactNode;
  title?: string;
  className?: string;
  style?: React.CSSProperties;
  onMouseDown?: React.MouseEventHandler;
  onMouseUp?: React.MouseEventHandler;
  onTouchEnd?: React.TouchEventHandler;
}

export const WidgetContainer = forwardRef<HTMLDivElement, WidgetContainerProps>(
  ({ id, children, title, className, style, onMouseDown, onMouseUp, onTouchEnd, ...props }, ref) => {
    const { isEditMode, toggleEditMode, removeItem, setContextMenuTargetId } = useLayoutStore();
    const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    const handlePointerDown = () => {
      if (isEditMode) return;
      timerRef.current = setTimeout(() => {
        toggleEditMode();
      }, 800); // 800ms long press
    };

    const handlePointerUp = () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };

    const handleContextMenu = () => {
        // e.preventDefault is handled by global listener usually, but we need to ensure we set the target
        // The global listener in ContextMenu.tsx captures the event. 
        // However, we need to tell the store *which* item was clicked.
        // Since ContextMenu listens on `document`, it will fire. 
        // We can set the ID here.
        setContextMenuTargetId(id);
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
        className={clsx(
          // Base styles
          'group relative rounded-[2rem] transition-all duration-300 ease-out',
          // Default overflow hidden, but can be overridden with !overflow-visible
          'overflow-hidden', 
          // Light Mode Glass effect (Adaptive)
          // Light: More opaque white, dark text context
          // Dark: More transparent black, white text context
          'bg-white/40 dark:bg-black/20 backdrop-blur-2xl border border-white/40 dark:border-white/10 shadow-xl ring-1 ring-black/5 dark:ring-white/5',
          
          // Hover effect (only when not editing)
          !isEditMode && 'hover:bg-white/60 dark:hover:bg-black/30 hover:scale-[1.02] hover:shadow-2xl transition-all duration-300',
          
          // Edit mode styles
          isEditMode && 'animate-pulse ring-2 ring-indigo-500/50 cursor-grab active:cursor-grabbing z-50',
          className
        )}
        {...props}
      >
        {/* Header / Title */}
        {title && (
          <div className="absolute top-0 left-0 w-full p-3 z-10 opacity-0 group-hover:opacity-100 transition-opacity duration-200 pointer-events-none">
             <span className="text-[10px] font-bold tracking-wider text-zinc-500/80 uppercase px-2 bg-white/50 rounded-full py-0.5 ml-1 backdrop-blur-md shadow-sm">{title}</span>
          </div>
        )}

        {/* Delete Button */}
        <AnimatePresence>
          {isEditMode && (
            <motion.button
              initial={{ scale: 0, rotate: -45 }}
              animate={{ scale: 1, rotate: 0 }}
              exit={{ scale: 0, rotate: 45 }}
              whileHover={{ scale: 1.1 }}
              whileTap={{ scale: 0.9 }}
              onClick={(e) => {
                e.stopPropagation(); // Stop grid from catching this click
                e.preventDefault();
                removeItem(id);
              }}
              onMouseDown={(e) => e.stopPropagation()} // Critical for preventing drag start
              className="no-drag absolute top-2 right-2 p-2 bg-red-500 text-white rounded-full shadow-lg backdrop-blur-sm z-[60] cursor-pointer hover:bg-red-600 flex items-center justify-center"
            >
              <X size={14} strokeWidth={3} />
            </motion.button>
          )}
        </AnimatePresence>

        {/* Content */}
        <div className="w-full h-full relative">
          {children}
        </div>
      </div>
    );
  }
);

WidgetContainer.displayName = 'WidgetContainer';
