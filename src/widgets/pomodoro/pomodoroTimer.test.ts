import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_POMODORO_SETTINGS,
  DEFAULT_PRODUCTIVITY_STATE,
  type PomodoroSettings,
  type PomodoroState,
} from '../../store/migrations';
import {
  POMODORO_ALARM_NAME,
  completePomodoroPhase,
  formatPomodoroDisplay,
  getLastNDaysKeys,
  getLocalDateKey,
  getRecentPomodoroHistory,
  getRemainingMs,
  pausePomodoro,
  prunePomodoroHistory,
  reconcilePomodoro,
  resetPomodoro,
  startPomodoro,
  switchPomodoroPhase,
  syncPomodoroAlarm,
} from './pomodoroTimer';

const SETTINGS: PomodoroSettings = {
  ...DEFAULT_POMODORO_SETTINGS,
  focusMinutes: 25,
  shortBreakMinutes: 5,
  longBreakMinutes: 15,
  calmMode: true,
};

const BASE_STATE: PomodoroState = {
  ...DEFAULT_PRODUCTIVITY_STATE.pomodoro,
};

const T0 = new Date(2026, 11, 29, 10, 0, 0).getTime();

describe('pomodoroTimer', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('formats calm minute-only and standard MM:SS displays accurately', () => {
    expect(formatPomodoroDisplay(25 * 60_000, true)).toBe('25m');
    expect(formatPomodoroDisplay(24 * 60_000 + 1_000, true)).toBe('25m');
    expect(formatPomodoroDisplay(30_000, true)).toBe('1m');
    expect(formatPomodoroDisplay(0, true)).toBe('0m');

    expect(formatPomodoroDisplay(25 * 60_000, false)).toBe('25:00');
    expect(formatPomodoroDisplay(4 * 60_000 + 5_000, false)).toBe('04:05');
    expect(formatPomodoroDisplay(0, false)).toBe('00:00');
  });

  it('starts, pauses, resumes, and resets with timestamp accuracy', () => {
    const started = startPomodoro(BASE_STATE, SETTINGS, T0);
    expect(started.status).toBe('running');
    expect(started.endAt).toBe(T0 + 25 * 60_000);
    // Stale render timestamp before start must not display 26m
    expect(getRemainingMs(started, T0 - 2_000)).toBe(25 * 60_000);
    expect(getRemainingMs(started, T0 + 10 * 60_000)).toBe(15 * 60_000);

    const paused = pausePomodoro(started, T0 + 10 * 60_000);
    expect(paused.status).toBe('paused');
    expect(paused.endAt).toBeNull();
    expect(paused.remainingMs).toBe(15 * 60_000);

    const resumed = startPomodoro(paused, SETTINGS, T0 + 20 * 60_000);
    expect(resumed.status).toBe('running');
    expect(resumed.endAt).toBe(T0 + 35 * 60_000);

    const reset = resetPomodoro(resumed, SETTINGS, T0 + 21 * 60_000);
    expect(reset.status).toBe('idle');
    expect(reset.endAt).toBeNull();
    expect(reset.remainingMs).toBe(25 * 60_000);
  });

  it('transitions focus -> shortBreak -> focus and triggers longBreak after 4 focus cycles', () => {
    let state = { ...BASE_STATE, completedDate: getLocalDateKey(T0) };

    for (let cycle = 1; cycle <= 3; cycle += 1) {
      const done = completePomodoroPhase(state, SETTINGS, T0);
      expect(done.completedPhase).toBe('focus');
      expect(done.next.phase).toBe('shortBreak');
      expect(done.next.completedToday).toBe(cycle);
      expect(done.next.cycleCount).toBe(cycle);
      expect(done.next.remainingMs).toBe(5 * 60_000);

      const backToFocus = completePomodoroPhase(done.next, SETTINGS, T0);
      expect(backToFocus.completedPhase).toBe('shortBreak');
      expect(backToFocus.next.phase).toBe('focus');
      state = backToFocus.next;
    }

    const fourth = completePomodoroPhase(state, SETTINGS, T0);
    expect(fourth.completedPhase).toBe('focus');
    expect(fourth.next.phase).toBe('longBreak');
    expect(fourth.next.completedToday).toBe(4);
    expect(fourth.next.cycleCount).toBe(0);
    expect(fourth.next.remainingMs).toBe(15 * 60_000);
  });

  it('reconciles expired running timers and rolls over daily counts on a new date', () => {
    const freshIdle = reconcilePomodoro(BASE_STATE, SETTINGS, T0);
    expect(freshIdle.completedPhase).toBeNull();
    expect(freshIdle.state).toBe(BASE_STATE);

    const started = startPomodoro(BASE_STATE, SETTINGS, T0);
    const beforeEnd = reconcilePomodoro(started, SETTINGS, T0 + 24 * 60_000);
    expect(beforeEnd.completedPhase).toBeNull();
    expect(beforeEnd.state.status).toBe('running');

    const afterEnd = reconcilePomodoro(started, SETTINGS, T0 + 25 * 60_000 + 100);
    expect(afterEnd.completedPhase).toBe('focus');
    expect(afterEnd.state.status).toBe('idle');
    expect(afterEnd.state.phase).toBe('shortBreak');
    expect(afterEnd.state.completedToday).toBe(1);

    const nextDay = new Date(2026, 11, 30, 9, 0, 0).getTime();
    const rolled = reconcilePomodoro(afterEnd.state, SETTINGS, nextDay);
    expect(rolled.completedPhase).toBeNull();
    expect(rolled.state.completedToday).toBe(0);
    expect(rolled.state.completedDate).toBe(getLocalDateKey(nextDay));
  });

  it('switches phases cleanly and syncs chrome.alarms when available', () => {
    const switched = switchPomodoroPhase(BASE_STATE, 'longBreak', SETTINGS, T0);
    expect(switched.phase).toBe('longBreak');
    expect(switched.status).toBe('idle');
    expect(switched.remainingMs).toBe(15 * 60_000);

    const create = vi.fn();
    const clear = vi.fn();
    vi.stubGlobal('chrome', { alarms: { create, clear } });

    const futureEnd = Date.now() + 60_000;
    syncPomodoroAlarm(futureEnd);
    expect(create).toHaveBeenCalledWith(POMODORO_ALARM_NAME, { when: futureEnd });

    syncPomodoroAlarm(null);
    expect(clear).toHaveBeenCalledWith(POMODORO_ALARM_NAME);
  });

  it('records focus completions into 7-day history, survives midnight rollover, and prunes older entries', () => {
    const customSettings: PomodoroSettings = { ...SETTINGS, focusMinutes: 30 };
    const day1 = new Date(2026, 4, 10, 9, 0, 0).getTime();
    const day1Key = getLocalDateKey(day1);

    // Completing two focus sessions on day 1 accumulates count and minutes
    const first = completePomodoroPhase(BASE_STATE, customSettings, day1);
    expect(first.next.history[day1Key]).toEqual({ count: 1, minutes: 30 });

    // Completing break does not modify history
    const afterBreak = completePomodoroPhase(first.next, customSettings, day1);
    expect(afterBreak.next.history[day1Key]).toEqual({ count: 1, minutes: 30 });

    const second = completePomodoroPhase(afterBreak.next, customSettings, day1);
    expect(second.next.history[day1Key]).toEqual({ count: 2, minutes: 60 });

    // Midnight rollover to day 2 resets completedToday but preserves day 1 history
    const day2 = new Date(2026, 4, 11, 8, 0, 0).getTime();
    const day2Key = getLocalDateKey(day2);
    const rolledDay2 = reconcilePomodoro(second.next, customSettings, day2);
    expect(rolledDay2.state.completedToday).toBe(0);
    expect(rolledDay2.state.completedDate).toBe(day2Key);
    expect(rolledDay2.state.history[day1Key]).toEqual({ count: 2, minutes: 60 });

    // Completing a focus session on day 2 adds day 2 while keeping day 1
    const day2Focus = completePomodoroPhase(
      { ...rolledDay2.state, phase: 'focus' },
      SETTINGS,
      day2,
    );
    expect(day2Focus.next.history).toEqual({
      [day1Key]: { count: 2, minutes: 60 },
      [day2Key]: { count: 1, minutes: 25 },
    });

    // Advancing 7 days after day 1 (day 8) prunes day 1 while keeping day 2 (within 7 days)
    const day8 = new Date(2026, 4, 17, 9, 0, 0).getTime();
    const rolledDay8 = reconcilePomodoro(day2Focus.next, SETTINGS, day8);
    expect(rolledDay8.state.history[day1Key]).toBeUndefined();
    expect(rolledDay8.state.history[day2Key]).toEqual({ count: 1, minutes: 25 });

    // Recent 7-day summary helper computes 7 days, totals, and maxCount
    const summary = getRecentPomodoroHistory(day2Focus.next.history, day2);
    expect(summary.days).toHaveLength(7);
    expect(summary.days.map((d) => d.dateKey)).toEqual(getLastNDaysKeys(day2, 7));
    expect(summary.days[6].isToday).toBe(true);
    expect(summary.days[5].isToday).toBe(false);
    expect(summary.totalSessions).toBe(3);
    expect(summary.totalMinutes).toBe(85);
    expect(summary.maxCount).toBe(2);

    // prunePomodoroHistory drops entries outside the 7-day window
    expect(
      prunePomodoroHistory(
        {
          '2026-05-01': { count: 4, minutes: 100 },
          [day2Key]: { count: 1, minutes: 25 },
        },
        day2,
      ),
    ).toEqual({ [day2Key]: { count: 1, minutes: 25 } });
  });
});
