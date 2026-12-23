import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { z } from 'zod';
import { AuthService } from '../auth/auth.service.js';
import { AdminOnly, CurrentUser } from '../common/auth.js';
import { idParam } from '../common/views.js';
import { User } from '../db/entities.js';
import { profileSchema, UsersService } from './users.service.js';

const deleteSchema = z.object({ password: z.string().min(1).max(200) });

@Controller()
export class UsersController {
  constructor(
    private readonly users: UsersService,
    private readonly auth: AuthService,
  ) {}

  @Get('users')
  search(
    @CurrentUser() user: User,
    @Query('q', { schema: z.string().max(60).default('') }) q: string,
  ) {
    return this.users.search(user.id, q);
  }

  @Patch('users/me')
  updateMe(
    @CurrentUser() user: User,
    @Body({ schema: profileSchema }) body: z.infer<typeof profileSchema>,
  ) {
    return this.users.updateMe(user, body);
  }

  @HttpCode(204)
  @Post('users/me/delete')
  deleteMe(
    @CurrentUser() user: User,
    @Body({ schema: deleteSchema }) body: z.infer<typeof deleteSchema>,
  ) {
    return this.users.deleteMe(user, body.password);
  }

  @Get('follow-requests')
  requests(@CurrentUser() user: User) {
    return this.users.requests(user.id);
  }

  @HttpCode(204)
  @Post('follow-requests/:id/accept')
  accept(
    @CurrentUser() user: User,
    @Param('id', { schema: idParam }) id: number,
  ) {
    return this.users.answerRequest(user, id, true);
  }

  @HttpCode(204)
  @Delete('follow-requests/:id')
  decline(
    @CurrentUser() user: User,
    @Param('id', { schema: idParam }) id: number,
  ) {
    return this.users.answerRequest(user, id, false);
  }

  @Get('users/:id')
  profile(
    @CurrentUser() user: User,
    @Param('id', { schema: idParam }) id: number,
  ) {
    return this.users.profile(user.id, id);
  }

  @Get('users/:id/followers')
  followers(
    @CurrentUser() user: User,
    @Param('id', { schema: idParam }) id: number,
  ) {
    return this.users.followers(user.id, id);
  }

  @Get('users/:id/following')
  following(
    @CurrentUser() user: User,
    @Param('id', { schema: idParam }) id: number,
  ) {
    return this.users.following(user.id, id);
  }

  @HttpCode(200)
  @Post('users/:id/follow')
  follow(
    @CurrentUser() user: User,
    @Param('id', { schema: idParam }) id: number,
  ) {
    return this.users.follow(user, id);
  }

  @HttpCode(204)
  @Delete('users/:id/follow')
  unfollow(
    @CurrentUser() user: User,
    @Param('id', { schema: idParam }) id: number,
  ) {
    return this.users.unfollow(user, id);
  }

  @HttpCode(204)
  @Delete('users/:id/follower')
  removeFollower(
    @CurrentUser() user: User,
    @Param('id', { schema: idParam }) id: number,
  ) {
    return this.users.removeFollower(user, id);
  }

  // ---------- admin ----------

  @AdminOnly()
  @Get('admin/users')
  adminList() {
    return this.users.adminList();
  }

  @AdminOnly()
  @Get('admin/invite')
  async invite() {
    return { code: await this.auth.inviteCode() };
  }

  @AdminOnly()
  @HttpCode(200)
  @Post('admin/invite')
  async newInvite() {
    return { code: await this.auth.newInviteCode() };
  }

  @AdminOnly()
  @HttpCode(200)
  @Post('admin/users/:id/reset-password')
  resetPassword(@Param('id', { schema: idParam }) id: number) {
    return this.auth.resetPassword(id);
  }

  @AdminOnly()
  @HttpCode(204)
  @Delete('admin/users/:id')
  adminDelete(
    @CurrentUser() user: User,
    @Param('id', { schema: idParam }) id: number,
  ) {
    return this.users.adminDelete(user, id);
  }
}
