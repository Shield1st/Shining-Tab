import { useEffect, useState } from 'react';
import { useLayoutStore } from '../store/layoutStore';
import { migrateProductivity } from '../store/migrations';
import { toast } from '../store/toastStore';
import { LAYOUT_STORAGE_KEY } from '../utils/backup';
import { getRemainingMs } from '../widgets/pomodoro/pomodoroTimer';

function syncProductivityFromRaw(raw: unknown): boolean {
  if (typeof raw !== 'string') return false;
  const current = useLayoutStore.getState();
  if (!current.hasHydrated) return false;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null || !('state' in parsed)) return false;
    const state = (parsed as { state?: unknown }).state;
    if (typeof state !== 'object' || state === null || !('productivity' in state)) return false;

    const next = migrateProductivity(
      (state as { productivity?: unknown }).productivity,
      current.widgets.pomodoro,
    );
    if (JSON.stringify(next) === JSON.stringify(current.productivity)) return false;
    useLayoutStore.setState({ productivity: next });
    return true;
  } catch {
    return false;
  }
}

/**
 * Drives live Pomodoro countdown updates, reconciles completion on tick or tab focus,
 * and syncs productivity state when another tab updates extension storage.
 */
export function usePomodoroTicker(): number {
  const hasHydrated = useLayoutStore((state) => state.hasHydrated);
  const status = useLayoutStore((state) => state.productivity.pomodoro.status);
  const endAt = useLayoutStore((state) => state.productivity.pomodoro.endAt);
  const remainingMs = useLayoutStore((state) => state.productivity.pomodoro.remainingMs);
  const reconcilePomodoroTimer = useLayoutStore((state) => state.reconcilePomodoroTimer);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (!hasHydrated) return;

    const checkCompletion = () => {
      const now = Date.now();
      setNowMs(now);
      const completed = reconcilePomodoroTimer(now);
      if (completed === 'focus') {
        toast('专注完成，休息一下吧', { tone: 'info' });
      } else if (completed === 'shortBreak' || completed === 'longBreak') {
        toast('休息结束，准备开始下一轮专注', { tone: 'info' });
      }
    };

    checkCompletion();

    const interval = status === 'running' ? window.setInterval(checkCompletion, 1000) : null;
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') checkCompletion();
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      if (interval !== null) window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [hasHydrated, status, endAt, reconcilePomodoroTimer]);

  useEffect(() => {
    const onWindowStorage = (event: StorageEvent) => {
      if (event.key === LAYOUT_STORAGE_KEY && syncProductivityFromRaw(event.newValue)) {
        setNowMs(Date.now());
      }
    };
    window.addEventListener('storage', onWindowStorage);

    const hasChromeOnChanged =
      typeof chrome !== 'undefined' &&
      Boolean(chrome.storage) &&
      Boolean(chrome.storage.onChanged);
    const onChromeStorageChanged = (
      changes: Record<string, chrome.storage.StorageChange>,
      areaName: string,
    ) => {
      if (
        areaName === 'local' &&
        LAYOUT_STORAGE_KEY in changes &&
        syncProductivityFromRaw(changes[LAYOUT_STORAGE_KEY]?.newValue)
      ) {
        setNowMs(Date.now());
      }
    };

    if (hasChromeOnChanged) {
      chrome.storage.onChanged.addListener(onChromeStorageChanged);
    }

    return () => {
      window.removeEventListener('storage', onWindowStorage);
      if (hasChromeOnChanged) {
        chrome.storage.onChanged.removeListener(onChromeStorageChanged);
      }
    };
  }, []);

  return getRemainingMs(
    {
      phase: 'focus',
      status,
      remainingMs,
      endAt,
      focusLabel: '',
      completedToday: 0,
      completedDate: '',
      cycleCount: 0,
    },
    nowMs,
  );
}
