import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { Location } from '@angular/common';
import { RouterLink } from '@angular/router';
import { Api, errorText } from '../core/api';
import { type Metric, weekly, weekStreak } from '../core/activity';
import { AuthService } from '../core/auth';
import { fmtDate, fmtLength } from '../core/format';
import type { Activity, Profile, Workout } from '../core/models';
import { Units } from '../core/units';
import { Avatar } from '../shared/avatar';
import { type Bar, BarChart } from '../shared/charts';
import { Icon } from '../shared/icon';
import { FollowButton } from '../shared/user-row';
import { WorkoutCard } from '../shared/workout-card';

/** A person's page: yours (the Profile tab) or somebody else's (/users/:id). */
@Component({
  selector: 'app-profile',
  imports: [RouterLink, Avatar, Icon, BarChart, WorkoutCard, FollowButton],
  template: `
    <div class="page">
      <div class="topbar">
        @if (userId()) {
          <button class="iconbtn" (click)="location.back()" aria-label="Back"><app-icon name="left" /></button>
          <h1>{{ profile()?.name ?? '' }}</h1>
        } @else {
          <div class="eyebrow">Profile</div>
          <a class="iconbtn" routerLink="/settings" aria-label="Settings"><app-icon name="settings" /></a>
        }
      </div>

      @if (profile(); as p) {
        <div class="hrow" style="gap: 16px">
          <app-avatar [name]="p.name" [url]="p.avatarUrl" [size]="76" />
          <div class="grow">
            <div style="font-size: 20px; font-weight: 900" class="ellipsis">{{ p.name }}</div>
            <div class="muted small">&#64;{{ p.username }}{{ p.followsYou ? ' · Follows you' : '' }}</div>
            <div class="stats" style="margin-top: 10px">
              <div class="stat"><div class="v">{{ p.workoutCount }}</div><div class="k">Workouts</div></div>
              <a class="stat" [routerLink]="['/users', p.id, 'followers']"><div class="v">{{ p.followerCount }}</div><div class="k">Followers</div></a>
              <a class="stat" [routerLink]="['/users', p.id, 'following']"><div class="v">{{ p.followingCount }}</div><div class="k">Following</div></a>
            </div>
          </div>
        </div>
        @if (p.bio) {
          <p class="pre mt">{{ p.bio }}</p>
        }
        <div class="mt">
          @if (mine()) {
            <a class="btn block" routerLink="/settings">Edit profile</a>
          } @else {
            <app-follow-button [userId]="p.id" [name]="p.name" [initial]="p.followStatus" style="display: grid" />
          }
        </div>

        @if (!p.canView) {
          <div class="empty"><app-icon name="lock" [size]="32" /><b class="mt">This profile is private</b>Follow {{ p.name }} to see their workouts.</div>
        } @else {
          <div class="card mt">
            <div class="hrow">
              <div class="grow">
                <div class="label" style="margin: 0">{{ metricLabel() }} per week</div>
                @if (streak() > 1) {
                  <div class="small muted hrow" style="gap: 4px"><app-icon name="flame" [size]="14" class="gold" /> {{ streak() }} week streak</div>
                }
              </div>
              <div class="seg">
                <button [class.on]="metric() === 'duration'" (click)="metric.set('duration')">Time</button>
                <button [class.on]="metric() === 'volume'" (click)="metric.set('volume')">Volume</button>
                <button [class.on]="metric() === 'reps'" (click)="metric.set('reps')">Reps</button>
              </div>
            </div>
            <app-bar-chart class="mt" [bars]="bars()" [format]="format()" [unit]="metric() === 'duration' ? 'h' : ''" [title]="metricLabel() + ' per week, last 12 weeks'" />
          </div>

          @if (mine()) {
            <div class="section-title">Dashboard</div>
            <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px">
              <a class="card hrow bold" routerLink="/statistics"><app-icon name="chart" class="gold" /> Statistics</a>
              <a class="card hrow bold" style="margin: 0" routerLink="/exercises"><app-icon name="dumbbell" class="gold" /> Exercises</a>
              <a class="card hrow bold" style="margin: 0" routerLink="/measurements"><app-icon name="ruler" class="gold" /> Measures</a>
              <a class="card hrow bold" style="margin: 0" routerLink="/calendar"><app-icon name="calendar" class="gold" /> Calendar</a>
            </div>
          }

          <div class="section-title">Workouts</div>
          @for (w of workouts(); track w.id) {
            <app-workout-card [workout]="w" />
          }
          @if (loading()) {
            <div class="spinner"></div>
          } @else if (!workouts().length) {
            <div class="empty"><b>No workouts yet</b>@if (mine()) { Your finished workouts will be listed here. }</div>
          } @else if (next()) {
            <button class="btn block" (click)="more()">Show more</button>
          }
        }
      } @else if (error()) {
        <div class="empty"><b>Could not load this profile</b>{{ error() }}</div>
      } @else {
        <div class="spinner"></div>
      }
    </div>
  `,
})
export class ProfilePage {
  private readonly api = inject(Api);
  private readonly auth = inject(AuthService);
  private readonly units = inject(Units);
  protected readonly location = inject(Location);

  /** From the address. Missing on the Profile tab, which shows the logged-in user. */
  readonly userId = input<string>();
  private readonly id = computed(() => Number(this.userId()) || this.auth.user()!.id);
  protected readonly mine = computed(() => this.id() === this.auth.user()?.id);

  protected readonly profile = signal<Profile | null>(null);
  protected readonly activity = signal<Activity[]>([]);
  protected readonly workouts = signal<Workout[]>([]);
  protected readonly next = signal<number | null>(null);
  protected readonly loading = signal(false);
  protected readonly error = signal('');
  protected readonly metric = signal<Exclude<Metric, 'workouts'>>('duration');

  protected readonly streak = computed(() => weekStreak(this.activity()));
  protected readonly metricLabel = computed(() => ({ duration: 'Time', volume: 'Volume', reps: 'Reps' })[this.metric()]);
  protected readonly format = computed<(v: number) => string>(() => {
    switch (this.metric()) {
      case 'duration':
        return (v) => fmtLength(v * 3600);
      case 'volume':
        return (v) => `${Math.round(v).toLocaleString()} ${this.units.weightUnit()}`;
      default:
        return (v) => `${Math.round(v).toLocaleString()} reps`;
    }
  });
  protected readonly bars = computed<Bar[]>(() =>
    weekly(this.activity(), 12).map((week) => ({
      label: fmtDate(week.start),
      tip: `Week of ${fmtDate(week.start)}`,
      // Time is charted in hours so the axis reads 0 / 2 / 4, not thousands of seconds.
      value: this.metric() === 'duration' ? week.durationSec / 3600 : this.metric() === 'volume' ? this.units.weightNum(week.volumeKg) : week.reps,
    })),
  );

  constructor() {
    // Runs again when the address changes from one person to another.
    effect(() => void this.load(this.id()));
  }

  private async load(id: number): Promise<void> {
    this.profile.set(null);
    this.workouts.set([]);
    this.activity.set([]);
    this.next.set(null);
    this.error.set('');
    try {
      const profile = await this.api.profile(id);
      if (id !== this.id()) return;
      this.profile.set(profile);
      if (!profile.canView) return;
      this.loading.set(true);
      const [activity, page] = await Promise.all([this.api.activity(id), this.api.workouts(id)]);
      if (id !== this.id()) return;
      this.activity.set(activity);
      this.workouts.set(page.items);
      this.next.set(page.nextBefore);
    } catch (err) {
      this.error.set(errorText(err));
    } finally {
      this.loading.set(false);
    }
  }

  protected async more(): Promise<void> {
    this.loading.set(true);
    try {
      const page = await this.api.workouts(this.id(), this.next());
      this.workouts.update((list) => [...list, ...page.items]);
      this.next.set(page.nextBefore);
    } catch (err) {
      this.error.set(errorText(err));
    } finally {
      this.loading.set(false);
    }
  }
}
