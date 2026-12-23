import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Put,
} from '@nestjs/common';
import { z } from 'zod';
import { CurrentUser } from '../common/auth.js';
import { idParam } from '../common/views.js';
import { User } from '../db/entities.js';
import {
  folderSchema,
  orderSchema,
  type RoutineInput,
  routineSchema,
  RoutinesService,
} from './routines.service.js';

@Controller('routines')
export class RoutinesController {
  constructor(private readonly routines: RoutinesService) {}

  @Get()
  list(@CurrentUser() user: User) {
    return this.routines.list(user.id);
  }

  @Post()
  create(
    @CurrentUser() user: User,
    @Body({ schema: routineSchema }) body: RoutineInput,
  ) {
    return this.routines.create(user.id, body);
  }

  @HttpCode(204)
  @Put('order')
  reorder(
    @CurrentUser() user: User,
    @Body({ schema: orderSchema }) body: z.infer<typeof orderSchema>,
  ) {
    return this.routines.reorder(user.id, body);
  }

  @Post('folders')
  createFolder(
    @CurrentUser() user: User,
    @Body({ schema: folderSchema }) body: z.infer<typeof folderSchema>,
  ) {
    return this.routines.createFolder(user.id, body.name);
  }

  @HttpCode(204)
  @Patch('folders/:id')
  renameFolder(
    @CurrentUser() user: User,
    @Param('id', { schema: idParam }) id: number,
    @Body({ schema: folderSchema }) body: z.infer<typeof folderSchema>,
  ) {
    return this.routines.renameFolder(user.id, id, body.name);
  }

  @HttpCode(204)
  @Delete('folders/:id')
  removeFolder(
    @CurrentUser() user: User,
    @Param('id', { schema: idParam }) id: number,
  ) {
    return this.routines.removeFolder(user.id, id);
  }

  @Get(':id')
  get(@Param('id', { schema: idParam }) id: number) {
    return this.routines.get(id);
  }

  @Put(':id')
  update(
    @CurrentUser() user: User,
    @Param('id', { schema: idParam }) id: number,
    @Body({ schema: routineSchema }) body: RoutineInput,
  ) {
    return this.routines.update(user.id, id, body);
  }

  @HttpCode(204)
  @Delete(':id')
  remove(
    @CurrentUser() user: User,
    @Param('id', { schema: idParam }) id: number,
  ) {
    return this.routines.remove(user.id, id);
  }

  @Post(':id/copy')
  copy(
    @CurrentUser() user: User,
    @Param('id', { schema: idParam }) id: number,
  ) {
    return this.routines.copy(user.id, id);
  }
}
