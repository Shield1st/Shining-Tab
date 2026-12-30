import { useEffect, useState } from 'react';
import { useLayoutStore } from '../store/layoutStore';
import { toast } from '../store/toastStore';
import { getRemainingMs } from '../widgets/pomodoro/pomodoroTimer';
import { playPomodoroChime } from '../widgets/pomodoro/pomodoroAudio';

/**
 * Drives live Pomodoro countdown updates and reconciles completion on tick or tab focus.
 * Cross-tab productivity updates are adopted automatically via `useLayoutStore` storage sync.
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
      if (completed) {
        const { soundEnabled, audioVolume } = useLayoutStore.getState().widgets.pomodoro;
        if (soundEnabled) {
          playPomodoroChime(completed, audioVolume);
        }
      }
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
