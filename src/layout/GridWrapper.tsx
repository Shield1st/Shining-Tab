import { useMemo, useState, useEffect } from 'react';
import { Responsive, WidthProvider, type Layout } from 'react-grid-layout';
import 'react-grid-layout/css/styles.css';
import 'react-resizable/css/styles.css';
import clsx from 'clsx';
import { useLayoutStore, type LayoutItem } from '../store/layoutStore';
import { WidgetContainer } from '../components/WidgetContainer';
import { SearchWidget } from '../widgets/SearchWidget';
import { ClockWidget } from '../widgets/ClockWidget';
import { ShortcutWidget } from '../widgets/ShortcutWidget';
import { FolderWidget } from '../widgets/FolderWidget';
import { WeatherWidget } from '../widgets/WeatherWidget';

const ResponsiveGridLayout = WidthProvider(Responsive);

const DEFAULT_SIZES: Record<string, { w: number; h: number }> = {
  clock: { w: 2, h: 2 },
  weather: { w: 2, h: 2 },
  search: { w: 6, h: 1 },
  shortcut: { w: 1, h: 1 },
  folder: { w: 1, h: 1 },
};

function findMergeTargetId(clientX: number, clientY: number, draggedId: string): string | null {
  const mergeTargets = Array.from(
    document.querySelectorAll<HTMLElement>('[data-shortcut-drop-target]'),
  );

  for (const target of mergeTargets) {
    const targetId = target.dataset.shortcutDropTarget;
    if (!targetId || targetId === draggedId) continue;

    const rect = target.getBoundingClientRect();
    const isPointerWithinTarget =
      clientX >= rect.left &&
      clientX <= rect.right &&
      clientY >= rect.top &&
      clientY <= rect.bottom;

    if (isPointerWithinTarget) {
      return targetId;
    }
  }

  return null;
}

function resolveMergePreviewTargetId(
  visibleLayout: LayoutItem[],
  draggedId: string,
  clientX: number,
  clientY: number,
): string | null {
  const draggedItem = visibleLayout.find((item) => item.i === draggedId);
  if (!draggedItem || draggedItem.type !== 'shortcut') {
    return null;
  }

  const targetId = findMergeTargetId(clientX, clientY, draggedId);
  if (!targetId) {
    return null;
  }

  const targetItem = visibleLayout.find((item) => item.i === targetId);
  if (!targetItem || !['shortcut', 'folder'].includes(targetItem.type)) {
    return null;
  }

  if (Boolean(draggedItem.pinned) !== Boolean(targetItem.pinned)) {
    return null;
  }

  return targetId;
}

export function GridWrapper() {
  const { pages, currentPage, updateLayout, isEditMode, mergeItemsIntoFolder } = useLayoutStore();
  const [visible, setVisible] = useState(false);
  const [animationsEnabled, setAnimationsEnabled] = useState(false);
  const [mergePreview, setMergePreview] = useState<{ sourceId: string; targetId: string | null } | null>(null);
  const pageChangeKey = currentPage;

  useEffect(() => {
    const timer1 = setTimeout(() => setVisible(true), 70);
    const timer2 = setTimeout(() => setAnimationsEnabled(true), 300);
    return () => {
      clearTimeout(timer1);
      clearTimeout(timer2);
    };
  }, []);

  useEffect(() => {
    if (pages.length <= 1) return;

    let scrollTimeout: ReturnType<typeof setTimeout> | null = null;
    let isScrolling = false;

    const handleWheel = (event: WheelEvent) => {
      if (isEditMode) return;
      if (isScrolling) return;

      const delta = event.deltaY;
      const threshold = 50;
      if (Math.abs(delta) < threshold) return;

      isScrolling = true;

      if (delta > 0 && currentPage < pages.length - 1) {
        useLayoutStore.getState().setCurrentPage(currentPage + 1);
      } else if (delta < 0 && currentPage > 0) {
        useLayoutStore.getState().setCurrentPage(currentPage - 1);
      }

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

  const visibleLayout = useMemo(() => {
    const pinnedItems = pages[0]?.filter((item) => item.pinned) || [];
    const currentPageItems = (pages[currentPage] || []).filter((item) => !item.pinned);
    return [...pinnedItems, ...currentPageItems];
  }, [pages, currentPage]);

  const rglLayout = useMemo(
    () =>
      visibleLayout.map((item) => {
        const defaults = DEFAULT_SIZES[item.type] || { w: 2, h: 2 };
        return {
          ...item,
          w: item.w || defaults.w,
          h: item.h || defaults.h,
          isResizable: false,
        };
      }),
    [visibleLayout],
  );

  const layouts = useMemo(
    () => ({
      lg: rglLayout,
      md: rglLayout,
      sm: rglLayout,
    }),
    [rglLayout],
  );

  const handleLayoutChange = (currentLayout: Layout[]) => {
    if (!isEditMode) return;

    const newLayout = currentLayout.map((item) => {
      const original = visibleLayout.find((layoutItem) => layoutItem.i === item.i);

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

  const handleDragStop = (
    _layout: Layout[],
    _oldItem: Layout,
    newItem: Layout,
    _placeholder: Layout,
    event: MouseEvent,
  ) => {
    void _placeholder;
    if (!isEditMode) return;

    const draggedItem = visibleLayout.find((item) => item.i === newItem.i);
    if (!draggedItem || draggedItem.type !== 'shortcut') {
      setMergePreview(null);
      return;
    }

    const targetId =
      mergePreview?.sourceId === draggedItem.i
        ? mergePreview.targetId
        : resolveMergePreviewTargetId(visibleLayout, draggedItem.i, event.clientX, event.clientY);

    if (targetId) {
      mergeItemsIntoFolder(draggedItem.i, targetId);
    }

    setMergePreview(null);
  };

  const handleDragStart = (
    _layout: Layout[],
    _oldItem: Layout,
    newItem: Layout,
    _placeholder: Layout,
    _event: MouseEvent,
  ) => {
    void _placeholder;
    void _event;
    const draggedItem = visibleLayout.find((item) => item.i === newItem.i);
    if (!draggedItem || draggedItem.type !== 'shortcut') {
      setMergePreview(null);
      return;
    }

    setMergePreview({ sourceId: draggedItem.i, targetId: null });
  };

  const handleDrag = (
    _layout: Layout[],
    _oldItem: Layout,
    newItem: Layout,
    _placeholder: Layout,
    event: MouseEvent,
  ) => {
    void _placeholder;
    if (!isEditMode) return;

    const draggedItem = visibleLayout.find((item) => item.i === newItem.i);
    if (!draggedItem || draggedItem.type !== 'shortcut') {
      setMergePreview(null);
      return;
    }

    const targetId = resolveMergePreviewTargetId(
      visibleLayout,
      draggedItem.i,
      event.clientX,
      event.clientY,
    );

    setMergePreview((currentPreview) => {
      if (
        currentPreview?.sourceId === draggedItem.i &&
        currentPreview.targetId === targetId
      ) {
        return currentPreview;
      }

      return { sourceId: draggedItem.i, targetId };
    });
  };

  const renderWidgetContent = (item: LayoutItem) => {
    switch (item.type) {
      case 'search':
        return <SearchWidget />;
      case 'clock':
        return <ClockWidget id={item.i} />;
      case 'shortcut':
        return <ShortcutWidget data={item.data} />;
      case 'folder':
        return <FolderWidget id={item.i} data={item.data} />;
      case 'weather':
        return <WeatherWidget id={item.i} />;
      default:
        return (
          <div className="flex h-full items-center justify-center text-zinc-500">
            {item.type} widget
          </div>
        );
    }
  };

  return (
    <div
      className={clsx(
        'w-full min-h-screen pb-40',
        visible ? 'opacity-100' : 'opacity-0',
        animationsEnabled && 'app-loaded',
      )}
    >
      <ResponsiveGridLayout
        className={clsx('layout', !animationsEnabled && 'disable-transitions')}
        layouts={layouts}
        breakpoints={{ lg: 900, md: 800, sm: 768, xs: 480, xxs: 0 }}
        cols={{ lg: 12, md: 10, sm: 6, xs: 4, xxs: 2 }}
        rowHeight={70}
        maxRows={8}
        isDraggable={isEditMode}
        isResizable={false}
        onLayoutChange={handleLayoutChange}
        onDragStart={handleDragStart}
        onDrag={handleDrag}
        onDragStop={handleDragStop}
        margin={[20, 20]}
        draggableCancel=".no-drag"
        compactType={null}
        preventCollision={true}
        useCSSTransforms={true}
      >
        {visibleLayout.map((item) => {
          const isAnalogClock = item.type === 'clock' && item.data?.variant === 'analog';
          const isTransparent =
            item.type === 'shortcut' || item.type === 'folder' || item.type === 'search' || isAnalogClock;
          const isShortcutLike = item.type === 'shortcut' || item.type === 'folder';
          const isMergeTarget = mergePreview?.targetId === item.i;
          const mergePreviewLabel =
            item.type === 'folder' ? '松开移入文件夹' : '松开创建文件夹';

          return (
            <div
              key={item.i}
              data-shortcut-drop-target={isShortcutLike ? item.i : undefined}
              className={clsx(
                'relative',
                isShortcutLike && 'z-10',
                mergePreview?.sourceId === item.i && 'opacity-80',
                !item.pinned && 'fade-in-widget',
              )}
            >
              {isMergeTarget && (
                <>
                  <div className="pointer-events-none absolute inset-0 z-20 rounded-[1.9rem] border border-indigo-400/70 bg-indigo-500/10 shadow-[0_0_0_1px_rgba(99,102,241,0.15),0_18px_45px_rgba(99,102,241,0.22)] backdrop-blur-[1px]" />
                  <div className="pointer-events-none absolute -top-3 left-1/2 z-30 -translate-x-1/2 rounded-full border border-indigo-300/70 bg-white/90 px-3 py-1 text-[11px] font-semibold text-indigo-600 shadow-md backdrop-blur dark:border-indigo-400/40 dark:bg-zinc-950/90 dark:text-indigo-200">
                    {mergePreviewLabel}
                  </div>
                </>
              )}
              <WidgetContainer
                id={item.i}
                pinned={item.pinned}
                className={clsx(
                  (item.type === 'clock' || item.type === 'weather') && '!backdrop-blur-none',
                  isTransparent &&
                    '!bg-transparent !border-none !shadow-none !ring-0 !backdrop-blur-none hover:scale-100 hover:bg-transparent dark:hover:bg-transparent',
                  isShortcutLike && '!overflow-visible',
                )}
                contentClassName={
                  isShortcutLike || isTransparent
                    ? 'overflow-visible'
                    : 'overflow-hidden rounded-[2rem]'
                }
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
