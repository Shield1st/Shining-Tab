import { useEffect, useState } from 'react';
import { useLayoutStore } from '../store/layoutStore';
import { stopAmbientSound, syncAmbientSound } from '../widgets/pomodoro/pomodoroAudio';

/**
 * Single-mount ambient audio driver for Pomodoro focus sessions.
 * Mount once in `App.tsx` to avoid duplicate audio graphs across drawer/zen views.
 */
export function usePomodoroAmbientAudio(): void {
  const hasHydrated = useLayoutStore((state) => state.hasHydrated);
  const status = useLayoutStore((state) => state.productivity.pomodoro.status);
  const phase = useLayoutStore((state) => state.productivity.pomodoro.phase);
  const ambientSound = useLayoutStore((state) => state.widgets.pomodoro.ambientSound);
  const audioVolume = useLayoutStore((state) => state.widgets.pomodoro.audioVolume);

  const [isVisible, setIsVisible] = useState(
    () => typeof document === 'undefined' || document.visibilityState === 'visible',
  );

  useEffect(() => {
    const onVisibilityChange = () => {
      setIsVisible(document.visibilityState === 'visible');
    };
    const onPageHide = () => {
      stopAmbientSound(true);
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('pagehide', onPageHide);

    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('pagehide', onPageHide);
      stopAmbientSound(true);
    };
  }, []);

  useEffect(() => {
    if (!hasHydrated) return;

    const shouldPlay =
      status === 'running' && phase === 'focus' && ambientSound !== 'off' && isVisible;

    if (shouldPlay) {
      syncAmbientSound(ambientSound, audioVolume);
    } else {
      syncAmbientSound('off', audioVolume);
    }
  }, [hasHydrated, status, phase, ambientSound, audioVolume, isVisible]);
}
