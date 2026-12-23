export type SetType = 'normal' | 'warmup' | 'failure' | 'drop';
export type ExerciseType =
  | 'weight_reps'
  | 'bodyweight_reps'
  | 'weighted_bodyweight'
  | 'assisted_bodyweight'
  | 'duration'
  | 'duration_weight'
  | 'distance_duration'
  | 'weight_distance';

export interface UserSummary {
  id: number;
  username: string;
  name: string;
  avatarUrl: string | null;
  isPrivate: boolean;
}
export type FollowStatus = 'self' | 'none' | 'pending' | 'accepted';
export interface UserListItem extends UserSummary {
  followStatus: FollowStatus;
}
export interface Me extends UserSummary {
  bio: string;
  isAdmin: boolean;
  weightUnit: 'kg' | 'lb';
  distanceUnit: 'km' | 'mi';
  sizeUnit: 'cm' | 'in';
  defaultRestSec: number;
  createdAt: number;
}
export interface Profile extends UserListItem {
  bio: string;
  createdAt: number;
  workoutCount: number;
  followerCount: number;
  followingCount: number;
  followsYou: boolean;
  canView: boolean;
}

export interface Exercise {
  id: number;
  name: string;
  equipment: string;
  primaryMuscle: string;
  secondaryMuscles: string[];
  type: ExerciseType;
  custom: boolean;
  instructions: string;
  uses: number;
  lastUsedAt: number | null;
}

export interface SetValues {
  type: SetType;
  weightKg: number | null;
  reps: number | null;
  distanceM: number | null;
  durationSec: number | null;
  rpe?: number | null;
  prs?: string[];
}

export interface WorkoutExercise {
  exerciseId: number;
  name: string;
  type: ExerciseType;
  equipment: string;
  primaryMuscle: string;
  notes: string;
  supersetId: number | null;
  sets: SetValues[];
}
export interface Workout {
  id: number;
  user: UserSummary;
  title: string;
  description: string;
  startedAt: number;
  endedAt: number;
  durationSec: number;
  visibility: 'public' | 'private';
  routineId: number | null;
  photoUrls: string[];
  volumeKg: number;
  setCount: number;
  reps: number;
  prCount: number;
  likeCount: number;
  liked: boolean;
  commentCount: number;
  exercises: WorkoutExercise[];
}
export interface WorkoutInput {
  clientId?: string;
  title: string;
  description: string;
  startedAt: number;
  endedAt: number;
  durationSec: number;
  visibility: 'public' | 'private';
  routineId: number | null;
  photoUrls: string[];
  exercises: { exerciseId: number; notes: string; supersetId: number | null; sets: SetValues[] }[];
}
export interface Page<T> {
  items: T[];
  nextBefore: number | null;
}
export interface Comment {
  id: number;
  user: UserSummary;
  text: string;
  createdAt: number;
}

export interface RoutineExercise extends WorkoutExercise {
  restSec: number | null;
}
export interface Routine {
  id: number;
  userId: number;
  owner?: UserSummary;
  folderId: number | null;
  title: string;
  notes: string;
  position: number;
  updatedAt: number;
  exercises: RoutineExercise[];
}
export interface RoutineInput {
  title: string;
  notes: string;
  folderId: number | null;
  exercises: { exerciseId: number; notes: string; supersetId: number | null; restSec: number | null; sets: SetValues[] }[];
}
export interface Folder {
  id: number;
  name: string;
  position: number;
}

export interface PreviousSets {
  workoutId: number;
  startedAt: number;
  notes: string;
  sets: SetValues[];
}

export interface Best {
  value: number;
  startedAt: number;
  workoutId: number;
}
export interface ExerciseSession {
  workoutId: number;
  startedAt: number;
  heaviest: number;
  oneRm: number;
  bestSetVolume: number;
  sessionVolume: number;
  totalReps: number;
  bestReps: number;
  duration: number;
  distance: number;
}
export interface ExerciseStats {
  exercise: Exercise;
  canView: boolean;
  records: Record<string, Best>;
  bestByReps: { reps: number; weightKg: number; startedAt: number; workoutId: number }[];
  series: ExerciseSession[];
  history: { workoutId: number; title: string; startedAt: number; notes: string; sets: SetValues[] }[];
}

export interface Activity {
  id: number;
  title: string;
  startedAt: number;
  durationSec: number;
  volumeKg: number;
  reps: number;
  setCount: number;
  prCount: number;
}
export interface MuscleStats {
  primary: { muscle: string; sets: number }[];
  secondary: { muscle: string; sets: number }[];
}

export interface Measurement {
  id: number;
  date: string;
  weightKg: number | null;
  bodyFatPct: number | null;
  parts: Record<string, number>;
  photoUrl: string | null;
}

export interface Notice {
  id: number;
  type: 'like' | 'comment' | 'follow' | 'follow_request' | 'follow_accept';
  actor: UserSummary;
  workoutId: number | null;
  workoutTitle: string | null;
  read: boolean;
  createdAt: number;
}

export interface AdminUser {
  id: number;
  username: string;
  name: string;
  avatarUrl: string | null;
  isAdmin: boolean;
  createdAt: number;
  workouts: number;
  lastWorkoutAt: number | null;
}

/** A set while it is being typed in: numbers are text in the user's own units. */
export interface EditSet {
  type: SetType;
  weight: string;
  reps: string;
  distance: string;
  duration: string;
  rpe: number | null;
  done: boolean;
}
/** An exercise inside a workout or routine that is being edited. */
export interface EditExercise {
  key: string;
  exerciseId: number;
  name: string;
  type: ExerciseType;
  equipment: string;
  primaryMuscle: string;
  notes: string;
  supersetId: number | null;
  restSec: number | null;
  sets: EditSet[];
  previous?: PreviousSets | null;
}

export const EQUIPMENT: Record<string, string> = {
  none: 'No equipment',
  barbell: 'Barbell',
  dumbbell: 'Dumbbell',
  kettlebell: 'Kettlebell',
  machine: 'Machine',
  cable: 'Cable',
  plate: 'Plate',
  resistance_band: 'Resistance band',
  suspension: 'Suspension band',
  other: 'Other',
};
export const MUSCLES: Record<string, string> = {
  abdominals: 'Abs',
  abductors: 'Abductors',
  adductors: 'Adductors',
  biceps: 'Biceps',
  calves: 'Calves',
  cardio: 'Cardio',
  chest: 'Chest',
  forearms: 'Forearms',
  full_body: 'Full body',
  glutes: 'Glutes',
  hamstrings: 'Hamstrings',
  lats: 'Lats',
  lower_back: 'Lower back',
  neck: 'Neck',
  quadriceps: 'Quads',
  shoulders: 'Shoulders',
  traps: 'Traps',
  triceps: 'Triceps',
  upper_back: 'Upper back',
  other: 'Other',
};
export const EXERCISE_TYPES: Record<ExerciseType, string> = {
  weight_reps: 'Weight and reps',
  bodyweight_reps: 'Bodyweight reps',
  weighted_bodyweight: 'Weighted bodyweight',
  assisted_bodyweight: 'Assisted bodyweight',
  duration: 'Duration',
  duration_weight: 'Duration and weight',
  distance_duration: 'Distance and duration',
  weight_distance: 'Weight and distance',
};
export const SET_TYPES: Record<SetType, { label: string; short: string }> = {
  normal: { label: 'Normal set', short: '' },
  warmup: { label: 'Warm-up set', short: 'W' },
  failure: { label: 'Failure set', short: 'F' },
  drop: { label: 'Drop set', short: 'D' },
};
export const BODY_PARTS: Record<string, string> = {
  neck: 'Neck',
  shoulders: 'Shoulders',
  chest: 'Chest',
  leftBicep: 'Left bicep',
  rightBicep: 'Right bicep',
  leftForearm: 'Left forearm',
  rightForearm: 'Right forearm',
  waist: 'Waist',
  abdomen: 'Abdomen',
  hips: 'Hips',
  leftThigh: 'Left thigh',
  rightThigh: 'Right thigh',
  leftCalf: 'Left calf',
  rightCalf: 'Right calf',
};

/** Which number boxes a set of this kind of exercise has. */
export function fieldsFor(type: ExerciseType): ('weight' | 'reps' | 'distance' | 'duration')[] {
  switch (type) {
    case 'weight_reps':
    case 'weighted_bodyweight':
    case 'assisted_bodyweight':
      return ['weight', 'reps'];
    case 'bodyweight_reps':
      return ['reps'];
    case 'duration':
      return ['duration'];
    case 'duration_weight':
      return ['weight', 'duration'];
    case 'distance_duration':
      return ['distance', 'duration'];
    case 'weight_distance':
      return ['weight', 'distance'];
  }
}
