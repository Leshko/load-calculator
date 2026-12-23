import { Component, inject, type OnInit, signal } from '@angular/core';
import { Location } from '@angular/common';
import { RouterLink } from '@angular/router';
import { Api, errorText } from '../core/api';
import { timeAgo } from '../core/format';
import type { Notice, UserSummary } from '../core/models';
import { Ui } from '../core/ui';
import { Avatar } from '../shared/avatar';
import { Icon } from '../shared/icon';

/** Likes, comments and new followers, plus requests to follow a private profile. */
@Component({
  selector: 'app-notifications',
  imports: [RouterLink, Avatar, Icon],
  template: `
    <div class="page">
      <div class="topbar">
        <button class="iconbtn" (click)="location.back()" aria-label="Back"><app-icon name="left" /></button>
        <h1>Notifications</h1>
      </div>

      @if (requests().length) {
        <div class="section-title" style="margin-top: 4px">Follow requests</div>
        <div class="list mb">
          @for (r of requests(); track r.id) {
            <div class="item">
              <a class="hrow grow" [routerLink]="['/users', r.user.id]">
                <app-avatar [name]="r.user.name" [url]="r.user.avatarUrl" />
                <div class="grow"><div class="title ellipsis">{{ r.user.name }}</div><div class="sub">wants to follow you</div></div>
              </a>
              <button class="btn sm primary" (click)="answer(r.id, true)">Accept</button>
              <button class="btn sm quiet" (click)="answer(r.id, false)">Decline</button>
            </div>
          }
        </div>
      }

      @if (notices(); as list) {
        @if (list.length) {
          <div class="list">
            @for (n of list; track n.id) {
              <a class="item" [routerLink]="n.workoutId ? ['/workouts', n.workoutId] : ['/users', n.actor.id]" [style.background]="n.read ? null : 'var(--raised)'">
                <app-avatar [name]="n.actor.name" [url]="n.actor.avatarUrl" />
                <div class="grow">
                  <div><b>{{ n.actor.name }}</b> {{ text(n) }}</div>
                  <div class="sub">{{ ago(n.createdAt) }}</div>
                </div>
              </a>
            }
          </div>
        } @else if (!requests().length) {
          <div class="empty"><b>All quiet</b>Likes, comments and new followers show up here.</div>
        }
      } @else {
        <div class="spinner"></div>
      }
    </div>
  `,
})
export class NotificationsPage implements OnInit {
  private readonly api = inject(Api);
  private readonly ui = inject(Ui);
  protected readonly location = inject(Location);
  protected readonly notices = signal<Notice[] | null>(null);
  protected readonly requests = signal<{ id: number; user: UserSummary; createdAt: number }[]>([]);
  protected readonly ago = timeAgo;

  async ngOnInit(): Promise<void> {
    try {
      const [notices, requests] = await Promise.all([this.api.notifications(), this.api.followRequests()]);
      // Requests have their own section with buttons; do not list them twice.
      this.notices.set(notices.filter((n) => n.type !== 'follow_request'));
      this.requests.set(requests);
      await this.api.markNotificationsRead();
    } catch (err) {
      this.notices.set([]);
      this.ui.error(errorText(err));
    }
  }

  protected text(n: Notice): string {
    switch (n.type) {
      case 'like':
        return `liked your workout${n.workoutTitle ? ` "${n.workoutTitle}"` : ''}`;
      case 'comment':
        return `commented on${n.workoutTitle ? ` "${n.workoutTitle}"` : ' your workout'}`;
      case 'follow':
        return 'started following you';
      case 'follow_accept':
        return 'accepted your follow request';
      default:
        return 'wants to follow you';
    }
  }

  protected async answer(id: number, accept: boolean): Promise<void> {
    try {
      await (accept ? this.api.acceptRequest(id) : this.api.declineRequest(id));
      this.requests.update((list) => list.filter((r) => r.id !== id));
    } catch (err) {
      this.ui.error(errorText(err));
    }
  }
}
