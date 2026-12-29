/**
 * Rotation timing rules. CORE MODULE (docs/redesign/DESIGN.md §5.2) — pure functions.
 */
import type { RotationMode } from './types';

export const HOUR_MS = 3_600_000;

/** Local calendar date key, e.g. '2026-11-16'. */
export const localDateKey = (timestamp: number): string => {
  const date = new Date(timestamp);
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
};

export interface RotationContext {
  now: number;
  lastRotatedAt: number;
  isNewSession: boolean;
  hasCurrent: boolean;
}

export const isRotationDue = (mode: RotationMode, ctx: RotationContext): boolean => {
  if (!ctx.hasCurrent) return true;
  switch (mode) {
    case 'tab':
      return true;
    case 'session':
      return ctx.isNewSession;
    case 'hourly':
      return ctx.now - ctx.lastRotatedAt >= HOUR_MS;
    case 'daily':
      return localDateKey(ctx.now) !== localDateKey(ctx.lastRotatedAt);
    case 'manual':
      return false;
    default:
      return false;
  }
};

/** Backoff after `count` consecutive failures: min(2^(count-1), 60) minutes. */
export const backoffMs = (count: number): number =>
  count <= 0 ? 0 : Math.min(2 ** (count - 1), 60) * 60_000;
