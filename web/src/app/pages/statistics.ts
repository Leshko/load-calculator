import { Component, computed, effect, inject, signal } from '@angular/core';
import { Location } from '@angular/common';
import { RouterLink } from '@angular/router';
import { Api } from '../core/api';
import { totals } from '../core/activity';
import { fmtLength } from '../core/format';
import { type Activity, MUSCLES, type MuscleStats } from '../core/models';
import { Store } from '../core/store';
import { Units } from '../core/units';
import { Icon } from '../shared/icon';

const DAY = 86_400_000;
const PERIODS = [
  { days: 7, label: '7 days' },
  { days: 30, label: '30 days' },
  { days: 90, label: '3 months' },
  { days: 365, label: 'Year' },
  { days: 0, label: 'All time' },
];

/** Numbers about your training: totals for a period, sets per muscle, this month against last. */
@Component({
  selector: 'app-statistics',
  imports: [RouterLink, Icon],
  template: `
    <div class="page">
      <div class="topbar">
        <button class="iconbtn" (click)="location.back()" aria-label="Back"><app-icon name="left" /></button>
        <h1>Statistics</h1>
      </div>

      <div class="seg scroll mb">
        @for (p of periods; track p.days) {
          <button [class.on]="days() === p.days" (click)="days.set(p.days)">{{ p.label }}</button>
        }
      </div>

      <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px">
        <div class="card stat big"><div class="k">Workouts</div><div class="v">{{ sum().workouts }}</div></div>
        <div class="card stat big" style="margin: 0"><div class="k">Time</div><div class="v">{{ length(sum().durationSec) }}</div></div>
        <div class="card stat big" style="margin: 0"><div class="k">Volume</div><div class="v">{{ units.volume(sum().volumeKg) }}</div></div>
        <div class="card stat big" style="margin: 0"><div class="k">Sets</div><div class="v">{{ sum().sets.toLocaleString() }}</div></div>
        <div class="card stat big" style="margin: 0"><div class="k">Reps</div><div class="v">{{ sum().reps.toLocaleString() }}</div></div>
        <div class="card stat big" style="margin: 0"><div class="k">Records</div><div class="v">{{ sum().prs }}</div></div>
      </div>

      <div class="section-title">Sets per muscle</div>
      <div class="card" [style.opacity]="loadingMuscles() ? 0.5 : 1">
        @if (muscles()?.primary?.length) {
          @for (m of muscles()!.primary; track m.muscle) {
            <div class="hbar">
              <span class="ellipsis">{{ muscle(m.muscle) }}</span>
              <div class="track"><div class="fill" [style.width.%]="(m.sets / maxSets()) * 100"></div></div>
              <span class="num">{{ m.sets }}</span>
            </div>
          }
          <p class="tiny muted mt">Working sets (warm-ups left out), counted for each exercise's main muscle.</p>
        } @else {
          <p class="muted center">No sets logged in this period.</p>
        }
      </div>

      @if (muscles()?.secondary?.length) {
        <div class="section-title">Also worked (secondary muscles)</div>
        <div class="card">
          @for (m of muscles()!.secondary; track m.muscle) {
            <div class="hbar">
              <span class="ellipsis">{{ muscle(m.muscle) }}</span>
              <div class="track"><div class="fill" style="opacity: 0.6" [style.width.%]="(m.sets / maxSecondary()) * 100"></div></div>
              <span class="num">{{ m.sets }}</span>
            </div>
          }
        </div>
      }

      <div class="section-title">This month against last month</div>
      <div class="list">
        @for (row of monthly(); track row.label) {
          <div class="item">
            <span class="grow muted">{{ row.label }}</span>
            <span class="muted small">{{ row.last }}</span>
            <app-icon name="right" [size]="14" class="muted" />
            <b style="min-width: 76px; text-align: right">{{ row.now }}</b>
          </div>
        }
      </div>

      @if (topExercises().length) {
        <div class="section-title">Most logged exercises</div>
        <div class="list">
          @for (e of topExercises(); track e.id) {
            <a class="item" [routerLink]="['/exercises', e.id]">
              <span class="grow title ellipsis">{{ e.name }}</span>
              <span class="muted small">{{ e.uses }} {{ e.uses === 1 ? 'workout' : 'workouts' }}</span>
              <app-icon name="right" class="muted" />
            </a>
          }
        </div>
      }
    </div>
  `,
})
export class StatisticsPage {
  private readonly api = inject(Api);
  private readonly store = inject(Store);
  protected readonly units = inject(Units);
  protected readonly location = inject(Location);
  protected readonly length = fmtLength;
  protected readonly periods = PERIODS;

  protected readonly days = signal(30);
  protected readonly activity = signal<Activity[]>([]);
  protected readonly muscles = signal<MuscleStats | null>(null);
  protected readonly loadingMuscles = signal(false);

  private readonly from = computed(() => (this.days() ? Date.now() - this.days() * DAY : 0));
  protected readonly sum = computed(() => totals(this.activity().filter((a) => a.startedAt >= this.from())));
  protected readonly maxSets = computed(() => Math.max(1, ...(this.muscles()?.primary ?? []).map((m) => m.sets)));
  protected readonly maxSecondary = computed(() => Math.max(1, ...(this.muscles()?.secondary ?? []).map((m) => m.sets)));

  protected readonly monthly = computed(() => {
    const now = new Date();
    const thisMonth = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
    const lastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1).getTime();
    const a = totals(this.activity().filter((x) => x.startedAt >= thisMonth));
    const b = totals(this.activity().filter((x) => x.startedAt >= lastMonth && x.startedAt < thisMonth));
    return [
      { label: 'Workouts', now: String(a.workouts), last: String(b.workouts) },
      { label: 'Time', now: fmtLength(a.durationSec), last: fmtLength(b.durationSec) },
      { label: 'Volume', now: this.units.volume(a.volumeKg), last: this.units.volume(b.volumeKg) },
      { label: 'Sets', now: String(a.sets), last: String(b.sets) },
      { label: 'Records', now: String(a.prs), last: String(b.prs) },
    ];
  });

  protected readonly topExercises = computed(() =>
    this.store
      .exercises()
      .filter((e) => e.uses > 0)
      .sort((a, b) => b.uses - a.uses)
      .slice(0, 8),
  );

  constructor() {
    this.api.activity().then((a) => this.activity.set(a)).catch(() => undefined);
    void this.store.loadExercises();
    effect(() => {
      const from = this.from();
      this.loadingMuscles.set(true);
      this.api
        .muscles(from, Date.now() + DAY)
        .then((m) => this.muscles.set(m))
        .catch(() => undefined)
        .finally(() => this.loadingMuscles.set(false));
    });
  }

  protected muscle(key: string): string {
    return MUSCLES[key] ?? key;
  }
}
