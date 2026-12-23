import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';
import { z } from 'zod';
import { SET_TYPES, userSummary } from '../common/views.js';
import {
  Exercise,
  Routine,
  RoutineExercise,
  RoutineFolder,
} from '../db/entities.js';

const num = z.number().finite().min(0).max(1_000_000).nullable().default(null);

const routineSetSchema = z.object({
  type: z.enum(SET_TYPES).default('normal'),
  weightKg: num,
  reps: z.number().int().min(0).max(100_000).nullable().default(null),
  distanceM: num,
  durationSec: z.number().int().min(0).max(1_000_000).nullable().default(null),
});

export const routineSchema = z.object({
  title: z.string().trim().min(1).max(120),
  notes: z.string().max(5000).default(''),
  folderId: z.number().int().positive().nullable().default(null),
  exercises: z
    .array(
      z.object({
        exerciseId: z.number().int().positive(),
        notes: z.string().max(2000).default(''),
        supersetId: z.number().int().min(0).max(1000).nullable().default(null),
        restSec: z.number().int().min(0).max(3600).nullable().default(null),
        sets: z.array(routineSetSchema).max(100),
      }),
    )
    .max(100),
});
export type RoutineInput = z.infer<typeof routineSchema>;

export const folderSchema = z.object({
  name: z.string().trim().min(1).max(60),
});
export const orderSchema = z.object({
  folders: z.array(z.number().int().positive()).max(500),
  routines: z
    .array(
      z.object({
        id: z.number().int().positive(),
        folderId: z.number().int().positive().nullable(),
      }),
    )
    .max(2000),
});

@Injectable()
export class RoutinesService {
  constructor(
    @InjectRepository(Routine) private readonly routines: Repository<Routine>,
    @InjectRepository(RoutineFolder)
    private readonly folders: Repository<RoutineFolder>,
    @InjectRepository(Exercise)
    private readonly exercises: Repository<Exercise>,
    @InjectDataSource() private readonly db: DataSource,
  ) {}

  private view(r: Routine) {
    return {
      id: r.id,
      userId: r.userId,
      owner: r.user ? userSummary(r.user) : undefined,
      folderId: r.folderId,
      title: r.title,
      notes: r.notes,
      position: r.position,
      updatedAt: r.updatedAt,
      exercises: [...r.exercises]
        .sort((a, b) => a.position - b.position)
        .map((e) => ({
          exerciseId: e.exerciseId,
          name: e.exercise.name,
          type: e.exercise.type,
          equipment: e.exercise.equipment,
          primaryMuscle: e.exercise.primaryMuscle,
          notes: e.notes,
          supersetId: e.supersetId,
          restSec: e.restSec,
          sets: e.sets ?? [],
        })),
    };
  }

  async list(userId: number) {
    const [folders, routines] = await Promise.all([
      this.folders.find({
        where: { userId },
        order: { position: 'ASC', id: 'ASC' },
      }),
      this.routines.find({
        where: { userId },
        relations: { exercises: { exercise: true } },
        order: { position: 'ASC', id: 'ASC' },
      }),
    ]);
    return {
      folders: folders.map((f) => ({
        id: f.id,
        name: f.name,
        position: f.position,
      })),
      routines: routines.map((r) => this.view(r)),
    };
  }

  /** Any logged-in user may open a routine by its link; that is how routines are shared. */
  async get(id: number) {
    const routine = await this.routines.findOne({
      where: { id },
      relations: { user: true, exercises: { exercise: true } },
    });
    if (!routine) throw new NotFoundException('Routine not found');
    return this.view(routine);
  }

  private async checkExercises(userId: number, ids: number[]): Promise<void> {
    const unique = [...new Set(ids)];
    const found = unique.length
      ? await this.exercises.findBy({ id: In(unique) })
      : [];
    const ok = found.filter((e) => e.ownerId === null || e.ownerId === userId);
    if (ok.length !== unique.length)
      throw new BadRequestException('One of the exercises no longer exists');
  }

  private async checkFolder(
    userId: number,
    folderId: number | null,
  ): Promise<void> {
    if (
      folderId !== null &&
      !(await this.folders.existsBy({ id: folderId, userId }))
    ) {
      throw new BadRequestException('That folder no longer exists');
    }
  }

  private rows(input: RoutineInput): RoutineExercise[] {
    return input.exercises.map((e, position) => {
      const row = new RoutineExercise();
      row.exerciseId = e.exerciseId;
      row.position = position;
      row.notes = e.notes;
      row.supersetId = e.supersetId;
      row.restSec = e.restSec;
      row.sets = e.sets;
      return row;
    });
  }

  async create(userId: number, input: RoutineInput) {
    await this.checkExercises(
      userId,
      input.exercises.map((e) => e.exerciseId),
    );
    await this.checkFolder(userId, input.folderId);
    const last = await this.routines.findOne({
      where: { userId },
      order: { position: 'DESC' },
    });
    const routine = new Routine();
    routine.userId = userId;
    routine.folderId = input.folderId;
    routine.title = input.title;
    routine.notes = input.notes;
    routine.position = (last?.position ?? -1) + 1;
    routine.createdAt = routine.updatedAt = Date.now();
    routine.exercises = this.rows(input);
    const saved = await this.routines.save(routine);
    return this.get(saved.id);
  }

  private async owned(userId: number, id: number): Promise<Routine> {
    const routine = await this.routines.findOneBy({ id });
    if (!routine) throw new NotFoundException('Routine not found');
    if (routine.userId !== userId)
      throw new ForbiddenException('That is not your routine');
    return routine;
  }

  async update(userId: number, id: number, input: RoutineInput) {
    const routine = await this.owned(userId, id);
    await this.checkExercises(
      userId,
      input.exercises.map((e) => e.exerciseId),
    );
    await this.checkFolder(userId, input.folderId);
    await this.db.transaction(async (manager) => {
      await manager.getRepository(RoutineExercise).delete({ routineId: id });
      routine.title = input.title;
      routine.notes = input.notes;
      routine.folderId = input.folderId;
      routine.updatedAt = Date.now();
      await manager.getRepository(Routine).save(routine);
      const rows = this.rows(input);
      for (const row of rows) row.routineId = id;
      await manager.getRepository(RoutineExercise).save(rows);
    });
    return this.get(id);
  }

  async remove(userId: number, id: number): Promise<void> {
    await this.owned(userId, id);
    await this.routines.delete({ id });
  }

  /**
   * Copies a routine into the user's own list: their own (duplicate) or one somebody shared.
   * Another person's custom exercises are copied across too so the routine keeps working.
   */
  async copy(userId: number, id: number) {
    const source = await this.routines.findOne({
      where: { id },
      relations: { exercises: { exercise: true } },
    });
    if (!source) throw new NotFoundException('Routine not found');
    const mine = await this.exercises.findBy({
      ownerId: userId,
      archived: false,
    });
    const byName = new Map(mine.map((e) => [e.name.toLowerCase(), e.id]));
    const exercises: RoutineInput['exercises'] = [];
    for (const e of [...source.exercises].sort(
      (a, b) => a.position - b.position,
    )) {
      let exerciseId = e.exerciseId;
      const ex = e.exercise;
      if (ex.ownerId !== null && ex.ownerId !== userId) {
        const existing = byName.get(ex.name.toLowerCase());
        if (existing) {
          exerciseId = existing;
        } else {
          const clone = await this.exercises.save(
            this.exercises.create({
              name: ex.name,
              equipment: ex.equipment,
              primaryMuscle: ex.primaryMuscle,
              secondaryMuscles: ex.secondaryMuscles,
              type: ex.type,
              instructions: ex.instructions,
              ownerId: userId,
            }),
          );
          byName.set(ex.name.toLowerCase(), clone.id);
          exerciseId = clone.id;
        }
      }
      exercises.push({
        exerciseId,
        notes: e.notes,
        supersetId: e.supersetId,
        restSec: e.restSec,
        sets: e.sets ?? [],
      });
    }
    return this.create(userId, {
      title:
        source.userId === userId
          ? `${source.title} (copy)`.slice(0, 120)
          : source.title,
      notes: source.notes,
      folderId: source.userId === userId ? source.folderId : null,
      exercises,
    });
  }

  /** Saves the order of folders and routines, and which folder each routine sits in. */
  async reorder(
    userId: number,
    input: z.infer<typeof orderSchema>,
  ): Promise<void> {
    const folderIds = new Set(
      (
        await this.folders.find({ where: { userId }, select: { id: true } })
      ).map((f) => f.id),
    );
    await this.db.transaction(async (manager) => {
      let position = 0;
      for (const id of input.folders) {
        await manager
          .getRepository(RoutineFolder)
          .update({ id, userId }, { position: position++ });
      }
      position = 0;
      for (const r of input.routines) {
        const folderId =
          r.folderId !== null && folderIds.has(r.folderId) ? r.folderId : null;
        await manager
          .getRepository(Routine)
          .update({ id: r.id, userId }, { position: position++, folderId });
      }
    });
  }

  async createFolder(userId: number, name: string) {
    const last = await this.folders.findOne({
      where: { userId },
      order: { position: 'DESC' },
    });
    const folder = await this.folders.save(
      this.folders.create({
        userId,
        name,
        position: (last?.position ?? -1) + 1,
      }),
    );
    return { id: folder.id, name: folder.name, position: folder.position };
  }

  async renameFolder(userId: number, id: number, name: string): Promise<void> {
    const result = await this.folders.update({ id, userId }, { name });
    if (!result.affected) throw new NotFoundException('Folder not found');
  }

  /** Deleting a folder keeps its routines; they move out of the folder. */
  async removeFolder(userId: number, id: number): Promise<void> {
    const result = await this.folders.delete({ id, userId });
    if (!result.affected) throw new NotFoundException('Folder not found');
  }
}
