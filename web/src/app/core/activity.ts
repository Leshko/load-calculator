import { addDays, dayKey, weekStart } from './format';
import type { Activity } from './models';

export type Metric = 'duration' | 'volume' | 'reps' | 'workouts';

export interface WeekBucket {
  start: number;
  workouts: number;
  durationSec: number;
  volumeKg: number;
  reps: number;
}

/** Groups workouts into the last N calendar weeks (Monday to Sunday), oldest first, empty weeks included. */
export function weekly(activity: Activity[], weeks: number, now = Date.now()): WeekBucket[] {
  const thisWeek = weekStart(now);
  const buckets: WeekBucket[] = [];
  for (let i = weeks - 1; i >= 0; i--) {
    buckets.push({ start: addDays(thisWeek, -7 * i), workouts: 0, durationSec: 0, volumeKg: 0, reps: 0 });
  }
  const byStart = new Map(buckets.map((b) => [b.start, b]));
  for (const a of activity) {
    const bucket = byStart.get(weekStart(a.startedAt));
    if (!bucket) continue;
    bucket.workouts++;
    bucket.durationSec += a.durationSec;
    bucket.volumeKg += a.volumeKg;
    bucket.reps += a.reps;
  }
  return buckets;
}

/** How many weeks in a row, up to now, had at least one workout. This week not having one yet does not break it. */
export function weekStreak(activity: Activity[], now = Date.now()): number {
  const weeks = new Set(activity.map((a) => weekStart(a.startedAt)));
  let cursor = weekStart(now);
  if (!weeks.has(cursor)) cursor = addDays(cursor, -7);
  let streak = 0;
  while (weeks.has(cursor)) {
    streak++;
    cursor = addDays(cursor, -7);
  }
  return streak;
}

/** Workouts by local calendar day. */
export function byDay(activity: Activity[]): Map<string, Activity[]> {
  const map = new Map<string, Activity[]>();
  for (const a of activity) {
    const key = dayKey(a.startedAt);
    map.set(key, [...(map.get(key) ?? []), a]);
  }
  return map;
}

export function totals(activity: Activity[]) {
  return activity.reduce(
    (t, a) => ({
      workouts: t.workouts + 1,
      durationSec: t.durationSec + a.durationSec,
      volumeKg: t.volumeKg + a.volumeKg,
      sets: t.sets + a.setCount,
      reps: t.reps + a.reps,
      prs: t.prs + a.prCount,
    }),
    { workouts: 0, durationSec: 0, volumeKg: 0, sets: 0, reps: 0, prs: 0 },
  );
}
