import { useMemo, useState, useEffect, useRef } from 'react';
import { Responsive, WidthProvider } from 'react-grid-layout';
import 'react-grid-layout/css/styles.css';
import 'react-resizable/css/styles.css';
import { useLayoutStore, type LayoutItem } from '../store/layoutStore';
import { WidgetContainer } from '../components/WidgetContainer';
import { SearchWidget } from '../widgets/SearchWidget';
import { ClockWidget } from '../widgets/ClockWidget';
import { ShortcutWidget } from '../widgets/ShortcutWidget';
import { WeatherWidget } from '../widgets/WeatherWidget';
import clsx from 'clsx';

const ResponsiveGridLayout = WidthProvider(Responsive);

// Default sizes for initial add, NOT forced constraints anymore
const DEFAULT_SIZES: Record<string, { w: number; h: number }> = {
  clock: { w: 2, h: 2 },
  weather: { w: 2, h: 2 },
  search: { w: 6, h: 1 },
  shortcut: { w: 1, h: 1 },
};

export function GridWrapper() {
  const { pages, currentPage, updateLayout, isEditMode } = useLayoutStore();
  const [visible, setVisible] = useState(false);
  const [animationsEnabled, setAnimationsEnabled] = useState(false);
  const [pageChangeKey, setPageChangeKey] = useState(0);
  const prevPageRef = useRef(currentPage);

  useEffect(() => {
    const timer1 = setTimeout(() => setVisible(true), 70);
    const timer2 = setTimeout(() => setAnimationsEnabled(true), 300);
    return () => {
      clearTimeout(timer1);
      clearTimeout(timer2);
    };
  }, []);

  // Track page changes to trigger animation on non-pinned items
  useEffect(() => {
    if (currentPage !== prevPageRef.current) {
      setPageChangeKey(prev => prev + 1);
      prevPageRef.current = currentPage;
    }
  }, [currentPage]);

  // Scroll wheel page navigation
  useEffect(() => {
    if (pages.length <= 1) return; // No scroll navigation if only 1 page

    let scrollTimeout: ReturnType<typeof setTimeout> | null = null;
    let isScrolling = false;

    const handleWheel = (e: WheelEvent) => {
      // Prevent page change during edit mode drag
      if (isEditMode) return;

      // Debounce scroll events
      if (isScrolling) return;

      const delta = e.deltaY;
      const threshold = 50; // Minimum scroll amount to trigger page change

      if (Math.abs(delta) < threshold) return;

      isScrolling = true;

      if (delta > 0 && currentPage < pages.length - 1) {
        // Scroll down -> next page
        useLayoutStore.getState().setCurrentPage(currentPage + 1);
      } else if (delta < 0 && currentPage > 0) {
        // Scroll up -> previous page
        useLayoutStore.getState().setCurrentPage(currentPage - 1);
      }

      // Cooldown period to prevent rapid page changes
      scrollTimeout = setTimeout(() => {
        isScrolling = false;
      }, 500);
    };

    window.addEventListener('wheel', handleWheel, { passive: true });

    return () => {
      window.removeEventListener('wheel', handleWheel);
      if (scrollTimeout) clearTimeout(scrollTimeout);
    };
  }, [pages.length, currentPage, isEditMode]);

  // Get visible layout: pinned items from page 0 + non-pinned items from current page
  const visibleLayout = useMemo(() => {
    const pinnedItems = pages[0]?.filter(item => item.pinned) || [];
    const currentPageItems = (pages[currentPage] || []).filter(item => !item.pinned);
    return [...pinnedItems, ...currentPageItems];
  }, [pages, currentPage]);

  // Prepare layout for RGL
  const rglLayout = useMemo(() => {
    return visibleLayout.map((item) => {
      const defaults = DEFAULT_SIZES[item.type] || { w: 2, h: 2 };
      return {
        ...item,
        w: item.w || defaults.w,
        h: item.h || defaults.h,
        isResizable: false, // Resizing is handled via Context Menu variants
      };
    });
  }, [visibleLayout]);

  const layouts = useMemo(() => ({
    lg: rglLayout,
    md: rglLayout,
    sm: rglLayout,
  }), [rglLayout]);

  const handleLayoutChange = (currentLayout: any[]) => {
    // Only persist layout changes when in edit mode
    if (!isEditMode) return;

    const newLayout = currentLayout.map((item) => {
      const original = visibleLayout.find((l) => l.i === item.i);

      return {
        ...item,
        type: original?.type || 'unknown',
        data: original?.data,
        pinned: original?.pinned,
        w: item.w,
        h: item.h,
      };
    });

    updateLayout(newLayout);
  };

  const renderWidgetContent = (item: LayoutItem) => {
    switch (item.type) {
      case 'search':
        return <SearchWidget id={item.i} />;
      case 'clock':
        return <ClockWidget id={item.i} />;
      case 'shortcut':
        return <ShortcutWidget data={item.data} />;
      case 'weather':
        return <WeatherWidget id={item.i} />;
      default:
        return (
          <div className="flex items-center justify-center h-full text-zinc-500">
            {item.type} widget
          </div>
        );
    }
  };

  return (
    <div
      className={clsx(
        "w-full min-h-screen pb-40",
        visible ? "opacity-100" : "opacity-0",
        animationsEnabled && "app-loaded"
      )}
    >
      <ResponsiveGridLayout
        className={clsx("layout", !animationsEnabled && "disable-transitions")}
        layouts={layouts}
        breakpoints={{ lg: 900, md: 800, sm: 768, xs: 480, xxs: 0 }}
        cols={{ lg: 12, md: 10, sm: 6, xs: 4, xxs: 2 }}
        rowHeight={70}
        maxRows={8}
        isDraggable={isEditMode}
        isResizable={false}
        onLayoutChange={handleLayoutChange}
        margin={[20, 20]}
        draggableCancel=".no-drag"
        compactType={null}
        preventCollision={true}
        useCSSTransforms={true}
      >
        {visibleLayout.map((item) => {
          // Determine if widget should be fully transparent (no glass background)
          const isAnalogClock = item.type === 'clock' && item.data?.variant === 'analog';
          const isTransparent = item.type === 'shortcut' || item.type === 'search' || isAnalogClock;

          return (
            <div
              key={item.i}
              className={clsx(
                item.type === 'shortcut' && 'z-10',
                // Opacity-only animation for non-pinned items (no transform to avoid conflicts)
                !item.pinned && 'fade-in-widget'
              )}
            >
              <WidgetContainer
                id={item.i}
                pinned={item.pinned}
                className={clsx(
                  // Disable backdrop-blur for clock and weather to prevent white fill issue
                  (item.type === 'clock' || item.type === 'weather') && '!backdrop-blur-none',
                  // Fully transparent widgets (no glass background)
                  isTransparent && '!bg-transparent !border-none !shadow-none !ring-0 !backdrop-blur-none hover:scale-100 hover:bg-transparent dark:hover:bg-transparent',
                  item.type === 'shortcut' && '!overflow-visible'
                )}
                contentClassName={item.type === 'shortcut' || isTransparent ? 'overflow-visible' : 'overflow-hidden rounded-[2rem]'}
              >
                {renderWidgetContent(item)}
              </WidgetContainer>
            </div>
          );
        })}
      </ResponsiveGridLayout>

      <style>{`
        .fade-in-widget {
          animation: fade-in-only-${pageChangeKey} 0.4s ease-out both;
        }
        @keyframes fade-in-only-${pageChangeKey} {
          from { opacity: 0; }
          to { opacity: 1; }
        }
      `}</style>
    </div>
  );
}
