import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { Location } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Api, errorText } from '../core/api';
import type { UserListItem } from '../core/models';
import { Icon } from '../shared/icon';
import { UserRow } from '../shared/user-row';

/** Lists of people: everyone on the server (with search), or one person's followers or following. */
@Component({
  selector: 'app-people',
  imports: [FormsModule, Icon, UserRow],
  template: `
    <div class="page">
      <div class="topbar">
        <button class="iconbtn" (click)="location.back()" aria-label="Back"><app-icon name="left" /></button>
        <h1>{{ heading() }}</h1>
      </div>
      @if (!list()) {
        <div class="searchbox mb">
          <app-icon name="search" [size]="18" />
          <input type="search" placeholder="Search by name or username" [ngModel]="query()" (ngModelChange)="query.set($event)" autocomplete="off" />
        </div>
      }
      @if (users(); as found) {
        @if (found.length) {
          <div class="list">
            @for (u of found; track u.id) {
              <app-user-row [user]="u" />
            }
          </div>
        } @else {
          <div class="empty"><b>Nobody here</b>{{ list() ? '' : 'Invite friends from Settings to get them on this server.' }}</div>
        }
      } @else if (error()) {
        <div class="empty"><b>Could not load</b>{{ error() }}</div>
      } @else {
        <div class="spinner"></div>
      }
    </div>
  `,
})
export class PeoplePage {
  private readonly api = inject(Api);
  protected readonly location = inject(Location);
  readonly userId = input<string>();
  /** "followers" or "following" when listing one person's connections. */
  readonly list = input<string>();
  protected readonly query = signal('');
  protected readonly users = signal<UserListItem[] | null>(null);
  protected readonly error = signal('');
  protected readonly heading = computed(() => (this.list() === 'followers' ? 'Followers' : this.list() === 'following' ? 'Following' : 'People'));

  constructor() {
    effect((onCleanup) => {
      const q = this.query();
      const list = this.list();
      const id = Number(this.userId());
      // Wait for a pause in typing before asking the server.
      const timer = setTimeout(async () => {
        try {
          const found = list === 'followers' ? await this.api.followers(id) : list === 'following' ? await this.api.following(id) : await this.api.users(q.trim());
          this.users.set(list ? found : found.filter((u) => u.followStatus !== 'self'));
        } catch (err) {
          this.error.set(errorText(err));
        }
      }, q ? 250 : 0);
      onCleanup(() => clearTimeout(timer));
    });
  }
}
