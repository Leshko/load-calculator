import { awardPrs, estimate1rm, type PrRow } from './pr.js';

function set(
  id: number,
  workoutId: number,
  weightKg: number,
  reps: number,
  type = 'normal',
): PrRow {
  return {
    id,
    workoutId,
    type,
    weightKg,
    reps,
    distanceM: null,
    durationSec: null,
  };
}

describe('personal records', () => {
  it('gives no records the first time an exercise is done', () => {
    const awards = awardPrs('weight_reps', [
      set(1, 1, 100, 5),
      set(2, 1, 110, 3),
    ]);
    expect(awards.size).toBe(0);
  });

  it('awards the best set of a later workout that beats the earlier best', () => {
    const awards = awardPrs('weight_reps', [
      set(1, 1, 100, 5),
      set(2, 2, 100, 5), // equal: no record
      set(3, 3, 105, 5), // heavier, more volume, higher estimated max
      set(4, 3, 102.5, 5),
    ]);
    expect(awards.get(2)).toBeUndefined();
    expect(awards.get(3)).toEqual(['weight', '1rm', 'volume']);
    expect(awards.get(4)).toBeUndefined();
  });

  it('splits records between sets when different sets are best at different things', () => {
    const awards = awardPrs('weight_reps', [
      set(1, 1, 100, 5),
      set(2, 2, 120, 1),
      set(3, 2, 90, 10),
    ]);
    expect(awards.get(2)).toEqual(['weight', '1rm']);
    expect(awards.get(3)).toEqual(['volume']);
  });

  it('ignores warm-up sets', () => {
    const awards = awardPrs('weight_reps', [
      set(1, 1, 100, 5),
      set(2, 2, 200, 5, 'warmup'),
      set(3, 2, 100, 5),
    ]);
    expect(awards.size).toBe(0);
  });

  it('tracks most reps for bodyweight exercises', () => {
    const rows: PrRow[] = [
      {
        id: 1,
        workoutId: 1,
        type: 'normal',
        weightKg: null,
        reps: 8,
        distanceM: null,
        durationSec: null,
      },
      {
        id: 2,
        workoutId: 2,
        type: 'normal',
        weightKg: null,
        reps: 10,
        distanceM: null,
        durationSec: null,
      },
    ];
    expect(awardPrs('bodyweight_reps', rows).get(2)).toEqual(['reps']);
  });

  it('estimates a one-rep max', () => {
    expect(estimate1rm(100, 1)).toBe(100);
    expect(estimate1rm(100, 10)).toBeCloseTo(133.33, 1);
  });
});
