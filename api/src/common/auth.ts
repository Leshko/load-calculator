import {
  type CanActivate,
  createParamDecorator,
  type ExecutionContext,
  ForbiddenException,
  Injectable,
  SetMetadata,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from '../db/entities.js';

const IS_PUBLIC = 'isPublic';
const IS_ADMIN = 'isAdmin';

/** Route that works without being logged in. */
export const Public = () => SetMetadata(IS_PUBLIC, true);
/** Route only the server's admin (the first account) may call. */
export const AdminOnly = () => SetMetadata(IS_ADMIN, true);

/** The logged-in user, loaded by AuthGuard. */
export const CurrentUser = createParamDecorator(
  (_: unknown, ctx: ExecutionContext): User => {
    return ctx.switchToHttp().getRequest().user;
  },
);

export interface TokenPayload {
  sub: number;
  v: number;
}

/** Every route needs a valid login token unless it is marked @Public(). */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    private readonly reflector: Reflector,
    @InjectRepository(User) private readonly users: Repository<User>,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, targets))
      return true;

    const request = context.switchToHttp().getRequest();
    const header: string | undefined = request.headers?.authorization;
    const token = header?.startsWith('Bearer ') ? header.slice(7) : undefined;
    if (!token) throw new UnauthorizedException('Not logged in');

    let payload: TokenPayload;
    try {
      payload = await this.jwt.verifyAsync<TokenPayload>(token);
    } catch {
      throw new UnauthorizedException('Login expired');
    }
    const user = await this.users.findOneBy({ id: payload.sub });
    // tokenVersion goes up when the password changes, which logs out every other device.
    if (!user || user.tokenVersion !== payload.v)
      throw new UnauthorizedException('Login expired');
    request.user = user;

    if (
      this.reflector.getAllAndOverride<boolean>(IS_ADMIN, targets) &&
      !user.isAdmin
    ) {
      throw new ForbiddenException('Admins only');
    }
    return true;
  }
}
