import { useEffect, useState } from 'react';

const isDocumentHidden = (): boolean =>
  typeof document !== 'undefined' && document.visibilityState === 'hidden';

/**
 * Current time, updated every `intervalMs` and aligned to whole intervals
 * (DESIGN §10.3: the clock ticks on exact interval boundaries).
 * Pauses scheduling while the document is hidden and syncs immediately on resume.
 */
export function useNow(intervalMs = 1000): Date {
  const [now, setNow] = useState(() => new Date());
  const [prevInterval, setPrevInterval] = useState(intervalMs);

  if (prevInterval !== intervalMs) {
    setPrevInterval(intervalMs);
    if (!isDocumentHidden()) {
      setNow(new Date());
    }
  }

  useEffect(() => {
    let timer: number | undefined;

    const clear = () => {
      if (timer !== undefined) {
        window.clearTimeout(timer);
        timer = undefined;
      }
    };

    const schedule = () => {
      clear();
      if (isDocumentHidden()) return;
      const delay = intervalMs - (Date.now() % intervalMs);
      timer = window.setTimeout(() => {
        timer = undefined;
        if (isDocumentHidden()) return;
        setNow(new Date());
        schedule();
      }, delay);
    };

    const handleVisibilityChange = () => {
      if (isDocumentHidden()) {
        clear();
      } else {
        setNow(new Date());
        schedule();
      }
    };

    if (!isDocumentHidden()) {
      schedule();
    }

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibilityChange);
    }

    return () => {
      clear();
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibilityChange);
      }
    };
  }, [intervalMs]);

  return now;
}
