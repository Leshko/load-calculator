import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, type EntityManager, In, Repository } from 'typeorm';
import { z } from 'zod';
import { AccessService } from '../common/access.service.js';
import {
  SET_TYPES,
  uploadUrl,
  userSummary,
  type UserSummary,
} from '../common/views.js';
import {
  Comment,
  Exercise,
  Like,
  User,
  Workout,
  WorkoutExercise,
  WorkoutSet,
} from '../db/entities.js';
import { awardPrs, type PrRow } from './pr.js';

const num = z.number().finite().min(0).max(1_000_000).nullable().optional();

export const setSchema = z.object({
  type: z.enum(SET_TYPES).default('normal'),
  weightKg: num,
  reps: z.number().int().min(0).max(100_000).nullable().optional(),
  distanceM: num,
  durationSec: z.number().int().min(0).max(1_000_000).nullable().optional(),
  rpe: z.number().min(1).max(10).nullable().optional(),
});

export const workoutExerciseSchema = z.object({
  exerciseId: z.number().int().positive(),
  notes: z.string().max(2000).default(''),
  supersetId: z.number().int().min(0).max(1000).nullable().optional(),
  sets: z.array(setSchema).max(100),
});

export const workoutSchema = z.object({
  clientId: z.string().min(8).max(64).optional(),
  title: z.string().trim().min(1).max(120),
  description: z.string().max(5000).default(''),
  startedAt: z.number().int().positive(),
  endedAt: z.number().int().positive(),
  durationSec: z
    .number()
    .int()
    .min(0)
    .max(7 * 86_400)
    .optional(),
  visibility: z.enum(['public', 'private']).default('public'),
  routineId: z.number().int().positive().nullable().optional(),
  photoUrls: z.array(uploadUrl).max(4).default([]),
  exercises: z.array(workoutExerciseSchema).max(100),
});
export type WorkoutInput = z.infer<typeof workoutSchema>;

export interface WorkoutView {
  id: number;
  user: UserSummary;
  title: string;
  description: string;
  startedAt: number;
  endedAt: number;
  durationSec: number;
  visibility: string;
  routineId: number | null;
  photoUrls: string[];
  volumeKg: number;
  setCount: number;
  reps: number;
  prCount: number;
  likeCount: number;
  liked: boolean;
  commentCount: number;
  exercises: {
    exerciseId: number;
    name: string;
    type: string;
    equipment: string;
    primaryMuscle: string;
    notes: string;
    supersetId: number | null;
    sets: {
      type: string;
      weightKg: number | null;
      reps: number | null;
      distanceM: number | null;
      durationSec: number | null;
      rpe: number | null;
      prs: string[];
    }[];
  }[];
}

const PAGE = 15;

@Injectable()
export class WorkoutsService {
  constructor(
    @InjectRepository(Workout) private readonly workouts: Repository<Workout>,
    @InjectRepository(Exercise)
    private readonly exercises: Repository<Exercise>,
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(Like) private readonly likes: Repository<Like>,
    @InjectRepository(Comment) private readonly comments: Repository<Comment>,
    @InjectDataSource() private readonly db: DataSource,
    private readonly access: AccessService,
  ) {}

  // ---------- saving ----------

  /** Exercises a user may log: the built-in ones and their own. */
  private async usableExercises(
    userId: number,
    ids: number[],
  ): Promise<Map<number, Exercise>> {
    const unique = [...new Set(ids)];
    const found = unique.length
      ? await this.exercises.findBy({ id: In(unique) })
      : [];
    const map = new Map(
      found
        .filter((e) => e.ownerId === null || e.ownerId === userId)
        .map((e) => [e.id, e]),
    );
    if (map.size !== unique.length)
      throw new BadRequestException('One of the exercises no longer exists');
    return map;
  }

  private buildExercises(input: WorkoutInput): WorkoutExercise[] {
    return input.exercises.map((e, position) => {
      const we = new WorkoutExercise();
      we.exerciseId = e.exerciseId;
      we.position = position;
      we.notes = e.notes;
      we.supersetId = e.supersetId ?? null;
      we.sets = e.sets.map((s, i) => {
        const set = new WorkoutSet();
        set.position = i;
        set.type = s.type;
        set.weightKg = s.weightKg ?? null;
        set.reps = s.reps ?? null;
        set.distanceM = s.distanceM ?? null;
        set.durationSec = s.durationSec ?? null;
        set.rpe = s.rpe ?? null;
        set.prs = [];
        return set;
      });
      return we;
    });
  }

  private applyTotals(workout: Workout, input: WorkoutInput): void {
    let volume = 0;
    let reps = 0;
    let sets = 0;
    for (const e of input.exercises) {
      for (const s of e.sets) {
        sets++;
        if (s.type === 'warmup') continue;
        reps += s.reps ?? 0;
        volume += (s.weightKg ?? 0) * (s.reps ?? 0);
      }
    }
    workout.volumeKg = volume;
    workout.reps = reps;
    workout.setCount = sets;
  }

  private applyFields(workout: Workout, input: WorkoutInput): void {
    if (input.endedAt < input.startedAt)
      throw new BadRequestException('The workout ends before it starts');
    workout.title = input.title;
    workout.description = input.description;
    workout.startedAt = input.startedAt;
    workout.endedAt = input.endedAt;
    workout.durationSec =
      input.durationSec ?? Math.round((input.endedAt - input.startedAt) / 1000);
    workout.visibility = input.visibility;
    workout.routineId = input.routineId ?? null;
    workout.photoUrls = input.photoUrls;
    this.applyTotals(workout, input);
  }

  async create(user: User, input: WorkoutInput): Promise<WorkoutView> {
    if (input.clientId) {
      const existing = await this.workouts.findOneBy({
        userId: user.id,
        clientId: input.clientId,
      });
      if (existing) return this.getView(user.id, existing.id);
    }
    const exerciseIds = input.exercises.map((e) => e.exerciseId);
    await this.usableExercises(user.id, exerciseIds);
    const workout = new Workout();
    workout.userId = user.id;
    workout.clientId = input.clientId ?? null;
    workout.createdAt = Date.now();
    this.applyFields(workout, input);
    workout.exercises = this.buildExercises(input);
    const saved = await this.workouts.save(workout);
    await this.recomputePrs(user.id, exerciseIds);
    return this.getView(user.id, saved.id);
  }

  /** Many workouts at once (importing history). Records are worked out once at the end. */
  async createMany(
    userId: number,
    inputs: WorkoutInput[],
    manager: EntityManager,
  ): Promise<number[]> {
    const ids = new Set<number>();
    for (const input of inputs) {
      const workout = new Workout();
      workout.userId = userId;
      workout.clientId = null;
      workout.createdAt = Date.now();
      this.applyFields(workout, input);
      workout.exercises = this.buildExercises(input);
      await manager.getRepository(Workout).save(workout);
      for (const e of input.exercises) ids.add(e.exerciseId);
    }
    return [...ids];
  }

  private async owned(userId: number, id: number): Promise<Workout> {
    const workout = await this.workouts.findOne({
      where: { id },
      relations: { exercises: true },
    });
    if (!workout) throw new NotFoundException('Workout not found');
    if (workout.userId !== userId)
      throw new ForbiddenException('That is not your workout');
    return workout;
  }

  async update(
    user: User,
    id: number,
    input: WorkoutInput,
  ): Promise<WorkoutView> {
    const workout = await this.owned(user.id, id);
    const newIds = input.exercises.map((e) => e.exerciseId);
    const oldIds = workout.exercises.map((e) => e.exerciseId);
    // Old workouts may contain exercises that were archived since; they stay usable in an edit.
    const stillThere = new Set(oldIds);
    await this.usableExercises(
      user.id,
      newIds.filter((x) => !stillThere.has(x)),
    );

    await this.db.transaction(async (manager) => {
      await manager.getRepository(WorkoutExercise).delete({ workoutId: id });
      const fresh = await manager
        .getRepository(Workout)
        .findOneByOrFail({ id });
      this.applyFields(fresh, input);
      await manager.getRepository(Workout).save(fresh);
      const rows = this.buildExercises(input);
      for (const row of rows) row.workoutId = id;
      await manager.getRepository(WorkoutExercise).save(rows);
    });
    await this.recomputePrs(user.id, [...oldIds, ...newIds], this.db.manager, [
      id,
    ]);
    return this.getView(user.id, id);
  }

  async remove(user: User, id: number): Promise<void> {
    const workout = await this.owned(user.id, id);
    const ids = workout.exercises.map((e) => e.exerciseId);
    await this.workouts.delete({ id });
    await this.recomputePrs(user.id, ids);
  }

  /** Re-reads one user's history of the given exercises and re-awards every record. */
  async recomputePrs(
    userId: number,
    exerciseIds: number[],
    manager: EntityManager = this.db.manager,
    alsoRecount: number[] = [],
  ): Promise<void> {
    const ids = [...new Set(exerciseIds)];
    // A workout whose sets were replaced needs its record count redone even if no set changed.
    const changedWorkouts = new Set<number>(alsoRecount);
    if (!ids.length && !changedWorkouts.size) return;
    const marks = ids.map(() => '?').join(',');
    const rows: (PrRow & {
      exerciseId: number;
      exType: string;
      prs: string;
    })[] = !ids.length
      ? []
      : await manager.query(
          `SELECT s.id, s.type, s.weightKg, s.reps, s.distanceM, s.durationSec, s.prs,
              we.exerciseId AS exerciseId, w.id AS workoutId, e.type AS exType
         FROM workout_set s
         JOIN workout_exercise we ON we.id = s.workoutExerciseId
         JOIN workout w ON w.id = we.workoutId
         JOIN exercise e ON e.id = we.exerciseId
        WHERE w.userId = ? AND we.exerciseId IN (${marks})
        ORDER BY we.exerciseId, w.startedAt, w.id, we.position, s.position`,
          [userId, ...ids],
        );
    let i = 0;
    while (i < rows.length) {
      let j = i;
      while (j < rows.length && rows[j].exerciseId === rows[i].exerciseId) j++;
      const group = rows.slice(i, j);
      const awards = awardPrs(group[0].exType, group);
      for (const row of group) {
        const next = JSON.stringify(awards.get(row.id) ?? []);
        if (next !== (row.prs || '[]')) {
          await manager.query('UPDATE workout_set SET prs = ? WHERE id = ?', [
            next,
            row.id,
          ]);
          changedWorkouts.add(row.workoutId);
        }
      }
      i = j;
    }
    const changed = [...changedWorkouts];
    for (let k = 0; k < changed.length; k += 500) {
      const chunk = changed.slice(k, k + 500);
      await manager.query(
        `UPDATE workout SET prCount = (
            SELECT COALESCE(SUM(json_array_length(s.prs)), 0)
              FROM workout_set s JOIN workout_exercise we ON we.id = s.workoutExerciseId
             WHERE we.workoutId = workout.id)
          WHERE id IN (${chunk.map(() => '?').join(',')})`,
        chunk,
      );
    }
  }

  // ---------- reading ----------

  private async load(ids: number[]): Promise<Workout[]> {
    if (!ids.length) return [];
    const rows = await this.workouts.find({
      where: { id: In(ids) },
      relations: { user: true, exercises: { exercise: true, sets: true } },
    });
    const order = new Map(ids.map((id, i) => [id, i]));
    rows.sort((a, b) => order.get(a.id)! - order.get(b.id)!);
    for (const w of rows) {
      w.exercises.sort((a, b) => a.position - b.position);
      for (const e of w.exercises)
        e.sets.sort((a, b) => a.position - b.position);
    }
    return rows;
  }

  private async counts(
    table: string,
    ids: number[],
  ): Promise<Map<number, number>> {
    const rows: { workoutId: number; n: number }[] = await this.db.query(
      `SELECT workoutId, COUNT(*) AS n FROM ${table} WHERE workoutId IN (${ids.map(() => '?').join(',')}) GROUP BY workoutId`,
      ids,
    );
    return new Map(rows.map((r) => [r.workoutId, Number(r.n)]));
  }

  private async toViews(
    viewerId: number,
    workouts: Workout[],
  ): Promise<WorkoutView[]> {
    if (!workouts.length) return [];
    const ids = workouts.map((w) => w.id);
    const [likeCounts, commentCounts, mine] = await Promise.all([
      this.counts('workout_like', ids),
      this.counts('workout_comment', ids),
      this.likes.find({
        where: { userId: viewerId, workoutId: In(ids) },
        select: { workoutId: true },
      }),
    ]);
    const liked = new Set(mine.map((l) => l.workoutId));
    return workouts.map((w) => ({
      id: w.id,
      user: userSummary(w.user),
      title: w.title,
      description: w.description,
      startedAt: w.startedAt,
      endedAt: w.endedAt,
      durationSec: w.durationSec,
      visibility: w.visibility,
      routineId: w.routineId,
      photoUrls: w.photoUrls ?? [],
      volumeKg: w.volumeKg,
      setCount: w.setCount,
      reps: w.reps,
      prCount: w.prCount,
      likeCount: likeCounts.get(w.id) ?? 0,
      liked: liked.has(w.id),
      commentCount: commentCounts.get(w.id) ?? 0,
      exercises: w.exercises.map((e) => ({
        exerciseId: e.exerciseId,
        name: e.exercise.name,
        type: e.exercise.type,
        equipment: e.exercise.equipment,
        primaryMuscle: e.exercise.primaryMuscle,
        notes: e.notes,
        supersetId: e.supersetId,
        sets: e.sets.map((s) => ({
          type: s.type,
          weightKg: s.weightKg,
          reps: s.reps,
          distanceM: s.distanceM,
          durationSec: s.durationSec,
          rpe: s.rpe,
          prs: s.prs ?? [],
        })),
      })),
    }));
  }

  private async page(viewerId: number, sql: string, params: unknown[]) {
    const rows: { id: number; startedAt: number }[] = await this.db.query(
      `${sql} ORDER BY w.startedAt DESC, w.id DESC LIMIT ${PAGE + 1}`,
      params,
    );
    const pageRows = rows.slice(0, PAGE);
    const items = await this.toViews(
      viewerId,
      await this.load(pageRows.map((r) => r.id)),
    );
    return {
      items,
      nextBefore:
        rows.length > PAGE ? pageRows[pageRows.length - 1].startedAt : null,
    };
  }

  /** Workouts from the viewer and the people they follow, newest first. */
  feed(viewerId: number, before: number) {
    return this.page(
      viewerId,
      `SELECT w.id, w.startedAt FROM workout w
        WHERE w.startedAt < ?
          AND (w.userId = ? OR (w.visibility = 'public' AND w.userId IN (
                SELECT followingId FROM follow WHERE followerId = ? AND status = 'accepted')))`,
      [before, viewerId, viewerId],
    );
  }

  /** Public workouts from everyone else on this server whose profile is open. */
  discover(viewerId: number, before: number) {
    return this.page(
      viewerId,
      `SELECT w.id, w.startedAt FROM workout w JOIN user u ON u.id = w.userId
        WHERE w.startedAt < ? AND w.userId <> ? AND w.visibility = 'public' AND u.isPrivate = 0`,
      [before, viewerId],
    );
  }

  async forUser(viewerId: number, userId: number, before: number) {
    const owner = await this.users.findOneBy({ id: userId });
    if (!owner) throw new NotFoundException('User not found');
    if (!(await this.access.canView(viewerId, owner)))
      return { items: [], nextBefore: null };
    return this.page(
      viewerId,
      `SELECT w.id, w.startedAt FROM workout w
        WHERE w.startedAt < ? AND w.userId = ? ${viewerId === userId ? '' : "AND w.visibility = 'public'"}`,
      [before, userId],
    );
  }

  /** Loads a workout the viewer is allowed to see, or answers 404. */
  private async visible(viewerId: number, id: number): Promise<Workout> {
    const [workout] = await this.load([id]);
    if (!workout) throw new NotFoundException('Workout not found');
    const allowed =
      workout.userId === viewerId ||
      (workout.visibility === 'public' &&
        (await this.access.canView(viewerId, workout.user)));
    if (!allowed) throw new NotFoundException('Workout not found');
    return workout;
  }

  async getView(viewerId: number, id: number): Promise<WorkoutView> {
    const [view] = await this.toViews(viewerId, [
      await this.visible(viewerId, id),
    ]);
    return view;
  }

  /** Every workout of one user, oldest first, for the export file. */
  async exportAll(userId: number): Promise<WorkoutView[]> {
    const rows: { id: number }[] = await this.db.query(
      'SELECT id FROM workout WHERE userId = ? ORDER BY startedAt, id',
      [userId],
    );
    const out: WorkoutView[] = [];
    for (let i = 0; i < rows.length; i += 200) {
      const chunk = rows.slice(i, i + 200).map((r) => r.id);
      out.push(...(await this.toViews(userId, await this.load(chunk))));
    }
    return out;
  }

  /** What the user did last time for each exercise, to show beside the sets they are about to do. */
  async previous(userId: number, exerciseIds: number[]) {
    const out: Record<
      number,
      { workoutId: number; startedAt: number; notes: string; sets: unknown[] }
    > = {};
    for (const exerciseId of [...new Set(exerciseIds)].slice(0, 60)) {
      const [last]: {
        id: number;
        workoutId: number;
        startedAt: number;
        notes: string;
      }[] = await this.db.query(
        `SELECT we.id, we.workoutId, we.notes, w.startedAt FROM workout_exercise we
           JOIN workout w ON w.id = we.workoutId
          WHERE w.userId = ? AND we.exerciseId = ?
          ORDER BY w.startedAt DESC, we.position LIMIT 1`,
        [userId, exerciseId],
      );
      if (!last) continue;
      const sets = await this.db.query(
        `SELECT type, weightKg, reps, distanceM, durationSec, rpe FROM workout_set
          WHERE workoutExerciseId = ? ORDER BY position`,
        [last.id],
      );
      out[exerciseId] = {
        workoutId: last.workoutId,
        startedAt: last.startedAt,
        notes: last.notes,
        sets,
      };
    }
    return out;
  }

  // ---------- likes and comments ----------

  async like(user: User, id: number): Promise<void> {
    const workout = await this.visible(user.id, id);
    if (await this.likes.existsBy({ userId: user.id, workoutId: id })) return;
    await this.likes.save(
      this.likes.create({
        userId: user.id,
        workoutId: id,
        createdAt: Date.now(),
      }),
    );
    await this.access.notify(workout.userId, user.id, 'like', id);
  }

  async unlike(user: User, id: number): Promise<void> {
    const workout = await this.visible(user.id, id);
    await this.likes.delete({ userId: user.id, workoutId: id });
    await this.access.clearNotification(workout.userId, user.id, 'like', id);
  }

  async likers(viewerId: number, id: number): Promise<UserSummary[]> {
    await this.visible(viewerId, id);
    const rows = await this.likes.find({
      where: { workoutId: id },
      relations: { user: true },
      order: { id: 'DESC' },
    });
    return rows.map((r) => userSummary(r.user));
  }

  async listComments(viewerId: number, id: number) {
    await this.visible(viewerId, id);
    const rows = await this.comments.find({
      where: { workoutId: id },
      relations: { user: true },
      order: { id: 'ASC' },
    });
    return rows.map((c) => ({
      id: c.id,
      user: userSummary(c.user),
      text: c.text,
      createdAt: c.createdAt,
    }));
  }

  async addComment(user: User, id: number, text: string) {
    const workout = await this.visible(user.id, id);
    const saved = await this.comments.save(
      this.comments.create({
        userId: user.id,
        workoutId: id,
        text,
        createdAt: Date.now(),
      }),
    );
    await this.access.notify(workout.userId, user.id, 'comment', id);
    return {
      id: saved.id,
      user: userSummary(user),
      text: saved.text,
      createdAt: saved.createdAt,
    };
  }

  /** The comment's writer or the workout's owner may delete it. */
  async removeComment(user: User, commentId: number): Promise<void> {
    const comment = await this.comments.findOne({
      where: { id: commentId },
      relations: { workout: true },
    });
    if (!comment) throw new NotFoundException('Comment not found');
    if (comment.userId !== user.id && comment.workout.userId !== user.id) {
      throw new ForbiddenException('You cannot delete that comment');
    }
    await this.comments.delete({ id: commentId });
  }
}
