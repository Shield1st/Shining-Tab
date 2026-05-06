import { useState, useEffect } from 'react';
import dayjs from 'dayjs';
import 'dayjs/locale/zh-cn';
import { useLayoutStore } from '../store/layoutStore';

dayjs.locale('zh-cn');

interface ClockWidgetProps {
  id?: string;
}

export function ClockWidget({ id }: ClockWidgetProps) {
  const [time, setTime] = useState(dayjs());

  // Subscribe to the specific widget item to get variant data
  const widgetItem = useLayoutStore((state) => {
    for (const page of state.pages) {
      const item = page.find(i => i.i === id);
      if (item) return item;
    }
    return undefined;
  });

  const variant = widgetItem?.data?.variant || 'default';

  useEffect(() => {
    const timer = setInterval(() => {
      setTime(dayjs());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // --- Render Variants ---

  // 1. Default (Minimal Simple 2x2)
  if (variant === 'default') {
    return (
      <div className="flex flex-col items-center justify-center h-full w-full select-none p-6 text-zinc-900 dark:text-white">
        <div className="flex items-baseline justify-center w-full">
          <div className="text-6xl font-extralight tracking-tight tabular-nums" style={{ fontFamily: 'Inter, system-ui, sans-serif' }}>
            {time.format('HH:mm')}
          </div>
          <div className="text-xl font-light ml-2 opacity-40 tabular-nums">
            {time.format('ss')}
          </div>
        </div>
        <div className="mt-3 text-[13px] font-medium tracking-[0.2em] uppercase opacity-60">
          {time.format('YYYY.MM.DD dddd')}
        </div>
      </div>
    );
  }

  // 2. Analog (Precision SVG 2x2) - Minimalist Luxury
  if (variant === 'analog') {
    const secondDeg = time.second() * 6;
    const minuteDeg = time.minute() * 6 + time.second() * 0.1;
    const hourDeg = (time.hour() % 12) * 30 + time.minute() * 0.5;

    return (
      <div className="flex items-center justify-center h-full w-full select-none p-6">
        <div className="relative w-full h-full max-w-[180px] max-h-[180px]">
          <svg viewBox="0 0 200 200" className="w-full h-full overflow-visible">
            {/* Markers */}
            {[...Array(60)].map((_, i) => {
              const isHour = i % 5 === 0;
              const angle = (i * 6) * (Math.PI / 180);
              const r = 95;
              const length = isHour ? 8 : 3;
              const x1 = 100 + r * Math.sin(angle);
              const y1 = 100 - r * Math.cos(angle);
              const x2 = 100 + (r - length) * Math.sin(angle);
              const y2 = 100 - (r - length) * Math.cos(angle);
              return (
                <line
                  key={i} x1={x1} y1={y1} x2={x2} y2={y2}
                  stroke="currentColor"
                  strokeWidth={isHour ? 1.5 : 0.5}
                  className={`text-zinc-800 dark:text-white ${isHour ? 'opacity-40' : 'opacity-20'}`}
                />
              );
            })}

            {/* Hour Hand */}
            <line
              x1="100" y1="100" x2="100" y2="55"
              stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"
              className="text-zinc-800 dark:text-white opacity-90 transition-transform duration-1000 ease-in-out"
              transform={`rotate(${hourDeg} 100 100)`}
            />

            {/* Minute Hand */}
            <line
              x1="100" y1="100" x2="100" y2="30"
              stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"
              className="text-zinc-500 dark:text-zinc-400 opacity-80 transition-transform duration-1000 ease-in-out"
              transform={`rotate(${minuteDeg} 100 100)`}
            />

            {/* Second Hand */}
            <line
              x1="100" y1="110" x2="100" y2="20"
              stroke="#6366f1" strokeWidth="1" strokeLinecap="round"
              className="transition-transform duration-200 ease-out"
              transform={`rotate(${secondDeg} 100 100)`}
            />

            {/* Center Dot */}
            <circle cx="100" cy="100" r="2.5" className="fill-white dark:fill-zinc-900 stroke-indigo-500" strokeWidth="1" />
          </svg>
        </div>
      </div>
    );
  }

  // 3. Wide (Fluid Digital 4x2)
  if (variant === 'wide') {
    return (
      <div className="flex flex-col items-center justify-center h-full w-full select-none p-8">
        <div className="flex items-baseline gap-4">
          <span
            className="text-8xl font-thin tracking-tight tabular-nums text-zinc-900 dark:text-white"
            style={{ fontFamily: 'Inter, system-ui, sans-serif' }}
          >
            {time.format('HH:mm')}
          </span>
          <span className="text-3xl font-light text-indigo-500/80 tabular-nums mb-2">
            {time.format('ss')}
          </span>
        </div>

        <div className="mt-6 flex items-center gap-4">
          <div className="px-4 py-1.5 rounded-full bg-zinc-800/5 dark:bg-white/5 border border-zinc-800/10 dark:border-white/10">
            <span className="text-xs font-semibold tracking-[0.2em] uppercase text-zinc-500 dark:text-zinc-400">
              {time.format('dddd')}
            </span>
          </div>
          <div className="w-1.5 h-1.5 rounded-full bg-indigo-500/30" />
          <span className="text-lg font-light tracking-[0.1em] text-zinc-600 dark:text-zinc-300" style={{ fontFamily: 'Inter, system-ui, sans-serif' }}>
            {time.format('MMMM D')}
          </span>
        </div>
      </div>
    );
  }

  return null;
}