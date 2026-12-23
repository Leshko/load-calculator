import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Follow, Notification } from '../db/entities.js';
import { AccessService } from './access.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([Follow, Notification])],
  providers: [AccessService],
  exports: [AccessService],
})
export class CommonModule {}
