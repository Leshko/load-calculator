import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { Follow, Notification, User } from '../db/entities.js';

/** Who may see whose workouts, and the notifications that social actions create. */
@Injectable()
export class AccessService {
  constructor(
    @InjectRepository(Follow) private readonly follows: Repository<Follow>,
    @InjectRepository(Notification)
    private readonly notifications: Repository<Notification>,
  ) {}

  /** A private profile shows its workouts only to accepted followers. */
  async canView(
    viewerId: number,
    owner: Pick<User, 'id' | 'isPrivate'>,
  ): Promise<boolean> {
    if (viewerId === owner.id || !owner.isPrivate) return true;
    return this.follows.existsBy({
      followerId: viewerId,
      followingId: owner.id,
      status: 'accepted',
    });
  }

  /** Of these users, the ones this viewer follows (accepted). */
  async followedAmong(
    viewerId: number,
    userIds: number[],
  ): Promise<Set<number>> {
    if (!userIds.length) return new Set();
    const rows = await this.follows.find({
      where: {
        followerId: viewerId,
        followingId: In(userIds),
        status: 'accepted',
      },
      select: { followingId: true },
    });
    return new Set(rows.map((r) => r.followingId));
  }

  async notify(
    userId: number,
    actorId: number,
    type: string,
    workoutId: number | null = null,
  ): Promise<void> {
    if (userId === actorId) return;
    await this.notifications.save(
      this.notifications.create({
        userId,
        actorId,
        type,
        workoutId,
        read: false,
        createdAt: Date.now(),
      }),
    );
  }

  async clearNotification(
    userId: number,
    actorId: number,
    type: string,
    workoutId: number | null = null,
  ) {
    await this.notifications.delete({
      userId,
      actorId,
      type,
      ...(workoutId ? { workoutId } : {}),
    });
  }
}
