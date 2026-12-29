import { describe, expect, it } from 'vitest';
import { backoffMs, HOUR_MS, isRotationDue, localDateKey } from './rotation';

const withCurrent = (now: number, lastRotatedAt: number, isNewSession = false) => ({
  now,
  lastRotatedAt,
  isNewSession,
  hasCurrent: true,
});

describe('isRotationDue', () => {
  it('W-04 daily rotates once the local date changes', () => {
    const yesterday = new Date(2026, 10, 15, 23, 59).getTime();
    const today = new Date(2026, 10, 16, 0, 1).getTime();

    expect(localDateKey(yesterday)).not.toBe(localDateKey(today));
    expect(isRotationDue('daily', withCurrent(today, yesterday))).toBe(true);
    expect(isRotationDue('daily', withCurrent(today, today))).toBe(false);
  });

  it('W-05 hourly rotates at exactly 3600 seconds', () => {
    const now = 1_700_000_000_000;
    expect(isRotationDue('hourly', withCurrent(now, now - HOUR_MS + 1000))).toBe(false);
    expect(isRotationDue('hourly', withCurrent(now, now - HOUR_MS))).toBe(true);
  });

  it('W-06 manual never rotates while current, but still picks without one', () => {
    expect(isRotationDue('manual', withCurrent(1_700_000_000_000, 0))).toBe(false);
    expect(
      isRotationDue('manual', {
        now: 1_700_000_000_000,
        lastRotatedAt: 0,
        isNewSession: false,
        hasCurrent: false,
      }),
    ).toBe(true);
  });
});

describe('backoffMs', () => {
  it('returns 0 when count <= 0', () => {
    expect(backoffMs(0)).toBe(0);
    expect(backoffMs(-1)).toBe(0);
    expect(backoffMs(-10)).toBe(0);
  });

  it('doubles exponentially for consecutive failures', () => {
    expect(backoffMs(1)).toBe(1 * 60_000);
    expect(backoffMs(2)).toBe(2 * 60_000);
    expect(backoffMs(3)).toBe(4 * 60_000);
    expect(backoffMs(4)).toBe(8 * 60_000);
    expect(backoffMs(5)).toBe(16 * 60_000);
    expect(backoffMs(6)).toBe(32 * 60_000);
  });

  it('caps backoff at 60 minutes', () => {
    expect(backoffMs(7)).toBe(60 * 60_000);
    expect(backoffMs(10)).toBe(60 * 60_000);
    expect(backoffMs(100)).toBe(60 * 60_000);
  });
});
