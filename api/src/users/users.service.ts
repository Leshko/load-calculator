import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { z } from 'zod';
import { AuthService } from '../auth/auth.service.js';
import { AccessService } from '../common/access.service.js';
import { selfView, uploadUrl, userSummary } from '../common/views.js';
import { Follow, User } from '../db/entities.js';

export const profileSchema = z
  .object({
    name: z.string().trim().min(1).max(60),
    bio: z.string().max(300),
    avatarUrl: uploadUrl.nullable(),
    isPrivate: z.boolean(),
    weightUnit: z.enum(['kg', 'lb']),
    distanceUnit: z.enum(['km', 'mi']),
    sizeUnit: z.enum(['cm', 'in']),
    defaultRestSec: z.number().int().min(0).max(3600),
  })
  .partial();

type FollowStatus = 'self' | 'none' | 'pending' | 'accepted';

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(Follow) private readonly follows: Repository<Follow>,
    @InjectDataSource() private readonly db: DataSource,
    private readonly access: AccessService,
    private readonly auth: AuthService,
  ) {}

  private async statuses(
    viewerId: number,
    ids: number[],
  ): Promise<Map<number, FollowStatus>> {
    const map = new Map<number, FollowStatus>();
    if (!ids.length) return map;
    const rows: { followingId: number; status: FollowStatus }[] =
      await this.db.query(
        `SELECT followingId, status FROM follow WHERE followerId = ? AND followingId IN (${ids.map(() => '?').join(',')})`,
        [viewerId, ...ids],
      );
    for (const r of rows) map.set(r.followingId, r.status);
    return map;
  }

  private async withStatus(viewerId: number, users: User[]) {
    const statuses = await this.statuses(
      viewerId,
      users.map((u) => u.id),
    );
    return users.map((u) => ({
      ...userSummary(u),
      followStatus:
        u.id === viewerId
          ? ('self' as const)
          : (statuses.get(u.id) ?? ('none' as const)),
    }));
  }

  /** Everyone on this server, or those whose name matches. Small servers: no paging needed. */
  async search(viewerId: number, q: string) {
    const like = `%${q.replace(/[%_]/g, '')}%`;
    const users = await this.users
      .createQueryBuilder('u')
      .where('u.username LIKE :like OR u.name LIKE :like', { like })
      .orderBy('u.name', 'ASC')
      .take(100)
      .getMany();
    return this.withStatus(viewerId, users);
  }

  private async find(id: number): Promise<User> {
    const user = await this.users.findOneBy({ id });
    if (!user) throw new NotFoundException('User not found');
    return user;
  }

  async profile(viewerId: number, id: number) {
    const user = await this.find(id);
    const [[counts], [status], followsYou, canView] = await Promise.all([
      this.db.query(
        `SELECT (SELECT COUNT(*) FROM workout WHERE userId = ?) AS workouts,
                (SELECT COUNT(*) FROM follow WHERE followingId = ? AND status = 'accepted') AS followers,
                (SELECT COUNT(*) FROM follow WHERE followerId = ? AND status = 'accepted') AS following`,
        [id, id, id],
      ) as Promise<
        { workouts: number; followers: number; following: number }[]
      >,
      this.withStatus(viewerId, [user]),
      this.follows.existsBy({
        followerId: id,
        followingId: viewerId,
        status: 'accepted',
      }),
      this.access.canView(viewerId, user),
    ]);
    return {
      ...status,
      bio: user.bio,
      createdAt: user.createdAt,
      workoutCount: Number(counts.workouts),
      followerCount: Number(counts.followers),
      followingCount: Number(counts.following),
      followsYou,
      canView,
    };
  }

  async followers(viewerId: number, id: number) {
    const user = await this.find(id);
    if (!(await this.access.canView(viewerId, user))) return [];
    const rows = await this.follows.find({
      where: { followingId: id, status: 'accepted' },
      relations: { follower: true },
      order: { id: 'DESC' },
    });
    return this.withStatus(
      viewerId,
      rows.map((r) => r.follower),
    );
  }

  async following(viewerId: number, id: number) {
    const user = await this.find(id);
    if (!(await this.access.canView(viewerId, user))) return [];
    const rows = await this.follows.find({
      where: { followerId: id, status: 'accepted' },
      relations: { following: true },
      order: { id: 'DESC' },
    });
    return this.withStatus(
      viewerId,
      rows.map((r) => r.following),
    );
  }

  /** Following a private profile sends a request its owner has to accept. */
  async follow(
    viewer: User,
    id: number,
  ): Promise<{ followStatus: FollowStatus }> {
    if (viewer.id === id)
      throw new BadRequestException('You cannot follow yourself');
    const target = await this.find(id);
    const existing = await this.follows.findOneBy({
      followerId: viewer.id,
      followingId: id,
    });
    if (existing) return { followStatus: existing.status as FollowStatus };
    const status = target.isPrivate ? 'pending' : 'accepted';
    await this.follows.save(
      this.follows.create({
        followerId: viewer.id,
        followingId: id,
        status,
        createdAt: Date.now(),
      }),
    );
    await this.access.notify(
      id,
      viewer.id,
      target.isPrivate ? 'follow_request' : 'follow',
    );
    return { followStatus: status };
  }

  async unfollow(viewer: User, id: number): Promise<void> {
    await this.follows.delete({ followerId: viewer.id, followingId: id });
    await this.access.clearNotification(id, viewer.id, 'follow');
    await this.access.clearNotification(id, viewer.id, 'follow_request');
  }

  /** Stop someone from following you. */
  async removeFollower(user: User, followerId: number): Promise<void> {
    await this.follows.delete({ followerId, followingId: user.id });
  }

  async requests(userId: number) {
    const rows = await this.follows.find({
      where: { followingId: userId, status: 'pending' },
      relations: { follower: true },
      order: { id: 'DESC' },
    });
    return rows.map((r) => ({
      id: r.id,
      user: userSummary(r.follower),
      createdAt: r.createdAt,
    }));
  }

  async answerRequest(
    user: User,
    followId: number,
    accept: boolean,
  ): Promise<void> {
    const request = await this.follows.findOneBy({
      id: followId,
      followingId: user.id,
      status: 'pending',
    });
    if (!request) throw new NotFoundException('Request not found');
    await this.access.clearNotification(
      user.id,
      request.followerId,
      'follow_request',
    );
    if (accept) {
      await this.follows.update({ id: followId }, { status: 'accepted' });
      await this.access.notify(request.followerId, user.id, 'follow_accept');
    } else {
      await this.follows.delete({ id: followId });
    }
  }

  async updateMe(user: User, patch: z.infer<typeof profileSchema>) {
    const openingUp = patch.isPrivate === false && user.isPrivate;
    Object.assign(user, patch);
    const saved = await this.users.save(user);
    // Opening a private profile lets everyone who was waiting in.
    if (openingUp)
      await this.follows.update(
        { followingId: user.id, status: 'pending' },
        { status: 'accepted' },
      );
    return selfView(saved);
  }

  async deleteMe(user: User, password: string): Promise<void> {
    if (!(await this.auth.verifyPassword(user, password)))
      throw new ForbiddenException('Password is wrong');
    if (user.isAdmin && (await this.users.count()) > 1) {
      throw new BadRequestException(
        'You run this server. Remove the other accounts first.',
      );
    }
    await this.users.delete({ id: user.id });
  }

  // ---------- admin ----------

  async adminList() {
    const rows: (User & { workouts: number; lastWorkoutAt: number | null })[] =
      await this.db.query(
        `SELECT u.*, (SELECT COUNT(*) FROM workout w WHERE w.userId = u.id) AS workouts,
              (SELECT MAX(startedAt) FROM workout w WHERE w.userId = u.id) AS lastWorkoutAt
         FROM user u ORDER BY u.id`,
      );
    return rows.map((u) => ({
      id: u.id,
      username: u.username,
      name: u.name,
      avatarUrl: u.avatarUrl,
      isAdmin: !!u.isAdmin,
      createdAt: u.createdAt,
      workouts: Number(u.workouts),
      lastWorkoutAt: u.lastWorkoutAt,
    }));
  }

  async adminDelete(admin: User, id: number): Promise<void> {
    if (admin.id === id)
      throw new BadRequestException('You cannot remove your own account here');
    const result = await this.users.delete({ id });
    if (!result.affected) throw new NotFoundException('User not found');
  }
}
