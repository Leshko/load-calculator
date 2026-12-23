import { Component, inject, input, linkedSignal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Api, errorText } from '../core/api';
import type { FollowStatus, UserListItem } from '../core/models';
import { Ui } from '../core/ui';
import { Avatar } from './avatar';

/** A follow / following / requested button that knows what to do when tapped. */
@Component({
  selector: 'app-follow-button',
  template: `
    @switch (status()) {
      @case ('none') {
        <button class="btn primary" [class.sm]="small()" (click)="follow()">Follow</button>
      }
      @case ('pending') {
        <button class="btn quiet" [class.sm]="small()" (click)="unfollow()">Requested</button>
      }
      @case ('accepted') {
        <button class="btn" [class.sm]="small()" (click)="unfollow()">Following</button>
      }
    }
  `,
})
export class FollowButton {
  private readonly api = inject(Api);
  private readonly ui = inject(Ui);
  readonly userId = input.required<number>();
  readonly name = input('');
  readonly initial = input.required<FollowStatus>();
  readonly small = input(false);
  readonly status = linkedSignal(() => this.initial());

  protected async follow(): Promise<void> {
    try {
      this.status.set((await this.api.follow(this.userId())).followStatus);
    } catch (err) {
      this.ui.error(errorText(err));
    }
  }

  protected async unfollow(): Promise<void> {
    const pending = this.status() === 'pending';
    const ok = await this.ui.confirm(pending ? 'Cancel follow request?' : `Unfollow ${this.name() || 'this person'}?`, '', pending ? 'Cancel request' : 'Unfollow', true);
    if (!ok) return;
    try {
      await this.api.unfollow(this.userId());
      this.status.set('none');
    } catch (err) {
      this.ui.error(errorText(err));
    }
  }
}

/** One person in a list, with a follow button. */
@Component({
  selector: 'app-user-row',
  imports: [RouterLink, Avatar, FollowButton],
  template: `
    <div class="item">
      <a class="hrow grow" [routerLink]="['/users', user().id]">
        <app-avatar [name]="user().name" [url]="user().avatarUrl" />
        <div class="grow">
          <div class="title ellipsis">{{ user().name }}</div>
          <div class="sub">&#64;{{ user().username }}</div>
        </div>
      </a>
      <app-follow-button [userId]="user().id" [name]="user().name" [initial]="user().followStatus" [small]="true" />
    </div>
  `,
})
export class UserRow {
  readonly user = input.required<UserListItem>();
}
