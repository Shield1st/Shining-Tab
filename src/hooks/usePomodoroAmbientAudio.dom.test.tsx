// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render } from '@testing-library/react';
import {
  DEFAULT_POMODORO_SETTINGS,
  DEFAULT_PRODUCTIVITY_STATE,
  useLayoutStore,
} from '../store/layoutStore';
import * as pomodoroAudio from '../widgets/pomodoro/pomodoroAudio';
import { usePomodoroAmbientAudio } from './usePomodoroAmbientAudio';

const initialLayoutState = useLayoutStore.getState();

function resetStore(overrides: Partial<ReturnType<typeof useLayoutStore.getState>> = {}) {
  useLayoutStore.setState(
    {
      ...initialLayoutState,
      hasHydrated: true,
      widgets: {
        ...initialLayoutState.widgets,
        pomodoro: { ...DEFAULT_POMODORO_SETTINGS },
      },
      productivity: {
        ...DEFAULT_PRODUCTIVITY_STATE,
        todos: [],
        pomodoro: { ...DEFAULT_PRODUCTIVITY_STATE.pomodoro },
      },
      ...overrides,
    },
    true,
  );
}

function AmbientHarness() {
  usePomodoroAmbientAudio();
  return null;
}

describe('usePomodoroAmbientAudio', () => {
  let visibilityState: DocumentVisibilityState;
  let syncSpy: ReturnType<typeof vi.spyOn>;
  let stopSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    visibilityState = 'visible';
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => visibilityState,
    });
    resetStore();
    syncSpy = vi.spyOn(pomodoroAudio, 'syncAmbientSound').mockReturnValue(true);
    stopSpy = vi.spyOn(pomodoroAudio, 'stopAmbientSound').mockImplementation(() => {});
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('plays ambient audio only during running visible focus sessions and stops on pause, break, hidden, or pagehide', () => {
    resetStore({
      widgets: {
        ...initialLayoutState.widgets,
        pomodoro: {
          ...DEFAULT_POMODORO_SETTINGS,
          ambientSound: 'rain',
          audioVolume: 65,
        },
      },
      productivity: {
        ...DEFAULT_PRODUCTIVITY_STATE,
        pomodoro: {
          ...DEFAULT_PRODUCTIVITY_STATE.pomodoro,
          phase: 'focus',
          status: 'idle',
        },
      },
    });

    const { unmount } = render(<AmbientHarness />);
    expect(syncSpy).toHaveBeenLastCalledWith('off', 65);

    // Start focus timer -> ambient starts
    act(() => {
      useLayoutStore.getState().startPomodoroTimer(1_000_000);
    });
    expect(syncSpy).toHaveBeenLastCalledWith('rain', 65);

    // Tab hides -> ambient stops
    visibilityState = 'hidden';
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(syncSpy).toHaveBeenLastCalledWith('off', 65);

    // Tab returns visible -> ambient resumes
    visibilityState = 'visible';
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(syncSpy).toHaveBeenLastCalledWith('rain', 65);

    // Switch to shortBreak and run -> ambient stays off during breaks
    act(() => {
      useLayoutStore.getState().switchPomodoroPhase('shortBreak', 1_005_000);
      useLayoutStore.getState().startPomodoroTimer(1_005_000);
    });
    expect(syncSpy).toHaveBeenLastCalledWith('off', 65);

    // Switch back to focus and run -> ambient resumes, then pause stops it
    act(() => {
      useLayoutStore.getState().switchPomodoroPhase('focus', 1_010_000);
      useLayoutStore.getState().startPomodoroTimer(1_010_000);
    });
    expect(syncSpy).toHaveBeenLastCalledWith('rain', 65);

    act(() => {
      useLayoutStore.getState().pausePomodoroTimer(1_012_000);
    });
    expect(syncSpy).toHaveBeenLastCalledWith('off', 65);

    // Page unload immediately stops & disposes audio nodes
    act(() => {
      window.dispatchEvent(new Event('pagehide'));
    });
    expect(stopSpy).toHaveBeenCalledWith(true);

    unmount();
    expect(stopSpy).toHaveBeenCalledWith(true);
  });
});
