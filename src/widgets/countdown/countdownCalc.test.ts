import { describe, expect, it } from 'vitest';
import type { CountdownEvent } from '../../store/migrations';
import {
  diffCalendarDays,
  evaluateCountdownEvent,
  formatLocalDate,
  isLeapYear,
  parseLocalDate,
  resolveAnnualOccurrence,
  sortCountdownEvents,
} from './countdownCalc';

const makeEvent = (overrides: Partial<CountdownEvent> = {}): CountdownEvent => ({
  id: 'ev-1',
  title: '期末考试',
  targetDate: '2026-06-20',
  mode: 'countdown',
  repeatYearly: false,
  emoji: '🎓',
  accentColor: 'indigo',
  createdAt: '2026-06-01',
  ...overrides,
});

describe('countdownCalc', () => {
  it('parses valid local calendar dates and rejects impossible dates', () => {
    expect(parseLocalDate('2026-02-28')).toEqual({ year: 2026, month: 2, day: 28 });
    expect(parseLocalDate('2024-02-29')).toEqual({ year: 2024, month: 2, day: 29 });
    expect(parseLocalDate('2025-02-29')).toBeNull();
    expect(parseLocalDate('2026-02-30')).toBeNull();
    expect(parseLocalDate('2026-13-01')).toBeNull();
    expect(parseLocalDate('not-a-date')).toBeNull();
    expect(formatLocalDate(new Date(2026, 5, 10, 23, 59, 59))).toBe('2026-06-10');
  });

  it('computes whole-day calendar differences regardless of time of day', () => {
    expect(diffCalendarDays('2026-06-10', '2026-06-20')).toBe(10);
    expect(diffCalendarDays('2026-06-10', '2026-06-10')).toBe(0);
    expect(diffCalendarDays('2026-06-10', '2026-06-05')).toBe(-5);
    expect(isLeapYear(2024)).toBe(true);
    expect(isLeapYear(2026)).toBe(false);
    expect(isLeapYear(2000)).toBe(true);
    expect(isLeapYear(1900)).toBe(false);
  });

  it('evaluates non-repeating countdown for upcoming, today, and past dates', () => {
    const event = makeEvent({ targetDate: '2026-06-20', createdAt: '2026-06-10' });

    const upcoming = evaluateCountdownEvent(event, new Date(2026, 5, 15, 22, 30));
    expect(upcoming.status).toBe('upcoming');
    expect(upcoming.days).toBe(5);
    expect(upcoming.label).toBe('还有 5 天');
    expect(upcoming.progress).toBe(50);

    const today = evaluateCountdownEvent(event, new Date(2026, 5, 20, 0, 1));
    expect(today.status).toBe('today');
    expect(today.days).toBe(0);
    expect(today.label).toBe('就是今天');
    expect(today.progress).toBe(100);

    const past = evaluateCountdownEvent(event, new Date(2026, 5, 24, 9, 0));
    expect(past.status).toBe('past');
    expect(past.days).toBe(4);
    expect(past.label).toBe('已过 4 天');
    expect(past.progress).toBe(100);
  });

  it('evaluates anniversary count-up for past, today, and future dates', () => {
    const event = makeEvent({
      title: '结婚纪念日',
      targetDate: '2025-06-10',
      mode: 'anniversary',
      repeatYearly: false,
      createdAt: '2026-06-01',
    });

    const elapsed = evaluateCountdownEvent(event, new Date(2026, 5, 10, 8, 0));
    expect(elapsed.status).toBe('elapsed');
    expect(elapsed.days).toBe(365);
    expect(elapsed.label).toBe('已满 365 天');
    expect(elapsed.progress).toBeNull();

    const sameDay = evaluateCountdownEvent(event, new Date(2025, 5, 10, 18, 0));
    expect(sameDay.status).toBe('today');
    expect(sameDay.label).toBe('就是今天');

    const futureAnniversary = evaluateCountdownEvent(
      makeEvent({
        title: '入职日',
        targetDate: '2026-07-01',
        mode: 'anniversary',
        createdAt: '2026-06-01',
      }),
      new Date(2026, 5, 16, 12, 0),
    );
    expect(futureAnniversary.status).toBe('upcoming');
    expect(futureAnniversary.days).toBe(15);
    expect(futureAnniversary.label).toBe('还有 15 天');
    expect(futureAnniversary.progress).toBe(50);
  });

  it('rolls repeatYearly countdowns forward and clamps Feb 29 to Feb 28 in non-leap years', () => {
    expect(resolveAnnualOccurrence(2025, 2, 29)).toBe('2025-02-28');
    expect(resolveAnnualOccurrence(2028, 2, 29)).toBe('2028-02-29');

    const leapBirthday = makeEvent({
      title: '闰日生日',
      targetDate: '2024-02-29',
      mode: 'countdown',
      repeatYearly: true,
    });

    // In 2026 (non-leap), before Feb 28 -> targets 2026-02-28
    const before2026 = evaluateCountdownEvent(leapBirthday, new Date(2026, 1, 20));
    expect(before2026.effectiveTargetDate).toBe('2026-02-28');
    expect(before2026.days).toBe(8);
    expect(before2026.label).toBe('还有 8 天');
    expect(before2026.progress).toBeGreaterThan(95);

    // On 2026-02-28 -> 就是今天
    const on2026 = evaluateCountdownEvent(leapBirthday, new Date(2026, 1, 28));
    expect(on2026.status).toBe('today');
    expect(on2026.label).toBe('就是今天');
    expect(on2026.progress).toBe(100);

    // After 2026-02-28 -> rolls forward to 2027-02-28
    const after2026 = evaluateCountdownEvent(leapBirthday, new Date(2026, 2, 1));
    expect(after2026.effectiveTargetDate).toBe('2027-02-28');
    expect(after2026.days).toBe(364);
    expect(after2026.label).toBe('还有 364 天');
    expect(after2026.progress).toBe(0);

    // After 2027-02-28 -> rolls forward to leap year 2028-02-29
    const after2027 = evaluateCountdownEvent(leapBirthday, new Date(2027, 2, 1));
    expect(after2027.effectiveTargetDate).toBe('2028-02-29');
    expect(after2027.days).toBe(365);
  });

  it('sorts list events with today first, then nearest upcoming, then elapsed/past', () => {
    const now = new Date(2026, 5, 10);
    const events: CountdownEvent[] = [
      makeEvent({ id: 'past', title: '已过期', targetDate: '2026-06-01' }),
      makeEvent({ id: 'far', title: '较远', targetDate: '2026-08-01' }),
      makeEvent({ id: 'anniv', title: '纪念日', targetDate: '2025-06-10', mode: 'anniversary' }),
      makeEvent({ id: 'near', title: '较近', targetDate: '2026-06-15' }),
      makeEvent({ id: 'today', title: '今天', targetDate: '2026-06-10' }),
    ];

    const sorted = sortCountdownEvents(events, now);
    expect(sorted.map((item) => item.event.id)).toEqual(['today', 'near', 'far', 'anniv', 'past']);
  });
});
