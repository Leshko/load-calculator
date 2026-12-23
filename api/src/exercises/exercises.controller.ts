import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { CurrentUser } from '../common/auth.js';
import { idParam } from '../common/views.js';
import { User } from '../db/entities.js';
import {
  type ExerciseInput,
  exerciseSchema,
  ExercisesService,
} from './exercises.service.js';

@Controller('exercises')
export class ExercisesController {
  constructor(private readonly exercises: ExercisesService) {}

  @Get()
  list(@CurrentUser() user: User) {
    return this.exercises.list(user.id);
  }

  @Post()
  create(
    @CurrentUser() user: User,
    @Body({ schema: exerciseSchema }) body: ExerciseInput,
  ) {
    return this.exercises.create(user.id, body);
  }

  @Get(':id/stats')
  stats(
    @CurrentUser() user: User,
    @Param('id', { schema: idParam }) id: number,
    @Query('userId', { schema: idParam.optional() }) userId: number | undefined,
  ) {
    return this.exercises.stats(user.id, id, userId ?? user.id);
  }

  @Put(':id')
  update(
    @CurrentUser() user: User,
    @Param('id', { schema: idParam }) id: number,
    @Body({ schema: exerciseSchema }) body: ExerciseInput,
  ) {
    return this.exercises.update(user.id, id, body);
  }

  @HttpCode(204)
  @Delete(':id')
  remove(
    @CurrentUser() user: User,
    @Param('id', { schema: idParam }) id: number,
  ) {
    return this.exercises.remove(user.id, id);
  }
}
