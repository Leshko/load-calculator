import { Component, computed, inject, input, type OnInit, signal } from '@angular/core';
import { Location } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { Api, errorText } from '../core/api';
import { fmtClock, fmtDate, fmtDateTime } from '../core/format';
import { EQUIPMENT, EXERCISE_TYPES, type ExerciseSession, type ExerciseStats, type ExerciseType, MUSCLES, SET_TYPES, type SetValues } from '../core/models';
import { Store } from '../core/store';
import { Ui } from '../core/ui';
import { Units } from '../core/units';
import { LineChart, type LinePoint } from '../shared/charts';
import { ExerciseForm } from '../shared/exercise-form';
import { Icon } from '../shared/icon';

type Kind = 'weight' | 'count' | 'time' | 'distance';
interface MetricDef {
  key: keyof ExerciseSession;
  label: string;
  kind: Kind;
}

const WEIGHTED: MetricDef[] = [
  { key: 'heaviest', label: 'Heaviest weight', kind: 'weight' },
  { key: 'oneRm', label: 'One rep max', kind: 'weight' },
  { key: 'bestSetVolume', label: 'Best set volume', kind: 'weight' },
  { key: 'sessionVolume', label: 'Session volume', kind: 'weight' },
  { key: 'totalReps', label: 'Total reps', kind: 'count' },
];
const METRICS: Record<ExerciseType, MetricDef[]> = {
  weight_reps: WEIGHTED,
  weighted_bodyweight: WEIGHTED,
  assisted_bodyweight: [
    { key: 'bestReps', label: 'Most reps', kind: 'count' },
    { key: 'totalReps', label: 'Total reps', kind: 'count' },
  ],
  bodyweight_reps: [
    { key: 'bestReps', label: 'Most reps', kind: 'count' },
    { key: 'totalReps', label: 'Total reps', kind: 'count' },
  ],
  duration: [{ key: 'duration', label: 'Total time', kind: 'time' }],
  duration_weight: [
    { key: 'duration', label: 'Total time', kind: 'time' },
    { key: 'heaviest', label: 'Heaviest weight', kind: 'weight' },
  ],
  distance_duration: [
    { key: 'distance', label: 'Distance', kind: 'distance' },
    { key: 'duration', label: 'Total time', kind: 'time' },
  ],
  weight_distance: [
    { key: 'heaviest', label: 'Heaviest weight', kind: 'weight' },
    { key: 'distance', label: 'Distance', kind: 'distance' },
  ],
};
const RECORDS: { key: string; label: string; kind: Kind }[] = [
  { key: 'weight', label: 'Heaviest weight', kind: 'weight' },
  { key: 'oneRm', label: 'Best estimated 1RM', kind: 'weight' },
  { key: 'setVolume', label: 'Best set volume', kind: 'weight' },
  { key: 'sessionVolume', label: 'Best session volume', kind: 'weight' },
  { key: 'reps', label: 'Most reps in a set', kind: 'count' },
  { key: 'duration', label: 'Longest set', kind: 'time' },
  { key: 'distance', label: 'Farthest set', kind: 'distance' },
];

/** Everything about one exercise for the logged-in user: progress chart, records, past sessions. */
@Component({
  selector: 'app-exercise-view',
  imports: [RouterLink, Icon, LineChart, ExerciseForm],
  template: `
    <div class="page">
      <div class="topbar">
        <button class="iconbtn" (click)="editing() ? editing.set(false) : location.back()" aria-label="Back"><app-icon name="left" /></button>
        <h1>{{ editing() ? 'Edit exercise' : (stats()?.exercise?.name ?? 'Exercise') }}</h1>
        @if (stats()?.exercise?.custom && !editing()) {
          <button class="iconbtn" (click)="menu()" aria-label="Exercise options"><app-icon name="more" /></button>
        }
      </div>

      @if (stats(); as s) {
        @if (editing()) {
          <app-exercise-form [exercise]="s.exercise" (saved)="editing.set(false); load()" />
        } @else {
          <div class="hrow wrap" style="gap: 6px">
            <span class="chip gold">{{ muscle(s.exercise.primaryMuscle) }}</span>
            @for (m of s.exercise.secondaryMuscles; track m) {
              <span class="chip">{{ muscle(m) }}</span>
            }
            <span class="chip">{{ equipment(s.exercise.equipment) }}</span>
            @if (s.exercise.custom) {
              <span class="chip">Custom</span>
            }
          </div>

          <div class="seg mt mb">
            <button [class.on]="tab() === 'summary'" (click)="tab.set('summary')">Summary</button>
            <button [class.on]="tab() === 'history'" (click)="tab.set('history')">History</button>
            <button [class.on]="tab() === 'about'" (click)="tab.set('about')">About</button>
          </div>

          @if (tab() === 'summary') {
            @if (!s.series.length) {
              <div class="empty"><b>No history yet</b>Log this exercise in a workout and your progress shows up here.</div>
            } @else {
              <div class="card">
                <div class="seg scroll">
                  @for (m of metrics(); track m.key) {
                    <button [class.on]="metric().key === m.key" (click)="metricKey.set(m.key)">{{ m.label }}</button>
                  }
                </div>
                <app-line-chart class="mt" [points]="points()" [format]="formatter(metric().kind)" [title]="metric().label + ' over time'" />
              </div>

              <div class="section-title">Personal records</div>
              <div class="list">
                @for (r of records(); track r.key) {
                  <a class="item" [routerLink]="['/workouts', r.best.workoutId]">
                    <app-icon name="medal" class="lead" />
                    <div class="grow"><div class="title">{{ r.label }}</div><div class="sub">{{ date(r.best.startedAt) }}</div></div>
                    <b>{{ formatter(r.kind)(r.best.value) }}</b>
                  </a>
                }
              </div>

              @if (s.bestByReps.length) {
                <div class="section-title">Best weight by reps</div>
                <div class="list">
                  @for (b of s.bestByReps; track b.reps) {
                    <a class="item" style="min-height: 44px" [routerLink]="['/workouts', b.workoutId]">
                      <span class="muted" style="width: 70px">{{ b.reps }} {{ b.reps === 1 ? 'rep' : 'reps' }}</span>
                      <b class="grow">{{ units.weightLabel(b.weightKg) }}</b>
                      <span class="sub">{{ date(b.startedAt) }}</span>
                    </a>
                  }
                </div>
              }
            }
          }

          @if (tab() === 'history') {
            @for (h of s.history; track h.workoutId) {
              <div class="card">
                <a [routerLink]="['/workouts', h.workoutId]">
                  <div class="bold">{{ h.title }}</div>
                  <div class="small muted">{{ dateTime(h.startedAt) }}</div>
                </a>
                @if (h.notes) {
                  <p class="small muted pre mt">{{ h.notes }}</p>
                }
                <div class="mt">
                  @for (set of h.sets; track $index) {
                    <div class="hrow" style="padding: 3px 0">
                      <span class="set-badge" [class]="set.type" style="display: flex; align-items: center; justify-content: center; width: 28px; height: 28px; flex-shrink: 0">{{ badge(h.sets, $index) }}</span>
                      <span>{{ units.describe(set, s.exercise.type) }}</span>
                      @if (set.rpe) {
                        <span class="small muted">RPE {{ set.rpe }}</span>
                      }
                      <span class="grow"></span>
                      @if (set.prs?.length) {
                        <span class="badge-pr"><app-icon name="medal" [size]="11" />PR</span>
                      }
                    </div>
                  }
                </div>
              </div>
            } @empty {
              <div class="empty"><b>No history yet</b>Sessions with this exercise are listed here, newest first.</div>
            }
          }

          @if (tab() === 'about') {
            <div class="list">
              <div class="item"><span class="grow muted">Records</span><b>{{ typeName(s.exercise.type) }}</b></div>
              <div class="item"><span class="grow muted">Equipment</span><b>{{ equipment(s.exercise.equipment) }}</b></div>
              <div class="item"><span class="grow muted">Main muscle</span><b>{{ muscle(s.exercise.primaryMuscle) }}</b></div>
              @if (s.exercise.secondaryMuscles.length) {
                <div class="item"><span class="grow muted">Also works</span><b style="text-align: right">{{ secondary() }}</b></div>
              }
              <div class="item"><span class="grow muted">Times logged</span><b>{{ s.series.length }}</b></div>
            </div>
            @if (s.exercise.instructions) {
              <div class="section-title">How to do it</div>
              <p class="pre">{{ s.exercise.instructions }}</p>
            }
          }
        }
      } @else if (error()) {
        <div class="empty"><b>Could not load this exercise</b>{{ error() }}</div>
      } @else {
        <div class="spinner"></div>
      }
    </div>
  `,
})
export class ExerciseView implements OnInit {
  private readonly api = inject(Api);
  private readonly store = inject(Store);
  private readonly ui = inject(Ui);
  private readonly router = inject(Router);
  protected readonly units = inject(Units);
  protected readonly location = inject(Location);
  protected readonly date = fmtDate;
  protected readonly dateTime = fmtDateTime;

  readonly id = input.required<string>();
  protected readonly stats = signal<ExerciseStats | null>(null);
  protected readonly error = signal('');
  protected readonly tab = signal<'summary' | 'history' | 'about'>('summary');
  protected readonly editing = signal(false);
  protected readonly metricKey = signal<keyof ExerciseSession | null>(null);

  protected readonly metrics = computed(() => METRICS[this.stats()?.exercise.type ?? 'weight_reps']);
  protected readonly metric = computed(() => this.metrics().find((m) => m.key === this.metricKey()) ?? this.metrics()[0]);
  protected readonly points = computed<LinePoint[]>(() => {
    const m = this.metric();
    return (this.stats()?.series ?? [])
      .filter((session) => session[m.key] > 0)
      .map((session) => ({ t: session.startedAt, value: this.convert(m.kind, session[m.key]), label: fmtDate(session.startedAt) }));
  });
  protected readonly records = computed(() => {
    const all = this.stats()?.records ?? {};
    return RECORDS.filter((r) => all[r.key]).map((r) => ({ ...r, best: { ...all[r.key], value: this.convert(r.kind, all[r.key].value) } }));
  });
  protected readonly secondary = computed(() => (this.stats()?.exercise.secondaryMuscles ?? []).map((m) => MUSCLES[m] ?? m).join(', '));

  ngOnInit(): void {
    void this.load();
  }

  protected async load(): Promise<void> {
    try {
      this.stats.set(await this.api.exerciseStats(Number(this.id())));
    } catch (err) {
      this.error.set(errorText(err));
    }
  }

  /** Server numbers (kg, metres, seconds) into what the chart plots. */
  private convert(kind: Kind, value: number): number {
    if (kind === 'weight') return Math.round(this.units.weightNum(value) * 100) / 100;
    if (kind === 'distance') return Math.round(this.units.distanceNum(value) * 100) / 100;
    return value;
  }

  protected formatter(kind: Kind): (v: number) => string {
    switch (kind) {
      case 'weight':
        return (v) => `${(v >= 1000 ? Math.round(v) : Math.round(v * 10) / 10).toLocaleString()} ${this.units.weightUnit()}`;
      case 'distance':
        return (v) => `${v} ${this.units.distanceUnit()}`;
      case 'time':
        return (v) => fmtClock(v);
      default:
        return (v) => `${v} reps`;
    }
  }

  protected muscle(key: string): string {
    return MUSCLES[key] ?? key;
  }
  protected equipment(key: string): string {
    return EQUIPMENT[key] ?? key;
  }
  protected typeName(key: ExerciseType): string {
    return EXERCISE_TYPES[key];
  }
  protected badge(sets: SetValues[], index: number): string {
    const set = sets[index];
    if (set.type !== 'normal') return SET_TYPES[set.type].short;
    return String(sets.slice(0, index + 1).filter((s) => s.type === 'normal').length);
  }

  protected async menu(): Promise<void> {
    const choice = await this.ui.sheet(this.stats()!.exercise.name, [
      { key: 'edit', label: 'Edit exercise', icon: 'edit' },
      { key: 'delete', label: 'Delete exercise', icon: 'trash', danger: true },
    ]);
    if (choice === 'edit') this.editing.set(true);
    if (choice !== 'delete') return;
    const ok = await this.ui.confirm('Delete this exercise?', 'Workouts you already logged keep it. It just leaves your library.', 'Delete', true);
    if (!ok) return;
    try {
      await this.api.deleteExercise(Number(this.id()));
      await this.store.loadExercises();
      await this.router.navigateByUrl('/exercises', { replaceUrl: true });
    } catch (err) {
      this.ui.error(errorText(err));
    }
  }
}
