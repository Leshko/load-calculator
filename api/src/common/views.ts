import { z } from 'zod';
import type { User } from '../db/entities.js';

/** What other people may see of a user. Never includes the password hash. */
export interface UserSummary {
  id: number;
  username: string;
  name: string;
  avatarUrl: string | null;
  isPrivate: boolean;
}

export function userSummary(u: User): UserSummary {
  return {
    id: u.id,
    username: u.username,
    name: u.name,
    avatarUrl: u.avatarUrl,
    isPrivate: u.isPrivate,
  };
}

/** The logged-in user's own record, settings included. */
export function selfView(u: User) {
  return {
    ...userSummary(u),
    bio: u.bio,
    isAdmin: u.isAdmin,
    weightUnit: u.weightUnit,
    distanceUnit: u.distanceUnit,
    sizeUnit: u.sizeUnit,
    defaultRestSec: u.defaultRestSec,
    createdAt: u.createdAt,
  };
}

export const idParam = z.coerce.number().int().positive();
/** A link to a photo saved through /api/uploads. */
export const uploadUrl = z
  .string()
  .regex(/^\/api\/uploads\/[a-f0-9]{32}\.(jpg|png|webp)$/);

export const SET_TYPES = ['normal', 'warmup', 'failure', 'drop'] as const;
export const EXERCISE_TYPES = [
  'weight_reps',
  'bodyweight_reps',
  'weighted_bodyweight',
  'assisted_bodyweight',
  'duration',
  'duration_weight',
  'distance_duration',
  'weight_distance',
] as const;
export const EQUIPMENT = [
  'none',
  'barbell',
  'dumbbell',
  'kettlebell',
  'machine',
  'cable',
  'plate',
  'resistance_band',
  'suspension',
  'other',
] as const;
export const MUSCLES = [
  'abdominals',
  'abductors',
  'adductors',
  'biceps',
  'calves',
  'cardio',
  'chest',
  'forearms',
  'full_body',
  'glutes',
  'hamstrings',
  'lats',
  'lower_back',
  'neck',
  'quadriceps',
  'shoulders',
  'traps',
  'triceps',
  'upper_back',
  'other',
] as const;
