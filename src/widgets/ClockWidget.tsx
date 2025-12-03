import { useState, useEffect } from 'react';
import dayjs from 'dayjs';
import 'dayjs/locale/zh-cn';

dayjs.locale('zh-cn');

export function ClockWidget() {
  const [time, setTime] = useState(dayjs());

  useEffect(() => {
    const timer = setInterval(() => {
      setTime(dayjs());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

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
