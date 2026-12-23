import {
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  type OnModuleInit,
} from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, IsNull, Repository } from 'typeorm';
import { z } from 'zod';
import { AccessService } from '../common/access.service.js';
import { EQUIPMENT, EXERCISE_TYPES, MUSCLES } from '../common/views.js';
import { Exercise, User } from '../db/entities.js';
import { estimate1rm } from '../workouts/pr.js';
import { SEED_EXERCISES } from './seed-data.js';

export const exerciseSchema = z.object({
  name: z.string().trim().min(1).max(80),
  equipment: z.enum(EQUIPMENT).default('none'),
  primaryMuscle: z.enum(MUSCLES).default('other'),
  secondaryMuscles: z.array(z.enum(MUSCLES)).max(8).default([]),
  type: z.enum(EXERCISE_TYPES).default('weight_reps'),
  instructions: z.string().max(4000).default(''),
});
export type ExerciseInput = z.infer<typeof exerciseSchema>;

function view(e: Exercise, uses = 0, lastUsedAt: number | null = null) {
  return {
    id: e.id,
    name: e.name,
    equipment: e.equipment,
    primaryMuscle: e.primaryMuscle,
    secondaryMuscles: e.secondaryMuscles ?? [],
    type: e.type,
    custom: e.ownerId !== null,
    instructions: e.instructions,
    uses,
    lastUsedAt,
  };
}

export interface Best {
  value: number;
  startedAt: number;
  workoutId: number;
}

@Injectable()
export class ExercisesService implements OnModuleInit {
  private readonly log = new Logger(ExercisesService.name);

  constructor(
    @InjectRepository(Exercise)
    private readonly exercises: Repository<Exercise>,
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectDataSource() private readonly db: DataSource,
    private readonly access: AccessService,
  ) {}

  /** Adds any built-in exercise that is not in the database yet. Never removes or renames one. */
  async onModuleInit(): Promise<void> {
    const existing = await this.exercises.find({
      where: { ownerId: IsNull() },
      select: { name: true },
    });
    const have = new Set(existing.map((e) => e.name.toLowerCase()));
    const missing = SEED_EXERCISES.map((line) => line.split('|')).filter(
      ([name]) => !have.has(name.toLowerCase()),
    );
    if (!missing.length) return;
    await this.exercises.save(
      missing.map(([name, equipment, primaryMuscle, secondary, type]) =>
        this.exercises.create({
          name,
          equipment,
          primaryMuscle,
          secondaryMuscles: secondary ? secondary.split(',') : [],
          type,
          ownerId: null,
        }),
      ),
      { chunk: 100 },
    );
    this.log.log(`Added ${missing.length} built-in exercises`);
  }

  /** The built-in library plus the user's own exercises, with how often they have used each. */
  async list(userId: number) {
    const [rows, usage] = await Promise.all([
      this.exercises.find({
        where: [{ ownerId: IsNull() }, { ownerId: userId, archived: false }],
      }),
      this.db.query(
        `SELECT we.exerciseId AS id, COUNT(DISTINCT we.workoutId) AS uses, MAX(w.startedAt) AS lastUsedAt
           FROM workout_exercise we JOIN workout w ON w.id = we.workoutId
          WHERE w.userId = ? GROUP BY we.exerciseId`,
        [userId],
      ) as Promise<{ id: number; uses: number; lastUsedAt: number }[]>,
    ]);
    const used = new Map(usage.map((u) => [u.id, u]));
    return rows
      .map((e) =>
        view(
          e,
          Number(used.get(e.id)?.uses ?? 0),
          used.get(e.id)?.lastUsedAt ?? null,
        ),
      )
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  async create(userId: number, input: ExerciseInput) {
    return view(
      await this.exercises.save(
        this.exercises.create({ ...input, ownerId: userId }),
      ),
    );
  }

  private async own(userId: number, id: number): Promise<Exercise> {
    const exercise = await this.exercises.findOneBy({ id });
    if (!exercise) throw new NotFoundException('Exercise not found');
    if (exercise.ownerId !== userId)
      throw new ForbiddenException('Built-in exercises cannot be changed');
    return exercise;
  }

  async update(userId: number, id: number, input: ExerciseInput) {
    const exercise = await this.own(userId, id);
    Object.assign(exercise, input);
    return view(await this.exercises.save(exercise));
  }

  /** A custom exercise with history is hidden rather than deleted, so old workouts keep it. */
  async remove(userId: number, id: number): Promise<void> {
    const exercise = await this.own(userId, id);
    const [{ n }]: { n: number }[] = await this.db.query(
      'SELECT COUNT(*) AS n FROM workout_exercise WHERE exerciseId = ?',
      [id],
    );
    if (Number(n) > 0) {
      exercise.archived = true;
      await this.exercises.save(exercise);
    } else {
      await this.exercises.delete({ id });
    }
  }

  /** One person's whole history of an exercise: progress per workout, records, and recent sessions. */
  async stats(viewerId: number, exerciseId: number, userId: number) {
    const exercise = await this.exercises.findOneBy({ id: exerciseId });
    if (!exercise) throw new NotFoundException('Exercise not found');
    const owner = await this.users.findOneBy({ id: userId });
    if (!owner) throw new NotFoundException('User not found');
    const allowed = await this.access.canView(viewerId, owner);

    const rows: {
      workoutId: number;
      title: string;
      startedAt: number;
      notes: string;
      type: string;
      weightKg: number | null;
      reps: number | null;
      distanceM: number | null;
      durationSec: number | null;
      rpe: number | null;
      prs: string;
    }[] = allowed
      ? await this.db.query(
          `SELECT w.id AS workoutId, w.title, w.startedAt, we.notes,
                  s.type, s.weightKg, s.reps, s.distanceM, s.durationSec, s.rpe, s.prs
             FROM workout_set s
             JOIN workout_exercise we ON we.id = s.workoutExerciseId
             JOIN workout w ON w.id = we.workoutId
            WHERE w.userId = ? AND we.exerciseId = ? ${viewerId === userId ? '' : "AND w.visibility = 'public'"}
            ORDER BY w.startedAt, w.id, we.position, s.position`,
          [userId, exerciseId],
        )
      : [];

    const records: Record<string, Best> = {};
    const bestByReps = new Map<number, Best>();
    const bump = (
      key: string,
      value: number,
      row: { startedAt: number; workoutId: number },
    ) => {
      if (value > 0 && (!records[key] || value > records[key].value)) {
        records[key] = {
          value,
          startedAt: row.startedAt,
          workoutId: row.workoutId,
        };
      }
    };

    const sessions: {
      workoutId: number;
      title: string;
      startedAt: number;
      notes: string;
      sets: unknown[];
      heaviest: number;
      oneRm: number;
      bestSetVolume: number;
      sessionVolume: number;
      totalReps: number;
      bestReps: number;
      duration: number;
      distance: number;
    }[] = [];

    for (const row of rows) {
      let session = sessions[sessions.length - 1];
      if (!session || session.workoutId !== row.workoutId) {
        session = {
          workoutId: row.workoutId,
          title: row.title,
          startedAt: row.startedAt,
          notes: row.notes,
          sets: [],
          heaviest: 0,
          oneRm: 0,
          bestSetVolume: 0,
          sessionVolume: 0,
          totalReps: 0,
          bestReps: 0,
          duration: 0,
          distance: 0,
        };
        sessions.push(session);
      }
      session.sets.push({
        type: row.type,
        weightKg: row.weightKg,
        reps: row.reps,
        distanceM: row.distanceM,
        durationSec: row.durationSec,
        rpe: row.rpe,
        prs: JSON.parse(row.prs || '[]'),
      });
      if (row.type === 'warmup') continue;
      const w = row.weightKg ?? 0;
      const r = row.reps ?? 0;
      session.heaviest = Math.max(session.heaviest, w);
      session.bestReps = Math.max(session.bestReps, r);
      session.totalReps += r;
      session.duration += row.durationSec ?? 0;
      session.distance += row.distanceM ?? 0;
      if (w > 0 && r > 0) {
        session.oneRm = Math.max(session.oneRm, estimate1rm(w, r));
        session.bestSetVolume = Math.max(session.bestSetVolume, w * r);
        session.sessionVolume += w * r;
        const best = bestByReps.get(r);
        if (!best || w > best.value)
          bestByReps.set(r, {
            value: w,
            startedAt: row.startedAt,
            workoutId: row.workoutId,
          });
      }
      bump('weight', w, row);
      bump('reps', r, row);
      bump('oneRm', w > 0 && r > 0 ? estimate1rm(w, r) : 0, row);
      bump('setVolume', w * r, row);
      bump('duration', row.durationSec ?? 0, row);
      bump('distance', row.distanceM ?? 0, row);
    }
    for (const s of sessions) bump('sessionVolume', s.sessionVolume, s);

    return {
      exercise: view(exercise),
      canView: allowed,
      records,
      bestByReps: [...bestByReps.entries()]
        .sort((a, b) => a[0] - b[0])
        .map(([reps, best]) => ({
          reps,
          weightKg: best.value,
          startedAt: best.startedAt,
          workoutId: best.workoutId,
        })),
      series: sessions.map(
        ({ sets: _sets, notes: _notes, title: _title, ...numbers }) => numbers,
      ),
      history: sessions
        .slice(-40)
        .reverse()
        .map((s) => ({
          workoutId: s.workoutId,
          title: s.title,
          startedAt: s.startedAt,
          notes: s.notes,
          sets: s.sets,
        })),
    };
  }
}
