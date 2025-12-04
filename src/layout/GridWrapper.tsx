import { useMemo, useState, useEffect } from 'react';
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

// Define strict size constraints for each widget type
const WIDGET_CONSTRAINTS: Record<string, { minW: number; minH: number }> = {
  clock: { minW: 2, minH: 2 },
  weather: { minW: 2, minH: 2 },
  search: { minW: 4, minH: 1 },
  shortcut: { minW: 1, minH: 1 },
};

const WIDGET_NAMES: Record<string, string> = {
  clock: '时钟',
  weather: '天气',
  search: '搜索栏',
  shortcut: '快捷方式',
};

export function GridWrapper() {
  const { layout, updateLayout, isEditMode } = useLayoutStore();
  const [visible, setVisible] = useState(false);
  const [animationsEnabled, setAnimationsEnabled] = useState(false);

  useEffect(() => {
      // 1. Allow RGL to mount and calculate layout while invisible (opacity-0)
      // but with transitions DISABLED so it snaps to final position instantly.
      const timer1 = setTimeout(() => setVisible(true), 70);
      
      // 2. Enable animations/transitions only after the layout is stable and visible
      const timer2 = setTimeout(() => setAnimationsEnabled(true), 300);

      return () => {
          clearTimeout(timer1);
          clearTimeout(timer2);
      };
  }, []);

  // Apply constraints to existing layout items (fixes old data from localStorage)
  const constrainedLayout = useMemo(() => {
    return layout.map((item) => {
      const constraints = WIDGET_CONSTRAINTS[item.type] || { minW: 1, minH: 1 };
      return {
        ...item,
        minW: constraints.minW,
        minH: constraints.minH,
      };
    });
  }, [layout]);

  const layouts = useMemo(() => ({
    lg: constrainedLayout,
    md: constrainedLayout,
    sm: constrainedLayout,
  }), [constrainedLayout]);

  const handleLayoutChange = (currentLayout: any[]) => {
    const newLayout = currentLayout.map((item) => {
      const original = layout.find((l) => l.i === item.i);
      // Preserve data and type, but also ensure constraints are saved back
      const constraints = original?.type ? (WIDGET_CONSTRAINTS[original.type] || { minW: 1, minH: 1 }) : { minW: 1, minH: 1 };
      
      return {
        ...item,
        type: original?.type || 'unknown',
        data: original?.data,
        minW: constraints.minW,
        minH: constraints.minH,
      };
    });
    
    updateLayout(newLayout);
  };

  const renderWidgetContent = (item: LayoutItem) => {
    switch (item.type) {
      case 'search':
        return <SearchWidget />;
      case 'clock':
        return <ClockWidget />;
      case 'shortcut':
        return <ShortcutWidget data={item.data} />;
      case 'weather':
        return <WeatherWidget />;
      default:
        return (
          <div className="flex items-center justify-center h-full text-zinc-500">
            {item.type} widget
          </div>
        );
    }
  };

  return (
    <div className={clsx(
        "w-full min-h-screen pb-40", 
        visible ? "opacity-100" : "opacity-0",
        animationsEnabled && "app-loaded"
    )}>
      <ResponsiveGridLayout
        className={clsx("layout", !animationsEnabled && "disable-transitions")}
        layouts={layouts}
        // Fix: Make 'lg' breakpoint much smaller to ensure we stay in 12-col mode on most desktops/laptops
        breakpoints={{ lg: 900, md: 800, sm: 768, xs: 480, xxs: 0 }}
        cols={{ lg: 12, md: 10, sm: 6, xs: 4, xxs: 2 }}
        rowHeight={100}
        isDraggable={isEditMode}
        isResizable={isEditMode}
        onLayoutChange={handleLayoutChange}
        margin={[24, 24]}
        draggableCancel=".no-drag"
        compactType={null}
        preventCollision={false}
        // Optimization
        useCSSTransforms={true}
      >
        {layout.map((item) => (
          <div key={item.i} className={item.type === 'shortcut' ? 'z-10' : ''}>
             <WidgetContainer 
               id={item.i} 
               title={isEditMode ? (WIDGET_NAMES[item.type] || item.type.toUpperCase()) : undefined}
               // Custom styling: Force transparency for 'shortcut' and 'search'
               // Disable container hover scale for these types as they handle their own animations
               className={clsx(
                 (item.type === 'shortcut' || item.type === 'search') && '!bg-transparent !border-none !shadow-none !ring-0 !backdrop-blur-none hover:scale-100 hover:bg-transparent dark:hover:bg-transparent',
                 item.type === 'shortcut' && '!overflow-visible'
               )}
             >
                {renderWidgetContent(item)}
             </WidgetContainer>
          </div>
        ))}
      </ResponsiveGridLayout>
    </div>
  );
}
