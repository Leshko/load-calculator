import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  UseGuards,
} from '@nestjs/common';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { z } from 'zod';
import { CurrentUser, Public } from '../common/auth.js';
import { selfView } from '../common/views.js';
import { User } from '../db/entities.js';
import { AuthService } from './auth.service.js';

const username = z
  .string()
  .trim()
  .min(3)
  .max(24)
  .regex(/^[a-zA-Z0-9_.]+$/, 'Use letters, numbers, dots and underscores');
const password = z.string().min(8, 'Use at least 8 characters').max(200);

const registerSchema = z.object({
  username,
  password,
  name: z.string().trim().min(1).max(60),
  inviteCode: z.string().max(100).optional(),
});
const loginSchema = z.object({
  username: z.string().trim().min(1).max(60),
  password: z.string().min(1).max(200),
});
const passwordSchema = z.object({
  current: z.string().min(1).max(200),
  next: password,
});

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Public()
  @Get('status')
  status() {
    return this.auth.status();
  }

  // Ten tries a minute per address keeps password guessing slow.
  @Public()
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('register')
  register(
    @Body({ schema: registerSchema }) body: z.infer<typeof registerSchema>,
  ) {
    return this.auth.register(body);
  }

  @Public()
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @HttpCode(200)
  @Post('login')
  login(@Body({ schema: loginSchema }) body: z.infer<typeof loginSchema>) {
    return this.auth.login(body.username, body.password);
  }

  @Get('me')
  me(@CurrentUser() user: User) {
    return selfView(user);
  }

  @HttpCode(200)
  @Post('password')
  changePassword(
    @CurrentUser() user: User,
    @Body({ schema: passwordSchema }) body: z.infer<typeof passwordSchema>,
  ) {
    return this.auth.changePassword(user, body.current, body.next);
  }
}
