import { useEffect, useState } from 'react';

/**
 * Current time, updated every `intervalMs` and aligned to whole intervals
 * (DESIGN §10.3: the clock ticks exactly on the second boundary).
 */
export function useNow(intervalMs = 1000): Date {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    let timer: number | undefined;

    const schedule = () => {
      const delay = intervalMs - (Date.now() % intervalMs);
      timer = window.setTimeout(() => {
        setNow(new Date());
        schedule();
      }, delay);
    };

    schedule();

    return () => {
      window.clearTimeout(timer);
    };
  }, [intervalMs]);

  return now;
}
