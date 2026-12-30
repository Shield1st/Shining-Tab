import type { PomodoroPhase, PomodoroSettings, PomodoroState } from '../../store/migrations';

export const POMODORO_ALARM_NAME = 'pomodoro-end';

const MINUTE_MS = 60_000;
const CYCLES_BEFORE_LONG_BREAK = 4;

/** Local YYYY-MM-DD date key for daily completion rollover. */
export function getLocalDateKey(nowMs: number): string {
  const date = new Date(nowMs);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getPhaseDurationMs(phase: PomodoroPhase, settings: PomodoroSettings): number {
  switch (phase) {
    case 'focus':
      return settings.focusMinutes * MINUTE_MS;
    case 'shortBreak':
      return settings.shortBreakMinutes * MINUTE_MS;
    case 'longBreak':
      return settings.longBreakMinutes * MINUTE_MS;
  }
}

export function getRemainingMs(pomodoro: PomodoroState, nowMs: number): number {
  if (pomodoro.status === 'running' && pomodoro.endAt !== null) {
    const live = Math.max(0, pomodoro.endAt - nowMs);
    return pomodoro.remainingMs > 0 ? Math.min(pomodoro.remainingMs, live) : live;
  }
  return Math.max(0, pomodoro.remainingMs);
}

/**
 * Formats remaining milliseconds for display:
 * - calmMode=true: minute-only calm format (e.g. `25m`, `1m`, `0m`)
 * - calmMode=false: standard `MM:SS` format (e.g. `25:00`, `04:59`)
 */
export function formatPomodoroDisplay(remainingMs: number, calmMode: boolean): string {
  const clamped = Math.max(0, remainingMs);
  if (calmMode) {
    const minutes = clamped === 0 ? 0 : Math.ceil(clamped / MINUTE_MS);
    return `${minutes}m`;
  }
  const totalSeconds = Math.ceil(clamped / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export function getPhaseLabel(phase: PomodoroPhase): string {
  switch (phase) {
    case 'focus':
      return '专注';
    case 'shortBreak':
      return '短休';
    case 'longBreak':
      return '长休';
  }
}

function rollOverDailyCount(pomodoro: PomodoroState, nowMs: number): PomodoroState {
  const today = getLocalDateKey(nowMs);
  if (pomodoro.completedDate === today) return pomodoro;
  return {
    ...pomodoro,
    completedToday: 0,
    completedDate: today,
  };
}

export function startPomodoro(
  pomodoro: PomodoroState,
  settings: PomodoroSettings,
  nowMs: number,
): PomodoroState {
  const base = rollOverDailyCount(pomodoro, nowMs);
  const durationMs =
    base.status === 'paused' && base.remainingMs > 0
      ? base.remainingMs
      : getPhaseDurationMs(base.phase, settings);

  return {
    ...base,
    status: 'running',
    remainingMs: durationMs,
    endAt: nowMs + durationMs,
  };
}

export function pausePomodoro(pomodoro: PomodoroState, nowMs: number): PomodoroState {
  if (pomodoro.status !== 'running') return pomodoro;
  const remaining = getRemainingMs(pomodoro, nowMs);
  return {
    ...pomodoro,
    status: 'paused',
    remainingMs: remaining,
    endAt: null,
  };
}

export function resetPomodoro(
  pomodoro: PomodoroState,
  settings: PomodoroSettings,
  nowMs: number,
): PomodoroState {
  const base = rollOverDailyCount(pomodoro, nowMs);
  return {
    ...base,
    status: 'idle',
    remainingMs: getPhaseDurationMs(base.phase, settings),
    endAt: null,
  };
}

export function switchPomodoroPhase(
  pomodoro: PomodoroState,
  phase: PomodoroPhase,
  settings: PomodoroSettings,
  nowMs: number,
): PomodoroState {
  const base = rollOverDailyCount(pomodoro, nowMs);
  return {
    ...base,
    phase,
    status: 'idle',
    remainingMs: getPhaseDurationMs(phase, settings),
    endAt: null,
  };
}

export function completePomodoroPhase(
  pomodoro: PomodoroState,
  settings: PomodoroSettings,
  nowMs: number,
): { next: PomodoroState; completedPhase: PomodoroPhase } {
  const base = rollOverDailyCount(pomodoro, nowMs);
  const completedPhase = base.phase;

  if (completedPhase === 'focus') {
    const nextCycle = base.cycleCount + 1;
    const isLongBreak = nextCycle >= CYCLES_BEFORE_LONG_BREAK;
    const nextPhase: PomodoroPhase = isLongBreak ? 'longBreak' : 'shortBreak';
    return {
      completedPhase,
      next: {
        ...base,
        phase: nextPhase,
        status: 'idle',
        remainingMs: getPhaseDurationMs(nextPhase, settings),
        endAt: null,
        completedToday: base.completedToday + 1,
        completedDate: getLocalDateKey(nowMs),
        cycleCount: isLongBreak ? 0 : nextCycle,
      },
    };
  }

  return {
    completedPhase,
    next: {
      ...base,
      phase: 'focus',
      status: 'idle',
      remainingMs: getPhaseDurationMs('focus', settings),
      endAt: null,
    },
  };
}

export function reconcilePomodoro(
  pomodoro: PomodoroState,
  settings: PomodoroSettings,
  nowMs: number,
): { state: PomodoroState; completedPhase: PomodoroPhase | null } {
  if (pomodoro.status === 'running' && pomodoro.endAt !== null && nowMs >= pomodoro.endAt) {
    const { next, completedPhase } = completePomodoroPhase(pomodoro, settings, nowMs);
    return { state: next, completedPhase };
  }

  if (pomodoro.completedToday === 0 && pomodoro.completedDate === '') {
    return { state: pomodoro, completedPhase: null };
  }

  const rolled = rollOverDailyCount(pomodoro, nowMs);
  return { state: rolled, completedPhase: null };
}

/** Schedules or clears the `pomodoro-end` chrome alarm. Safe to call outside extension contexts. */
export function syncPomodoroAlarm(endAt: number | null): void {
  try {
    if (typeof chrome === 'undefined' || !chrome.alarms) return;
    if (endAt !== null && Number.isFinite(endAt) && endAt > Date.now()) {
      void chrome.alarms.create(POMODORO_ALARM_NAME, { when: endAt });
    } else {
      void chrome.alarms.clear(POMODORO_ALARM_NAME);
    }
  } catch {
    // Ignore when chrome.alarms is unavailable (e.g. non-extension preview or tests).
  }
}
