import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Exercise, Routine, RoutineFolder } from '../db/entities.js';
import { RoutinesController } from './routines.controller.js';
import { RoutinesService } from './routines.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([Routine, RoutineFolder, Exercise])],
  controllers: [RoutinesController],
  providers: [RoutinesService],
})
export class RoutinesModule {}
