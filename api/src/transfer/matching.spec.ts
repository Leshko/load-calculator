import { describe, expect, it } from 'vitest';
import { SEED_EXERCISES } from '../exercises/seed-data.js';
import { ALIAS_TARGETS, ExerciseMatcher, guessFromName } from './matching.js';

const names = SEED_EXERCISES.map((line) => line.split('|')[0]);
const matcher = new ExerciseMatcher();
names.forEach((name, i) => matcher.add(name, i + 1));
const found = (name: string) => {
  const id = matcher.find(name);
  return id ? names[id - 1] : undefined;
};

describe('matching imported exercise names', () => {
  it('points every alias at an exercise that exists', () => {
    for (const target of ALIAS_TARGETS) expect(names, target).toContain(target);
  });

  it('matches names that only differ in spelling, order or plurals', () => {
    expect(found('bench press (barbell)')).toBe('Bench Press (Barbell)');
    expect(found('Tricep Rope Push-down')).toBe('Triceps Rope Pushdown');
    expect(found('Standing Calf Raise (Machine)')).toBe(
      'Calf Raise - Standing (Machine)',
    );
    expect(found('Single Leg Romanian Deadlift (Dumbbell)')).toBe(
      'Romanian Deadlift - Single Leg (Dumbbell)',
    );
    expect(found('Nordic Hamstrings Curls')).toBe('Nordic Hamstring Curl');
    expect(found('Incline Push Ups')).toBe('Incline Push Up');
    expect(found('Machine Shoulder Press')).toBe('Shoulder Press (Machine)');
  });

  it('fills in the usual equipment when the name leaves it out', () => {
    expect(found('Front Squat')).toBe('Front Squat (Barbell)');
    expect(found('Goblet Squat')).toBe('Goblet Squat (Dumbbell)');
    expect(found('Face Pull')).toBe('Face Pull (Cable)');
    expect(found('Leg Press')).toBe('Leg Press (Machine)');
  });

  it('knows the names Hevy uses for the same thing', () => {
    expect(found('Butterfly (Pec Deck)')).toBe('Pec Deck (Machine)');
    expect(found('Triceps Dip')).toBe('Dip');
    expect(found('EZ Bar Biceps Curl')).toBe('EZ Bar Curl');
  });

  it('does not match a different exercise', () => {
    expect(found('Bench Press (Swiss Bar)')).toBeUndefined();
    expect(found('Sled Push With A Friend')).toBeUndefined();
    expect(found('Squat (Dumbbell) Pulse')).toBeUndefined();
  });

  it('guesses a muscle group and equipment for unknown exercises', () => {
    expect(guessFromName('Triceps Pushdown (Cable - Straight Bar)')).toEqual({
      primaryMuscle: 'triceps',
      equipment: 'cable',
    });
    expect(guessFromName('Rear Delt Reverse Fly (Bands)')).toEqual({
      primaryMuscle: 'shoulders',
      equipment: 'resistance_band',
    });
    expect(guessFromName('Seated Leg Curl Thing')).toEqual({
      primaryMuscle: 'hamstrings',
      equipment: 'other',
    });
    expect(guessFromName('Swiss Bar Bench Press')).toEqual({
      primaryMuscle: 'chest',
      equipment: 'other',
    });
    expect(guessFromName('Morning Mobility')).toEqual({
      primaryMuscle: 'other',
      equipment: 'other',
    });
  });
});
