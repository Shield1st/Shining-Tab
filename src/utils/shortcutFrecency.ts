export interface ShortcutLaunchRecord {
  count: number;
  lastUsedAt: number;
}

export type ShortcutLaunchHistory = Record<string, ShortcutLaunchRecord>;

export const MAX_SHORTCUT_LAUNCH_HISTORY = 100;
export const MAX_RECENT_SHORTCUTS = 5;
/**
 * Strictly below the 10-point title-vs-host weight delta and 100-point exact-vs-prefix
 * tier delta in `localSearch.ts`, so frecency boosts break equal-tier ties without ever
 * overriding exact title matches.
 */
export const MAX_FRECENCY_BOOST = 8;

const HALF_LIFE_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

export function computeFrecencyScore(
  record: ShortcutLaunchRecord | undefined,
  nowMs: number = Date.now(),
): number {
  if (!record || !Number.isFinite(record.count) || record.count <= 0) {
    return 0;
  }
  const lastUsedAt = Number.isFinite(record.lastUsedAt) ? record.lastUsedAt : 0;
  const ageMs = Math.max(0, nowMs - lastUsedAt);
  const decay = Math.pow(0.5, ageMs / HALF_LIFE_MS);
  return Math.log2(record.count + 1) * decay;
}

export function computeFrecencyBoost(
  record: ShortcutLaunchRecord | undefined,
  nowMs: number = Date.now(),
): number {
  const score = computeFrecencyScore(record, nowMs);
  if (score <= 0) return 0;
  return (MAX_FRECENCY_BOOST * score) / (score + 2);
}

export function pruneAndCapLaunchHistory(
  history: ShortcutLaunchHistory,
  validIds?: ReadonlySet<string>,
  maxEntries: number = MAX_SHORTCUT_LAUNCH_HISTORY,
  nowMs: number = Date.now(),
): ShortcutLaunchHistory {
  const entries: Array<[string, ShortcutLaunchRecord]> = [];

  for (const [id, record] of Object.entries(history)) {
    if (!id || (validIds && !validIds.has(id))) continue;
    if (!record || !Number.isFinite(record.count) || record.count <= 0) continue;
    const count = Math.floor(record.count);
    if (count <= 0) continue;
    const lastUsedAt =
      Number.isFinite(record.lastUsedAt) && record.lastUsedAt >= 0 ? record.lastUsedAt : 0;
    entries.push([id, { count, lastUsedAt }]);
  }

  if (entries.length > maxEntries) {
    entries.sort(([, a], [, b]) => {
      const scoreDiff = computeFrecencyScore(b, nowMs) - computeFrecencyScore(a, nowMs);
      if (scoreDiff !== 0) return scoreDiff;
      if (b.lastUsedAt !== a.lastUsedAt) return b.lastUsedAt - a.lastUsedAt;
      return b.count - a.count;
    });
    entries.length = maxEntries;
  }

  const next: ShortcutLaunchHistory = {};
  for (const [id, record] of entries) {
    next[id] = record;
  }
  return next;
}

export function recordLaunchInHistory(
  history: ShortcutLaunchHistory,
  shortcutId: string,
  nowMs: number = Date.now(),
  maxEntries: number = MAX_SHORTCUT_LAUNCH_HISTORY,
): ShortcutLaunchHistory {
  const id = shortcutId.trim();
  if (!id) return history;

  const existing = history[id];
  const nextCount =
    existing && Number.isFinite(existing.count) && existing.count > 0
      ? Math.floor(existing.count) + 1
      : 1;
  const timestamp = Number.isFinite(nowMs) && nowMs >= 0 ? nowMs : Date.now();

  const updated: ShortcutLaunchHistory = {
    ...history,
    [id]: {
      count: nextCount,
      lastUsedAt: timestamp,
    },
  };

  if (Object.keys(updated).length <= maxEntries) {
    return updated;
  }

  return pruneAndCapLaunchHistory(updated, undefined, maxEntries, timestamp);
}
