// Top-3 bookkeeping for the public leaderboard. Houses are readable without signing in,
// but students are not — so each house document carries a small denormalized list of its
// three highest-scoring sorted students (name + points only, never an email).

import type { TopStudent } from './types';

export const TOP_COUNT = 3;

function byRank(a: TopStudent, b: TopStudent) {
  return b.points - a.points || a.name.localeCompare(b.name);
}

/** Highest points first, ties broken by name, trimmed to the top three. */
export function topThree(students: Array<{ id: string; displayName: string; totalPoints: number }>): TopStudent[] {
  return students
    .map((s) => ({ id: s.id, name: s.displayName, points: s.totalPoints ?? 0 }))
    .sort(byRank)
    .slice(0, TOP_COUNT);
}

/**
 * Applies one student's new total to an existing top list. Correct whenever the total only
 * goes up (awards); anything that lowers or removes a score rebuilds from the roster instead.
 */
export function mergeTop(top: TopStudent[] | undefined, entry: TopStudent): TopStudent[] {
  const rest = (top ?? []).filter((t) => t.id !== entry.id);
  return [...rest, entry].sort(byRank).slice(0, TOP_COUNT);
}
