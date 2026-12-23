import {
  Controller,
  Get,
  Injectable,
  Module,
  NotFoundException,
  Query,
} from '@nestjs/common';
import {
  InjectDataSource,
  InjectRepository,
  TypeOrmModule,
} from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { z } from 'zod';
import { AccessService } from '../common/access.service.js';
import { CurrentUser } from '../common/auth.js';
import { CommonModule } from '../common/common.module.js';
import { idParam } from '../common/views.js';
import { User } from '../db/entities.js';

@Injectable()
export class StatsService {
  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectDataSource() private readonly db: DataSource,
    private readonly access: AccessService,
  ) {}

  /** The SQL filter for "this person's workouts that the viewer may see", or null when none. */
  private async scope(
    viewerId: number,
    userId: number,
  ): Promise<string | null> {
    const owner = await this.users.findOneBy({ id: userId });
    if (!owner) throw new NotFoundException('User not found');
    if (!(await this.access.canView(viewerId, owner))) return null;
    return viewerId === userId ? '' : "AND w.visibility = 'public'";
  }

  /** One small row per workout. The app groups them into weeks, a calendar and streaks in the phone's time zone. */
  async activity(viewerId: number, userId: number) {
    const scope = await this.scope(viewerId, userId);
    if (scope === null) return [];
    return this.db.query(
      `SELECT w.id, w.title, w.startedAt, w.durationSec, w.volumeKg, w.reps, w.setCount, w.prCount
         FROM workout w WHERE w.userId = ? ${scope} ORDER BY w.startedAt`,
      [userId],
    );
  }

  /** Working sets per muscle since a date. Secondary muscles are listed separately. */
  async muscles(viewerId: number, userId: number, from: number, to: number) {
    const scope = await this.scope(viewerId, userId);
    if (scope === null) return { primary: [], secondary: [] };
    const rows: {
      primaryMuscle: string;
      secondaryMuscles: string;
      sets: number;
    }[] = await this.db.query(
      `SELECT e.primaryMuscle, e.secondaryMuscles, COUNT(*) AS sets
         FROM workout_set s
         JOIN workout_exercise we ON we.id = s.workoutExerciseId
         JOIN workout w ON w.id = we.workoutId
         JOIN exercise e ON e.id = we.exerciseId
        WHERE w.userId = ? AND w.startedAt >= ? AND w.startedAt < ? AND s.type <> 'warmup' ${scope}
        GROUP BY e.id`,
      [userId, from, to],
    );
    const primary = new Map<string, number>();
    const secondary = new Map<string, number>();
    for (const r of rows) {
      const sets = Number(r.sets);
      primary.set(r.primaryMuscle, (primary.get(r.primaryMuscle) ?? 0) + sets);
      for (const m of JSON.parse(r.secondaryMuscles || '[]') as string[]) {
        secondary.set(m, (secondary.get(m) ?? 0) + sets);
      }
    }
    const list = (m: Map<string, number>) =>
      [...m.entries()]
        .map(([muscle, sets]) => ({ muscle, sets }))
        .sort((a, b) => b.sets - a.sets);
    return { primary: list(primary), secondary: list(secondary) };
  }
}

const time = z.coerce.number().int().min(0);

@Controller('stats')
export class StatsController {
  constructor(private readonly stats: StatsService) {}

  @Get('activity')
  activity(
    @CurrentUser() user: User,
    @Query('userId', { schema: idParam.optional() }) userId: number | undefined,
  ) {
    return this.stats.activity(user.id, userId ?? user.id);
  }

  @Get('muscles')
  muscles(
    @CurrentUser() user: User,
    @Query('userId', { schema: idParam.optional() }) userId: number | undefined,
    @Query('from', { schema: time.default(0) }) from: number,
    @Query('to', { schema: time.default(Number.MAX_SAFE_INTEGER) }) to: number,
  ) {
    return this.stats.muscles(user.id, userId ?? user.id, from, to);
  }
}

@Module({
  imports: [TypeOrmModule.forFeature([User]), CommonModule],
  controllers: [StatsController],
  providers: [StatsService],
})
export class StatsModule {}
