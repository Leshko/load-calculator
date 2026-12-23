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
import { z } from 'zod';
import { CurrentUser } from '../common/auth.js';
import { idParam } from '../common/views.js';
import { User } from '../db/entities.js';
import {
  type WorkoutInput,
  workoutSchema,
  WorkoutsService,
} from './workouts.service.js';

const before = z.coerce
  .number()
  .int()
  .positive()
  .default(Number.MAX_SAFE_INTEGER);
const idList = z
  .string()
  .regex(/^\d+(,\d+)*$/)
  .transform((s) => s.split(',').map(Number));
const commentSchema = z.object({ text: z.string().trim().min(1).max(1000) });

@Controller()
export class WorkoutsController {
  constructor(private readonly workouts: WorkoutsService) {}

  @Get('feed')
  feed(
    @CurrentUser() user: User,
    @Query('before', { schema: before }) cursor: number,
  ) {
    return this.workouts.feed(user.id, cursor);
  }

  @Get('discover')
  discover(
    @CurrentUser() user: User,
    @Query('before', { schema: before }) cursor: number,
  ) {
    return this.workouts.discover(user.id, cursor);
  }

  @Get('workouts')
  list(
    @CurrentUser() user: User,
    @Query('userId', { schema: idParam.optional() }) userId: number | undefined,
    @Query('before', { schema: before }) cursor: number,
  ) {
    return this.workouts.forUser(user.id, userId ?? user.id, cursor);
  }

  @Get('workouts/previous')
  previous(
    @CurrentUser() user: User,
    @Query('exerciseIds', { schema: idList }) ids: number[],
  ) {
    return this.workouts.previous(user.id, ids);
  }

  @Post('workouts')
  create(
    @CurrentUser() user: User,
    @Body({ schema: workoutSchema }) body: WorkoutInput,
  ) {
    return this.workouts.create(user, body);
  }

  @Get('workouts/:id')
  get(@CurrentUser() user: User, @Param('id', { schema: idParam }) id: number) {
    return this.workouts.getView(user.id, id);
  }

  @Put('workouts/:id')
  update(
    @CurrentUser() user: User,
    @Param('id', { schema: idParam }) id: number,
    @Body({ schema: workoutSchema }) body: WorkoutInput,
  ) {
    return this.workouts.update(user, id, body);
  }

  @HttpCode(204)
  @Delete('workouts/:id')
  remove(
    @CurrentUser() user: User,
    @Param('id', { schema: idParam }) id: number,
  ) {
    return this.workouts.remove(user, id);
  }

  @HttpCode(204)
  @Post('workouts/:id/like')
  like(
    @CurrentUser() user: User,
    @Param('id', { schema: idParam }) id: number,
  ) {
    return this.workouts.like(user, id);
  }

  @HttpCode(204)
  @Delete('workouts/:id/like')
  unlike(
    @CurrentUser() user: User,
    @Param('id', { schema: idParam }) id: number,
  ) {
    return this.workouts.unlike(user, id);
  }

  @Get('workouts/:id/likes')
  likers(
    @CurrentUser() user: User,
    @Param('id', { schema: idParam }) id: number,
  ) {
    return this.workouts.likers(user.id, id);
  }

  @Get('workouts/:id/comments')
  comments(
    @CurrentUser() user: User,
    @Param('id', { schema: idParam }) id: number,
  ) {
    return this.workouts.listComments(user.id, id);
  }

  @Post('workouts/:id/comments')
  addComment(
    @CurrentUser() user: User,
    @Param('id', { schema: idParam }) id: number,
    @Body({ schema: commentSchema }) body: z.infer<typeof commentSchema>,
  ) {
    return this.workouts.addComment(user, id, body.text);
  }

  @HttpCode(204)
  @Delete('comments/:id')
  removeComment(
    @CurrentUser() user: User,
    @Param('id', { schema: idParam }) id: number,
  ) {
    return this.workouts.removeComment(user, id);
  }
}
