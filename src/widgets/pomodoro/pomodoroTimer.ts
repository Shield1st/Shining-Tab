import {
  MAX_POMODORO_HISTORY_DAYS,
  type PomodoroHistoryEntry,
  type PomodoroPhase,
  type PomodoroSettings,
  type PomodoroState,
} from '../../store/migrations';

export const POMODORO_ALARM_NAME = 'pomodoro-end';
export const POMODORO_HISTORY_DAYS = MAX_POMODORO_HISTORY_DAYS;

const MINUTE_MS = 60_000;
const CYCLES_BEFORE_LONG_BREAK = 4;
const WEEKDAY_LABELS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'] as const;

export interface PomodoroHistoryDay {
  dateKey: string;
  weekdayLabel: string;
  count: number;
  minutes: number;
  isToday: boolean;
}

export interface RecentPomodoroHistory {
  days: PomodoroHistoryDay[];
  totalSessions: number;
  totalMinutes: number;
  maxCount: number;
}

/** Local YYYY-MM-DD date key for daily completion rollover. */
export function getLocalDateKey(nowMs: number): string {
  const date = new Date(nowMs);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** Returns local YYYY-MM-DD keys for the rolling N-day window ending on `nowMs`, oldest first. */
export function getLastNDaysKeys(nowMs: number, days = POMODORO_HISTORY_DAYS): string[] {
  const base = new Date(nowMs);
  const year = base.getFullYear();
  const month = base.getMonth();
  const day = base.getDate();
  const keys: string[] = [];
  for (let offset = days - 1; offset >= 0; offset -= 1) {
    const date = new Date(year, month, day - offset);
    keys.push(getLocalDateKey(date.getTime()));
  }
  return keys;
}

/** Retains only Pomodoro history entries within the rolling 7-day local window ending at `nowMs`. */
export function prunePomodoroHistory(
  history: Record<string, PomodoroHistoryEntry> | undefined,
  nowMs: number,
): Record<string, PomodoroHistoryEntry> {
  if (!history) return {};
  const allowedKeys = getLastNDaysKeys(nowMs, POMODORO_HISTORY_DAYS);
  const next: Record<string, PomodoroHistoryEntry> = {};
  for (const key of allowedKeys) {
    const entry = history[key];
    if (
      entry &&
      Number.isFinite(entry.count) &&
      entry.count >= 0 &&
      Number.isFinite(entry.minutes) &&
      entry.minutes >= 0
    ) {
      next[key] = {
        count: Math.floor(entry.count),
        minutes: Math.floor(entry.minutes),
      };
    }
  }
  return next;
}

/** Builds the 7-day summary series (oldest to today) for UI display. */
export function getRecentPomodoroHistory(
  history: Record<string, PomodoroHistoryEntry> | undefined,
  nowMs: number,
): RecentPomodoroHistory {
  const base = new Date(nowMs);
  const year = base.getFullYear();
  const month = base.getMonth();
  const day = base.getDate();
  const days: PomodoroHistoryDay[] = [];
  let totalSessions = 0;
  let totalMinutes = 0;
  let maxCount = 0;

  for (let offset = POMODORO_HISTORY_DAYS - 1; offset >= 0; offset -= 1) {
    const date = new Date(year, month, day - offset);
    const dateKey = getLocalDateKey(date.getTime());
    const entry = history?.[dateKey];
    const count = entry && Number.isFinite(entry.count) && entry.count > 0 ? Math.floor(entry.count) : 0;
    const minutes =
      entry && Number.isFinite(entry.minutes) && entry.minutes > 0 ? Math.floor(entry.minutes) : 0;
    totalSessions += count;
    totalMinutes += minutes;
    if (count > maxCount) maxCount = count;
    days.push({
      dateKey,
      weekdayLabel: WEEKDAY_LABELS[date.getDay()],
      count,
      minutes,
      isToday: offset === 0,
    });
  }

  return { days, totalSessions, totalMinutes, maxCount };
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

export function getRemainingMs(
  pomodoro: Pick<PomodoroState, 'status' | 'endAt' | 'remainingMs'>,
  nowMs: number,
): number {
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
  const currentHistory = pomodoro.history ?? {};
  const prunedHistory = prunePomodoroHistory(currentHistory, nowMs);
  const historyChanged = Object.keys(prunedHistory).length !== Object.keys(currentHistory).length;
  if (pomodoro.completedDate === today && !historyChanged) {
    return pomodoro;
  }
  return {
    ...pomodoro,
    completedToday: pomodoro.completedDate === today ? pomodoro.completedToday : 0,
    completedDate: today,
    history: prunedHistory,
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
    const today = getLocalDateKey(nowMs);
    const nextCycle = base.cycleCount + 1;
    const isLongBreak = nextCycle >= CYCLES_BEFORE_LONG_BREAK;
    const nextPhase: PomodoroPhase = isLongBreak ? 'longBreak' : 'shortBreak';
    const prevEntry = base.history?.[today] ?? { count: 0, minutes: 0 };
    const nextHistory = prunePomodoroHistory(
      {
        ...base.history,
        [today]: {
          count: prevEntry.count + 1,
          minutes: prevEntry.minutes + settings.focusMinutes,
        },
      },
      nowMs,
    );
    return {
      completedPhase,
      next: {
        ...base,
        phase: nextPhase,
        status: 'idle',
        remainingMs: getPhaseDurationMs(nextPhase, settings),
        endAt: null,
        completedToday: base.completedToday + 1,
        completedDate: today,
        cycleCount: isLongBreak ? 0 : nextCycle,
        history: nextHistory,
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

  if (
    pomodoro.completedToday === 0 &&
    pomodoro.completedDate === '' &&
    Object.keys(pomodoro.history ?? {}).length === 0
  ) {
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
