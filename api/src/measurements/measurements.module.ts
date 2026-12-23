import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Injectable,
  Module,
  NotFoundException,
  Param,
  Post,
  Put,
} from '@nestjs/common';
import { InjectRepository, TypeOrmModule } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { z } from 'zod';
import { CurrentUser } from '../common/auth.js';
import { idParam, uploadUrl } from '../common/views.js';
import { Measurement, User } from '../db/entities.js';

export const BODY_PARTS = [
  'neck',
  'shoulders',
  'chest',
  'leftBicep',
  'rightBicep',
  'leftForearm',
  'rightForearm',
  'waist',
  'abdomen',
  'hips',
  'leftThigh',
  'rightThigh',
  'leftCalf',
  'rightCalf',
] as const;

const measurementSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  weightKg: z.number().positive().max(1000).nullable().default(null),
  bodyFatPct: z.number().min(0).max(100).nullable().default(null),
  parts: z
    .partialRecord(z.enum(BODY_PARTS), z.number().positive().max(1000))
    .default({}),
  photoUrl: uploadUrl.nullable().default(null),
});
type MeasurementInput = z.infer<typeof measurementSchema>;

function view(m: Measurement) {
  return {
    id: m.id,
    date: m.date,
    weightKg: m.weightKg,
    bodyFatPct: m.bodyFatPct,
    parts: m.parts ?? {},
    photoUrl: m.photoUrl,
  };
}

/** Body weight, body fat, tape measurements and progress photos. Always private to their owner. */
@Injectable()
export class MeasurementsService {
  constructor(
    @InjectRepository(Measurement)
    private readonly measurements: Repository<Measurement>,
  ) {}

  async list(userId: number) {
    const rows = await this.measurements.find({
      where: { userId },
      order: { date: 'DESC', id: 'DESC' },
    });
    return rows.map(view);
  }

  async create(userId: number, input: MeasurementInput) {
    const row = this.measurements.create({
      ...input,
      parts: input.parts as Record<string, number>,
      userId,
      createdAt: Date.now(),
    });
    return view(await this.measurements.save(row));
  }

  async update(userId: number, id: number, input: MeasurementInput) {
    const row = await this.measurements.findOneBy({ id, userId });
    if (!row) throw new NotFoundException('Measurement not found');
    Object.assign(row, input);
    return view(await this.measurements.save(row));
  }

  async remove(userId: number, id: number): Promise<void> {
    const result = await this.measurements.delete({ id, userId });
    if (!result.affected) throw new NotFoundException('Measurement not found');
  }
}

@Controller('measurements')
export class MeasurementsController {
  constructor(private readonly measurements: MeasurementsService) {}

  @Get()
  list(@CurrentUser() user: User) {
    return this.measurements.list(user.id);
  }

  @Post()
  create(
    @CurrentUser() user: User,
    @Body({ schema: measurementSchema }) body: MeasurementInput,
  ) {
    return this.measurements.create(user.id, body);
  }

  @Put(':id')
  update(
    @CurrentUser() user: User,
    @Param('id', { schema: idParam }) id: number,
    @Body({ schema: measurementSchema }) body: MeasurementInput,
  ) {
    return this.measurements.update(user.id, id, body);
  }

  @HttpCode(204)
  @Delete(':id')
  remove(
    @CurrentUser() user: User,
    @Param('id', { schema: idParam }) id: number,
  ) {
    return this.measurements.remove(user.id, id);
  }
}

@Module({
  imports: [TypeOrmModule.forFeature([Measurement])],
  controllers: [MeasurementsController],
  providers: [MeasurementsService],
})
export class MeasurementsModule {}
