/** Personal records: which sets beat everything the lifter had done before for that exercise. */

export type PrKind =
  'weight' | '1rm' | 'volume' | 'reps' | 'duration' | 'distance';

export interface SetNumbers {
  type: string;
  weightKg: number | null;
  reps: number | null;
  distanceM: number | null;
  durationSec: number | null;
}

/** Which records make sense for each kind of exercise. */
export function prKindsFor(exerciseType: string): PrKind[] {
  switch (exerciseType) {
    case 'weight_reps':
    case 'weighted_bodyweight':
      return ['weight', '1rm', 'volume'];
    case 'bodyweight_reps':
    case 'assisted_bodyweight':
      return ['reps'];
    case 'duration':
      return ['duration'];
    case 'duration_weight':
      return ['weight', 'duration'];
    case 'distance_duration':
      return ['distance', 'duration'];
    case 'weight_distance':
      return ['weight', 'distance'];
    default:
      return [];
  }
}

/** Estimated one-rep max (Epley). A single is the lift itself. */
export function estimate1rm(weightKg: number, reps: number): number {
  return reps <= 1 ? weightKg : weightKg * (1 + reps / 30);
}

/** The number a set scores for one kind of record, or null when it does not count. */
export function setMetric(
  kind: PrKind,
  exerciseType: string,
  s: SetNumbers,
): number | null {
  if (s.type === 'warmup') return null;
  const w = s.weightKg ?? 0;
  const r = s.reps ?? 0;
  const needsReps =
    exerciseType === 'weight_reps' || exerciseType === 'weighted_bodyweight';
  switch (kind) {
    case 'weight':
      return w > 0 && (!needsReps || r >= 1) ? w : null;
    case '1rm':
      return w > 0 && r >= 1 ? estimate1rm(w, r) : null;
    case 'volume':
      return w > 0 && r >= 1 ? w * r : null;
    case 'reps':
      return r >= 1 ? r : null;
    case 'duration':
      return (s.durationSec ?? 0) > 0 ? s.durationSec : null;
    case 'distance':
      return (s.distanceM ?? 0) > 0 ? s.distanceM : null;
  }
}

export interface PrRow extends SetNumbers {
  id: number;
  workoutId: number;
}

/**
 * Walks one exercise's sets oldest workout first and returns the records each set earned.
 * In a workout only the best set of each kind can earn it, and only by beating an earlier workout:
 * the first time an exercise is done there is nothing to beat, so it sets the baseline.
 */
export function awardPrs(
  exerciseType: string,
  rows: PrRow[],
): Map<number, PrKind[]> {
  const kinds = prKindsFor(exerciseType);
  const awards = new Map<number, PrKind[]>();
  const best = new Map<PrKind, number>();
  let i = 0;
  while (i < rows.length) {
    let j = i;
    while (j < rows.length && rows[j].workoutId === rows[i].workoutId) j++;
    const session = rows.slice(i, j);
    for (const kind of kinds) {
      let top: { id: number; value: number } | null = null;
      for (const s of session) {
        const value = setMetric(kind, exerciseType, s);
        if (value !== null && (!top || value > top.value))
          top = { id: s.id, value };
      }
      if (!top) continue;
      const previous = best.get(kind);
      if (previous !== undefined && top.value > previous + 1e-9) {
        awards.set(top.id, [...(awards.get(top.id) ?? []), kind]);
      }
      if (previous === undefined || top.value > previous)
        best.set(kind, top.value);
    }
    i = j;
  }
  return awards;
}
