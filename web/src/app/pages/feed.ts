import { Component, inject, type OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ActiveWorkout } from '../core/active';
import { Api, errorText } from '../core/api';
import type { Workout } from '../core/models';
import { Icon } from '../shared/icon';
import { WorkoutCard } from '../shared/workout-card';

/** Home: workouts from you and the people you follow, or from everyone on this server. */
@Component({
  selector: 'app-feed',
  imports: [RouterLink, Icon, WorkoutCard],
  template: `
    <div class="page">
      <div class="topbar">
        <div class="eyebrow">Load</div>
        <a class="iconbtn" routerLink="/people" aria-label="Find people"><app-icon name="search" /></a>
        <a class="iconbtn" routerLink="/notifications" aria-label="Notifications">
          <app-icon name="bell" />
          @if (badge()) {
            <span class="dot">{{ badge() }}</span>
          }
        </a>
      </div>

      <div class="seg mb">
        <button [class.on]="scope() === 'following'" (click)="switch('following')">Following</button>
        <button [class.on]="scope() === 'discover'" (click)="switch('discover')">Discover</button>
      </div>

      @if (active.pending().length) {
        <div class="card mb hrow">
          <app-icon name="upload" class="gold" />
          <div class="grow small">{{ active.pending().length }} finished {{ active.pending().length === 1 ? 'workout is' : 'workouts are' }} saved on this phone and will upload when you are online.</div>
          <button class="btn sm" (click)="retry()">Try now</button>
        </div>
      }

      @for (w of items(); track w.id) {
        <app-workout-card [workout]="w" />
      }

      @if (loading()) {
        <div class="spinner"></div>
      } @else if (error()) {
        <div class="empty"><b>Could not load the feed</b>{{ error() }}<div class="mt"><button class="btn" (click)="load(true)">Try again</button></div></div>
      } @else if (!items().length) {
        @if (scope() === 'following') {
          <div class="empty">
            <b>Nothing here yet</b>
            Finish a workout or follow some friends and their workouts show up here.
            <div class="mt hrow" style="justify-content: center">
              <a class="btn primary" routerLink="/workout">Start a workout</a>
              <a class="btn" routerLink="/people">Find people</a>
            </div>
          </div>
        } @else {
          <div class="empty"><b>Nothing new to discover</b>Public workouts from people you do not follow yet show up here.</div>
        }
      } @else if (next()) {
        <button class="btn block" (click)="load(false)">Show more</button>
      }
    </div>
  `,
})
export class FeedPage implements OnInit {
  private readonly api = inject(Api);
  protected readonly active = inject(ActiveWorkout);
  protected readonly scope = signal<'following' | 'discover'>('following');
  protected readonly items = signal<Workout[]>([]);
  protected readonly next = signal<number | null>(null);
  protected readonly loading = signal(false);
  protected readonly error = signal('');
  protected readonly badge = signal(0);

  ngOnInit(): void {
    void this.load(true);
    this.api
      .notificationSummary()
      .then((s) => this.badge.set(s.unread + s.requests))
      .catch(() => undefined);
  }

  protected switch(scope: 'following' | 'discover'): void {
    if (scope === this.scope()) return;
    this.scope.set(scope);
    void this.load(true);
  }

  protected async load(fresh: boolean): Promise<void> {
    if (fresh) {
      this.items.set([]);
      this.next.set(null);
    }
    this.loading.set(true);
    this.error.set('');
    const scope = this.scope();
    try {
      const page = await (scope === 'following' ? this.api.feed(this.next()) : this.api.discover(this.next()));
      if (scope !== this.scope()) return;
      this.items.update((list) => [...list, ...page.items]);
      this.next.set(page.nextBefore);
    } catch (err) {
      this.error.set(errorText(err));
    } finally {
      this.loading.set(false);
    }
  }

  protected async retry(): Promise<void> {
    if (await this.active.flushPending()) void this.load(true);
  }
}
