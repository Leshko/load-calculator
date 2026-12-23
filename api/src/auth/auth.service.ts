import { randomBytes } from 'node:crypto';
import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import bcrypt from 'bcryptjs';
import { Repository } from 'typeorm';
import { selfView } from '../common/views.js';
import { Setting, User } from '../db/entities.js';

// Checked when the username does not exist, so a wrong username takes as long as a wrong password.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 10);

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(Setting) private readonly settings: Repository<Setting>,
    private readonly jwt: JwtService,
  ) {}

  async status() {
    return { needsSetup: (await this.users.count()) === 0 };
  }

  private session(user: User) {
    return {
      token: this.jwt.sign({ sub: user.id, v: user.tokenVersion }),
      user: selfView(user),
    };
  }

  async inviteCode(): Promise<string> {
    const row = await this.settings.findOneBy({ key: 'inviteCode' });
    return row?.value ?? this.newInviteCode();
  }

  async newInviteCode(): Promise<string> {
    const value = randomBytes(6).toString('hex');
    await this.settings.save({ key: 'inviteCode', value });
    return value;
  }

  async register(input: {
    username: string;
    password: string;
    name: string;
    inviteCode?: string;
  }) {
    const first = (await this.users.count()) === 0;
    // The first account sets up the server and becomes its admin. Everyone after needs the invite code.
    if (
      !first &&
      (!input.inviteCode ||
        input.inviteCode.trim() !== (await this.inviteCode()))
    ) {
      throw new ForbiddenException(
        'That invite code is not right. Ask the person who runs this server for the link.',
      );
    }
    const username = input.username.toLowerCase();
    if (await this.users.existsBy({ username }))
      throw new ConflictException('That username is taken');
    const user = await this.users.save(
      this.users.create({
        username,
        name: input.name,
        passwordHash: await bcrypt.hash(input.password, 10),
        isAdmin: first,
        createdAt: Date.now(),
      }),
    );
    return this.session(user);
  }

  async login(username: string, password: string) {
    const user = await this.users.findOneBy({
      username: username.toLowerCase(),
    });
    const ok = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);
    if (!user || !ok)
      throw new UnauthorizedException('Wrong username or password');
    return this.session(user);
  }

  async changePassword(user: User, current: string, next: string) {
    if (!(await bcrypt.compare(current, user.passwordHash))) {
      throw new ForbiddenException('Current password is wrong');
    }
    user.passwordHash = await bcrypt.hash(next, 10);
    user.tokenVersion += 1;
    return this.session(await this.users.save(user));
  }

  /** Admin: give a user a new temporary password (there is no email to send a reset link to). */
  async resetPassword(userId: number): Promise<{ password: string }> {
    const user = await this.users.findOneBy({ id: userId });
    if (!user) throw new NotFoundException('User not found');
    const password = randomBytes(6).toString('base64url');
    user.passwordHash = await bcrypt.hash(password, 10);
    user.tokenVersion += 1;
    await this.users.save(user);
    return { password };
  }

  async verifyPassword(user: User, password: string): Promise<boolean> {
    return bcrypt.compare(password, user.passwordHash);
  }
}
