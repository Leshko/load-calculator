import {
  Controller,
  Get,
  HttpCode,
  Injectable,
  Module,
  Post,
} from '@nestjs/common';
import { InjectRepository, TypeOrmModule } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CurrentUser } from '../common/auth.js';
import { userSummary } from '../common/views.js';
import { Follow, Notification, User } from '../db/entities.js';

@Injectable()
export class NotificationsService {
  constructor(
    @InjectRepository(Notification)
    private readonly notifications: Repository<Notification>,
    @InjectRepository(Follow) private readonly follows: Repository<Follow>,
  ) {}

  async list(userId: number) {
    const rows = await this.notifications.find({
      where: { userId },
      relations: { actor: true, workout: true },
      order: { id: 'DESC' },
      take: 60,
    });
    return rows.map((n) => ({
      id: n.id,
      type: n.type,
      actor: userSummary(n.actor),
      workoutId: n.workoutId,
      workoutTitle: n.workout?.title ?? null,
      read: n.read,
      createdAt: n.createdAt,
    }));
  }

  /** The numbers behind the red dots: unread notifications and people waiting to follow you. */
  async summary(userId: number) {
    const [unread, requests] = await Promise.all([
      this.notifications.countBy({ userId, read: false }),
      this.follows.countBy({ followingId: userId, status: 'pending' }),
    ]);
    return { unread, requests };
  }

  async markRead(userId: number): Promise<void> {
    await this.notifications.update({ userId, read: false }, { read: true });
  }
}

@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @Get()
  list(@CurrentUser() user: User) {
    return this.notifications.list(user.id);
  }

  @Get('summary')
  summary(@CurrentUser() user: User) {
    return this.notifications.summary(user.id);
  }

  @HttpCode(204)
  @Post('read')
  markRead(@CurrentUser() user: User) {
    return this.notifications.markRead(user.id);
  }
}

@Module({
  imports: [TypeOrmModule.forFeature([Notification, Follow])],
  controllers: [NotificationsController],
  providers: [NotificationsService],
})
export class NotificationsModule {}
