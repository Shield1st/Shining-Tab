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

  // 2. Analog (Bauhaus Modern 2x2)
  if (variant === 'analog') {
    const secondDeg = time.second() * 6;
    const minuteDeg = time.minute() * 6 + time.second() * 0.1;
    const hourDeg = (time.hour() % 12) * 30 + time.minute() * 0.5;

    return (
      <div className="flex items-center justify-center h-full w-full select-none p-3">
        {/* We use an SVG that natively scales to fit the smallest dimension of the container. 
            Removing w-full / h-full from a flex child fixes the aspect ratio overflow in grids. */}
        <svg viewBox="0 0 200 200" width="100%" height="100%" className="drop-shadow-lg overflow-visible">
          {/* Dial Background */}
          <circle cx="100" cy="100" r="96" className="fill-white dark:fill-zinc-800 stroke-zinc-200 dark:stroke-zinc-700" strokeWidth="2" />
          
          {/* Hour Markers (Bauhaus 12, 3, 6, 9) */}
          <text x="100" y="28" textAnchor="middle" dominantBaseline="central" className="text-[26px] font-black fill-zinc-900 dark:fill-white" style={{ fontFamily: 'system-ui, sans-serif' }}>12</text>
          <text x="175" y="100" textAnchor="middle" dominantBaseline="central" className="text-[26px] font-black fill-zinc-900 dark:fill-white" style={{ fontFamily: 'system-ui, sans-serif' }}>3</text>
          <text x="100" y="174" textAnchor="middle" dominantBaseline="central" className="text-[26px] font-black fill-zinc-900 dark:fill-white" style={{ fontFamily: 'system-ui, sans-serif' }}>6</text>
          <text x="25" y="100" textAnchor="middle" dominantBaseline="central" className="text-[26px] font-black fill-zinc-900 dark:fill-white" style={{ fontFamily: 'system-ui, sans-serif' }}>9</text>

          {/* Tick Marks for other hours */}
          {[...Array(12)].map((_, i) => {
            if (i % 3 === 0) return null; // Skip 12,3,6,9
            const angle = (i * 30 - 90) * (Math.PI / 180);
            const x1 = 100 + 86 * Math.cos(angle);
            const y1 = 100 + 86 * Math.sin(angle);
            const x2 = 100 + 76 * Math.cos(angle);
            const y2 = 100 + 76 * Math.sin(angle);
            return (
              <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke="currentColor" strokeWidth="3" strokeLinecap="round" className="text-zinc-300 dark:text-zinc-600" />
            );
          })}

          {/* Hour Hand */}
          <line x1="100" y1="100" x2="100" y2="45" stroke="currentColor" strokeWidth="6" strokeLinecap="round" className="text-zinc-900 dark:text-zinc-100" transform={`rotate(${hourDeg} 100 100)`} />

          {/* Minute Hand */}
          <line x1="100" y1="100" x2="100" y2="20" stroke="currentColor" strokeWidth="4" strokeLinecap="round" className="text-zinc-700 dark:text-zinc-300" transform={`rotate(${minuteDeg} 100 100)`} />

          {/* Second Hand */}
          <g transform={`rotate(${secondDeg} 100 100)`} className="transition-transform duration-[200ms] ease-[cubic-bezier(0.4,0,0.2,1)] drop-shadow-[0_2px_4px_rgba(239,68,68,0.5)]">
            <line x1="100" y1="120" x2="100" y2="15" stroke="#EF4444" strokeWidth="2" strokeLinecap="round" />
            <circle cx="100" cy="100" r="4" fill="#EF4444" />
          </g>

          {/* Center cap */}
          <circle cx="100" cy="100" r="2" className="fill-white dark:fill-zinc-900" />
        </svg>
      </div>
    );
  }

  // 3. Wide (Neon Digital 4x2)
  if (variant === 'wide') {
    return (
      <div className="relative flex flex-col items-center justify-center h-full w-full select-none overflow-hidden rounded-[2rem] z-0">
        {/* Animated Neon Glow / Breathing Blobs (Inside the widget, but behind text) */}
        {/* Removing -z-10 which hides it behind the parent glass pane. Using absolute inset-0 with z-0. */}
        <div className="absolute inset-0 pointer-events-none z-0 mix-blend-normal">
          {/* Increased opacity and changed colors to be clearly visible even through light themes */}
          <div className="absolute top-[-30%] left-[-10%] w-[70%] h-[160%] bg-blue-500/50 dark:bg-blue-600/60 blur-[60px] animate-pulse" style={{ animationDuration: '4s' }} />
          <div className="absolute bottom-[-30%] right-[-10%] w-[70%] h-[160%] bg-purple-500/50 dark:bg-fuchsia-600/60 blur-[60px] animate-pulse" style={{ animationDuration: '6s' }} />
          <div className="absolute top-[10%] left-[30%] w-[40%] h-[80%] bg-emerald-400/40 dark:bg-emerald-500/50 blur-[50px] animate-pulse" style={{ animationDuration: '5s' }} />
        </div>

        {/* Text Content */}
        <div className="flex flex-col items-center justify-center z-10 w-full h-full p-4 relative">
          <div className="flex items-end gap-3 text-zinc-900 dark:text-white drop-shadow-md dark:drop-shadow-[0_0_20px_rgba(255,255,255,0.4)]">
            <span
              className="text-[5rem] md:text-[6rem] font-black tracking-tighter tabular-nums leading-none"
              style={{ fontFamily: 'system-ui, sans-serif' }}
            >
              {time.format('HH:mm')}
            </span>
            <span className="text-3xl md:text-5xl font-bold text-indigo-600 dark:text-cyan-300 drop-shadow-md dark:drop-shadow-[0_0_15px_rgba(103,232,249,0.8)] tabular-nums leading-none pb-1 md:pb-2">
              {time.format('ss')}
            </span>
          </div>

          <div className="mt-4 md:mt-5 flex items-center gap-4">
            <div className="px-4 py-1.5 rounded-full bg-white/50 dark:bg-black/30 border border-white/60 dark:border-white/10 shadow-sm backdrop-blur-md">
              <span className="text-[11px] md:text-xs font-bold tracking-[0.25em] uppercase text-indigo-800 dark:text-purple-300">
                {time.format('dddd')}
              </span>
            </div>
            <div className="w-1.5 h-1.5 rounded-full bg-indigo-500 dark:bg-cyan-400 shadow-[0_0_8px_rgba(99,102,241,0.6)] dark:shadow-[0_0_8px_rgba(34,211,238,0.8)]" />
            <span className="text-sm md:text-base font-semibold tracking-widest text-zinc-800 dark:text-zinc-100 drop-shadow-sm" style={{ fontFamily: 'system-ui, sans-serif' }}>
              {time.format('YYYY.MM.DD')}
            </span>
          </div>
        </div>
      </div>
    );
  }

  return null;
}
