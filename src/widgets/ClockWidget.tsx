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
      <div className="flex flex-col items-center justify-center h-full w-full select-none p-4 text-zinc-800 dark:text-white">
        <div className="flex items-baseline relative justify-center w-full">
          <div className="text-6xl lg:text-7xl font-thin tracking-tighter drop-shadow-sm dark:drop-shadow-lg" style={{ fontFamily: '"Inter", sans-serif', fontWeight: 100 }}>
            {time.format('HH:mm')}
          </div>
          <div className="text-xl lg:text-2xl font-light ml-2 mb-1 opacity-80 drop-shadow-sm dark:drop-shadow-md">
            {time.format('ss')}
          </div>
        </div>
        <div className="text-sm lg:text-base mt-2 font-light tracking-widest uppercase opacity-90 drop-shadow-sm dark:drop-shadow-md">
          {time.format('YYYY年M月D日 dddd')}
        </div>
      </div>
    );
  }

  // 2. Analog (Precision SVG 2x2) - No overflow
  if (variant === 'analog') {
    const secondDeg = time.second() * 6;
    const minuteDeg = time.minute() * 6 + time.second() * 0.1;
    const hourDeg = (time.hour() % 12) * 30 + time.minute() * 0.5;

    return (
      <div className="flex items-center justify-center h-full w-full select-none p-2">
        {/* SVG Container: Fit within container with padding */}
        <svg viewBox="0 0 200 200" className="w-full h-full drop-shadow-2xl filter overflow-visible">
          {/* Markers */}
          {[...Array(60)].map((_, i) => {
            const isHour = i % 5 === 0;
            const length = isHour ? 12 : 6;
            const width = isHour ? 3 : 1;
            const angle = (i * 6) * (Math.PI / 180);
            // Outer radius 90 (padding 10)
            const x1 = 100 + 90 * Math.sin(angle);
            const y1 = 100 - 90 * Math.cos(angle);
            const x2 = 100 + (90 - length) * Math.sin(angle);
            const y2 = 100 - (90 - length) * Math.cos(angle);
            return (
              <line
                key={i} x1={x1} y1={y1} x2={x2} y2={y2}
                stroke="currentColor"
                strokeWidth={width}
                className={`text-zinc-800 dark:text-white ${isHour ? 'opacity-90' : 'opacity-40'}`}
              />
            );
          })}

          {/* Hour Hand */}
          <line
            x1="100" y1="100" x2="100" y2="55"
            stroke="currentColor" strokeWidth="6" strokeLinecap="round"
            className="text-zinc-800 dark:text-white"
            transform={`rotate(${hourDeg} 100 100)`}
          />

          {/* Minute Hand */}
          <line
            x1="100" y1="100" x2="100" y2="35"
            stroke="currentColor" strokeWidth="4" strokeLinecap="round"
            className="text-zinc-500 dark:text-zinc-300"
            transform={`rotate(${minuteDeg} 100 100)`}
          />

          {/* Second Hand */}
          <line
            x1="100" y1="115" x2="100" y2="25"
            stroke="#ea580c" strokeWidth="2" strokeLinecap="round"
            transform={`rotate(${secondDeg} 100 100)`}
          />

          {/* Center Dot */}
          <circle cx="100" cy="100" r="4" fill="#ea580c" stroke="white" strokeWidth="2" />
        </svg>
      </div>
    );
  }

  // 3. Wide (Fluid Digital 4x2)
  if (variant === 'wide') {
    return (
      <div className="flex flex-col items-center justify-center h-full w-full select-none relative overflow-hidden bg-white/10 dark:bg-black/20 border border-white/20 rounded-3xl">

        {/* Gradient Animated Text */}
        <div className="flex items-baseline gap-2 z-10 relative">
          <span
            className="text-8xl font-thin tracking-tighter tabular-nums animate-gradient bg-gradient-to-r from-indigo-500 via-purple-500 to-pink-500 bg-[length:200%_auto] bg-clip-text text-transparent"
            style={{ fontFamily: 'monospace', fontWeight: 100 }}
          >
            {time.format('HH:mm')}
          </span>
          <span className="text-2xl font-light text-indigo-400/80 mb-4" style={{ fontFamily: 'monospace' }}>
            {time.format('ss')}
          </span>
        </div>

        {/* Date Line */}
        <div className="mt-6 flex items-center gap-3 opacity-90">
          <div className="px-3 py-1 rounded-full bg-black/5 dark:bg-white/10 border border-black/5 dark:border-white/5">
            <span className="text-xs font-bold tracking-[0.15em] uppercase text-zinc-500 dark:text-zinc-400">
              {time.format('dddd')}
            </span>
          </div>
          <div className="w-1 h-1 rounded-full bg-zinc-400 dark:bg-zinc-600" />
          <span className="text-sm font-medium tracking-widest text-zinc-600 dark:text-zinc-300 font-mono">
            {time.format('MM / DD')}
          </span>
        </div>
      </div>
    );
  }

  return null;
}