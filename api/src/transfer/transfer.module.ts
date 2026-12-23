import {
  Body,
  Controller,
  Get,
  HttpCode,
  Injectable,
  Module,
  Post,
} from '@nestjs/common';
import {
  InjectDataSource,
  InjectRepository,
  TypeOrmModule,
} from '@nestjs/typeorm';
import { DataSource, IsNull, Repository } from 'typeorm';
import { z } from 'zod';
import { CurrentUser } from '../common/auth.js';
import { Exercise, User } from '../db/entities.js';
import {
  setSchema,
  type WorkoutInput,
  WorkoutsService,
} from '../workouts/workouts.service.js';
import { WorkoutsModule } from '../workouts/workouts.module.js';

const importSchema = z.object({
  workouts: z
    .array(
      z.object({
        title: z.string().trim().max(120),
        description: z.string().max(5000).default(''),
        startedAt: z.number().int().positive(),
        endedAt: z.number().int().positive(),
        exercises: z
          .array(
            z.object({
              name: z.string().trim().min(1).max(80),
              notes: z.string().max(2000).default(''),
              supersetId: z
                .number()
                .int()
                .min(0)
                .max(1000)
                .nullable()
                .default(null),
              sets: z.array(setSchema).max(100),
            }),
          )
          .max(100),
      }),
    )
    .max(250),
});
type ImportInput = z.infer<typeof importSchema>;
type ImportSet =
  ImportInput['workouts'][number]['exercises'][number]['sets'][number];

/** "Triceps Push-down" and "tricep pushdown" are the same exercise. */
export function nameKey(name: string): string {
  return name
    .toLowerCase()
    .replace(/triceps/g, 'tricep')
    .replace(/biceps/g, 'bicep')
    .replace(/[^a-z0-9]/g, '');
}

/** Guesses what an unknown exercise measures from the numbers its sets carry. */
export function guessType(sets: ImportSet[]): string {
  const has = (k: 'weightKg' | 'reps' | 'distanceM' | 'durationSec') =>
    sets.some((s) => (s[k] ?? 0) > 0);
  if (has('distanceM'))
    return has('weightKg') ? 'weight_distance' : 'distance_duration';
  if (has('durationSec') && !has('reps'))
    return has('weightKg') ? 'duration_weight' : 'duration';
  if (has('reps') && !has('weightKg')) return 'bodyweight_reps';
  return 'weight_reps';
}

/** Bringing workout history in from another app, and taking it out again. */
@Injectable()
export class TransferService {
  constructor(
    @InjectRepository(Exercise)
    private readonly exercises: Repository<Exercise>,
    @InjectDataSource() private readonly db: DataSource,
    private readonly workouts: WorkoutsService,
  ) {}

  async import(userId: number, input: ImportInput) {
    const known = await this.exercises.find({
      where: [{ ownerId: IsNull() }, { ownerId: userId, archived: false }],
    });
    const byName = new Map<string, number>();
    // Built-in first, then the user's own on top, so their own exercise wins a name clash.
    for (const e of known.filter((x) => x.ownerId === null))
      byName.set(nameKey(e.name), e.id);
    for (const e of known.filter((x) => x.ownerId !== null))
      byName.set(nameKey(e.name), e.id);

    const existing: { startedAt: number; title: string }[] =
      await this.db.query(
        'SELECT startedAt, title FROM workout WHERE userId = ?',
        [userId],
      );
    const seen = new Set(existing.map((w) => `${w.startedAt}|${w.title}`));

    let skipped = 0;
    let exercisesCreated = 0;
    const affected = await this.db.transaction(async (manager) => {
      const ready: WorkoutInput[] = [];
      for (const w of input.workouts) {
        const title = w.title || 'Workout';
        const key = `${w.startedAt}|${title}`;
        if (seen.has(key)) {
          skipped++;
          continue;
        }
        seen.add(key);
        const exercises: WorkoutInput['exercises'] = [];
        for (const e of w.exercises) {
          let exerciseId = byName.get(nameKey(e.name));
          if (!exerciseId) {
            const created = await manager
              .getRepository(Exercise)
              .save(
                manager
                  .getRepository(Exercise)
                  .create({
                    name: e.name,
                    type: guessType(e.sets),
                    ownerId: userId,
                  }),
              );
            exerciseId = created.id;
            byName.set(nameKey(e.name), exerciseId);
            exercisesCreated++;
          }
          exercises.push({
            exerciseId,
            notes: e.notes,
            supersetId: e.supersetId,
            sets: e.sets,
          });
        }
        ready.push({
          title,
          description: w.description,
          startedAt: w.startedAt,
          endedAt: Math.max(w.endedAt, w.startedAt),
          visibility: 'public',
          photoUrls: [],
          exercises,
        });
      }
      const ids = await this.workouts.createMany(userId, ready, manager);
      await this.workouts.recomputePrs(userId, ids, manager);
      return ready.length;
    });
    return { imported: affected, skipped, exercisesCreated };
  }

  export(userId: number) {
    return this.workouts.exportAll(userId);
  }
}

@Controller('transfer')
export class TransferController {
  constructor(private readonly transfer: TransferService) {}

  @HttpCode(200)
  @Post('import')
  import(
    @CurrentUser() user: User,
    @Body({ schema: importSchema }) body: ImportInput,
  ) {
    return this.transfer.import(user.id, body);
  }

  @Get('export')
  export(@CurrentUser() user: User) {
    return this.transfer.export(user.id);
  }
}

@Module({
  imports: [TypeOrmModule.forFeature([Exercise]), WorkoutsModule],
  controllers: [TransferController],
  providers: [TransferService],
})
export class TransferModule {}
