import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryColumn,
  PrimaryGeneratedColumn,
  type Relation,
} from 'typeorm';

/**
 * Everything is stored in metric (kg, metres, cm, seconds) and converted in the app.
 * Timestamps are epoch milliseconds so they sort and compare as plain numbers.
 */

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

export interface RoutineSet {
  type: SetType;
  weightKg: number | null;
  reps: number | null;
  distanceM: number | null;
  durationSec: number | null;
}

@Entity()
export class User {
  @PrimaryGeneratedColumn() id: number;
  @Column({ unique: true }) username: string;
  @Column() passwordHash: string;
  @Column({ default: 0 }) tokenVersion: number;
  @Column() name: string;
  @Column({ type: 'text', default: '' }) bio: string;
  @Column({ type: 'text', nullable: true }) avatarUrl: string | null;
  @Column({ default: false }) isPrivate: boolean;
  @Column({ default: false }) isAdmin: boolean;
  @Column({ default: 'lb' }) weightUnit: string;
  @Column({ default: 'mi' }) distanceUnit: string;
  @Column({ default: 'in' }) sizeUnit: string;
  @Column({ default: 120 }) defaultRestSec: number;
  @Column({ type: 'integer' }) createdAt: number;
}

@Entity()
@Index(['followerId', 'followingId'], { unique: true })
@Index(['followingId', 'status'])
export class Follow {
  @PrimaryGeneratedColumn() id: number;
  @Column() followerId: number;
  @Column() followingId: number;
  @Column({ default: 'accepted' }) status: string; // accepted | pending
  @Column({ type: 'integer' }) createdAt: number;
  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'followerId' })
  follower: Relation<User>;
  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'followingId' })
  following: Relation<User>;
}

@Entity()
@Index(['ownerId'])
export class Exercise {
  @PrimaryGeneratedColumn() id: number;
  @Column() name: string;
  @Column({ default: 'none' }) equipment: string;
  @Column({ default: 'other' }) primaryMuscle: string;
  @Column({ type: 'simple-json', default: '[]' }) secondaryMuscles: string[];
  @Column({ default: 'weight_reps' }) type: string;
  /** null = built-in exercise that everybody sees. */
  @Column({ type: 'integer', nullable: true }) ownerId: number | null;
  @Column({ type: 'text', default: '' }) instructions: string;
  @Column({ default: false }) archived: boolean;
  @ManyToOne(() => User, { onDelete: 'CASCADE', nullable: true })
  @JoinColumn({ name: 'ownerId' })
  owner: Relation<User> | null;
}

@Entity()
@Index(['userId'])
export class RoutineFolder {
  @PrimaryGeneratedColumn() id: number;
  @Column() userId: number;
  @Column() name: string;
  @Column({ default: 0 }) position: number;
  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId' })
  user: Relation<User>;
}

@Entity()
@Index(['userId'])
export class Routine {
  @PrimaryGeneratedColumn() id: number;
  @Column() userId: number;
  @Column({ type: 'integer', nullable: true }) folderId: number | null;
  @Column() title: string;
  @Column({ type: 'text', default: '' }) notes: string;
  @Column({ default: 0 }) position: number;
  @Column({ type: 'integer' }) createdAt: number;
  @Column({ type: 'integer' }) updatedAt: number;
  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId' })
  user: Relation<User>;
  @ManyToOne(() => RoutineFolder, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'folderId' })
  folder: Relation<RoutineFolder> | null;
  @OneToMany(() => RoutineExercise, (e) => e.routine, { cascade: true })
  exercises: Relation<RoutineExercise>[];
}

@Entity()
@Index(['routineId'])
export class RoutineExercise {
  @PrimaryGeneratedColumn() id: number;
  @Column() routineId: number;
  @Column() exerciseId: number;
  @Column({ default: 0 }) position: number;
  @Column({ type: 'text', default: '' }) notes: string;
  @Column({ type: 'integer', nullable: true }) supersetId: number | null;
  @Column({ type: 'integer', nullable: true }) restSec: number | null;
  @Column({ type: 'simple-json', default: '[]' }) sets: RoutineSet[];
  @ManyToOne(() => Routine, (r) => r.exercises, {
    onDelete: 'CASCADE',
    orphanedRowAction: 'delete',
  })
  @JoinColumn({ name: 'routineId' })
  routine: Relation<Routine>;
  @ManyToOne(() => Exercise, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'exerciseId' })
  exercise: Relation<Exercise>;
}

@Entity()
@Index(['userId', 'startedAt'])
@Index(['startedAt'])
export class Workout {
  @PrimaryGeneratedColumn() id: number;
  @Column() userId: number;
  /** Set by the phone so a workout saved twice (bad signal, retry) is stored once. */
  @Column({ type: 'text', nullable: true }) clientId: string | null;
  @Column() title: string;
  @Column({ type: 'text', default: '' }) description: string;
  @Column({ type: 'integer' }) startedAt: number;
  @Column({ type: 'integer' }) endedAt: number;
  @Column({ default: 0 }) durationSec: number;
  @Column({ default: 'public' }) visibility: string; // public | private
  @Column({ type: 'integer', nullable: true }) routineId: number | null;
  @Column({ type: 'simple-json', default: '[]' }) photoUrls: string[];
  @Column({ type: 'real', default: 0 }) volumeKg: number;
  @Column({ default: 0 }) setCount: number;
  @Column({ default: 0 }) reps: number;
  @Column({ default: 0 }) prCount: number;
  @Column({ type: 'integer' }) createdAt: number;
  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId' })
  user: Relation<User>;
  @OneToMany(() => WorkoutExercise, (e) => e.workout, { cascade: true })
  exercises: Relation<WorkoutExercise>[];
}

@Entity()
@Index(['workoutId'])
@Index(['exerciseId'])
export class WorkoutExercise {
  @PrimaryGeneratedColumn() id: number;
  @Column() workoutId: number;
  @Column() exerciseId: number;
  @Column({ default: 0 }) position: number;
  @Column({ type: 'text', default: '' }) notes: string;
  @Column({ type: 'integer', nullable: true }) supersetId: number | null;
  @ManyToOne(() => Workout, (w) => w.exercises, {
    onDelete: 'CASCADE',
    orphanedRowAction: 'delete',
  })
  @JoinColumn({ name: 'workoutId' })
  workout: Relation<Workout>;
  @ManyToOne(() => Exercise, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'exerciseId' })
  exercise: Relation<Exercise>;
  @OneToMany(() => WorkoutSet, (s) => s.workoutExercise, { cascade: true })
  sets: Relation<WorkoutSet>[];
}

@Entity()
@Index(['workoutExerciseId'])
export class WorkoutSet {
  @PrimaryGeneratedColumn() id: number;
  @Column() workoutExerciseId: number;
  @Column({ default: 0 }) position: number;
  @Column({ default: 'normal' }) type: string;
  @Column({ type: 'real', nullable: true }) weightKg: number | null;
  @Column({ type: 'integer', nullable: true }) reps: number | null;
  @Column({ type: 'real', nullable: true }) distanceM: number | null;
  @Column({ type: 'integer', nullable: true }) durationSec: number | null;
  @Column({ type: 'real', nullable: true }) rpe: number | null;
  /** Personal records this set earned, e.g. ["weight","1rm"]. */
  @Column({ type: 'simple-json', default: '[]' }) prs: string[];
  @ManyToOne(() => WorkoutExercise, (e) => e.sets, {
    onDelete: 'CASCADE',
    orphanedRowAction: 'delete',
  })
  @JoinColumn({ name: 'workoutExerciseId' })
  workoutExercise: Relation<WorkoutExercise>;
}

@Entity({ name: 'workout_like' })
@Index(['userId', 'workoutId'], { unique: true })
@Index(['workoutId'])
export class Like {
  @PrimaryGeneratedColumn() id: number;
  @Column() userId: number;
  @Column() workoutId: number;
  @Column({ type: 'integer' }) createdAt: number;
  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId' })
  user: Relation<User>;
  @ManyToOne(() => Workout, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'workoutId' })
  workout: Relation<Workout>;
}

@Entity({ name: 'workout_comment' })
@Index(['workoutId'])
export class Comment {
  @PrimaryGeneratedColumn() id: number;
  @Column() userId: number;
  @Column() workoutId: number;
  @Column({ type: 'text' }) text: string;
  @Column({ type: 'integer' }) createdAt: number;
  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId' })
  user: Relation<User>;
  @ManyToOne(() => Workout, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'workoutId' })
  workout: Relation<Workout>;
}

@Entity()
@Index(['userId', 'date'])
export class Measurement {
  @PrimaryGeneratedColumn() id: number;
  @Column() userId: number;
  /** Local calendar day, YYYY-MM-DD. */
  @Column() date: string;
  @Column({ type: 'real', nullable: true }) weightKg: number | null;
  @Column({ type: 'real', nullable: true }) bodyFatPct: number | null;
  /** Body part sizes in cm, e.g. { waist: 82, chest: 104 }. */
  @Column({ type: 'simple-json', default: '{}' }) parts: Record<string, number>;
  @Column({ type: 'text', nullable: true }) photoUrl: string | null;
  @Column({ type: 'integer' }) createdAt: number;
  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId' })
  user: Relation<User>;
}

@Entity()
@Index(['userId', 'createdAt'])
export class Notification {
  @PrimaryGeneratedColumn() id: number;
  /** Who receives it. */
  @Column() userId: number;
  /** Who caused it. */
  @Column() actorId: number;
  @Column() type: string; // like | comment | follow | follow_request | follow_accept
  @Column({ type: 'integer', nullable: true }) workoutId: number | null;
  @Column({ default: false }) read: boolean;
  @Column({ type: 'integer' }) createdAt: number;
  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId' })
  user: Relation<User>;
  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'actorId' })
  actor: Relation<User>;
  @ManyToOne(() => Workout, { onDelete: 'CASCADE', nullable: true })
  @JoinColumn({ name: 'workoutId' })
  workout: Relation<Workout> | null;
}

@Entity()
export class Setting {
  @PrimaryColumn() key: string;
  @Column({ type: 'text' }) value: string;
}

export const ENTITIES = [
  User,
  Follow,
  Exercise,
  RoutineFolder,
  Routine,
  RoutineExercise,
  Workout,
  WorkoutExercise,
  WorkoutSet,
  Like,
  Comment,
  Measurement,
  Notification,
  Setting,
];
