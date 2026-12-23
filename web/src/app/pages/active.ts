import { Component, computed, inject, type OnInit, signal } from '@angular/core';
import { Router } from '@angular/router';
import { ActiveWorkout } from '../core/active';
import { AuthService } from '../core/auth';
import { fmtClock } from '../core/format';
import type { EditExercise, Exercise } from '../core/models';
import { Ui } from '../core/ui';
import { Units } from '../core/units';
import { ExercisePicker } from '../shared/exercise-picker';
import { Icon } from '../shared/icon';
import { WorkoutEditor } from '../shared/workout-editor';

/** The workout in progress: tick off sets, rest, add exercises, finish. */
@Component({
  selector: 'app-active',
  imports: [WorkoutEditor, ExercisePicker, Icon],
  template: `
    @if (active.state(); as s) {
      <div class="page bare" style="padding-bottom: 180px">
        <div class="topbar">
          <button class="iconbtn" (click)="minimise()" aria-label="Minimise workout"><app-icon name="down" /></button>
          <div class="grow">
            <div class="bold ellipsis">{{ s.title }}</div>
            <div class="small gold" style="font-variant-numeric: tabular-nums">{{ clock(active.elapsedSec()) }}</div>
          </div>
          <button class="btn primary sm" (click)="finish()">Finish</button>
        </div>

        <div class="stats mb" style="padding: 0 4px">
          <div class="stat"><div class="k">Duration</div><div class="v" style="font-variant-numeric: tabular-nums">{{ clock(active.elapsedSec()) }}</div></div>
          <div class="stat"><div class="k">Volume</div><div class="v">{{ totals().volume }}</div></div>
          <div class="stat"><div class="k">Sets</div><div class="v">{{ totals().sets }}</div></div>
        </div>

        @if (!s.exercises.length) {
          <div class="empty">
            <app-icon name="dumbbell" [size]="36" />
            <b class="mt">Get started</b>
            Add an exercise to start your workout.
          </div>
        }

        <app-workout-editor
          [exercises]="s.exercises"
          mode="live"
          [rev]="active.rev()"
          (changed)="active.touch()"
          (setDone)="rest($event)"
          (replace)="replacing.set($event); picking.set(true)"
        />

        <button class="btn block" style="color: var(--gold)" (click)="replacing.set(null); picking.set(true)">
          <app-icon name="plus" /> Add exercise
        </button>
        <button class="btn danger block mt" (click)="discard()">Discard workout</button>
      </div>

      @if (active.rest(); as r) {
        <div style="position: fixed; left: 0; right: 0; bottom: 0; z-index: 40; background: var(--raised); border-top: 1px solid var(--line-strong); padding-bottom: env(safe-area-inset-bottom)" role="timer" aria-label="Rest timer">
          <div style="height: 4px; background: var(--line)">
            <div style="height: 100%; background: var(--blue); transition: width 1s linear" [style.width.%]="(active.restLeft() / r.total) * 100"></div>
          </div>
          <div class="hrow" style="max-width: 640px; margin: 0 auto; padding: 10px 14px">
            <button class="btn sm" (click)="active.adjustRest(-15)" aria-label="15 seconds less">−15</button>
            <div class="grow center" style="font-size: 26px; font-weight: 900; font-variant-numeric: tabular-nums">{{ clock(active.restLeft()) }}</div>
            <button class="btn sm" (click)="active.adjustRest(15)" aria-label="15 seconds more">+15</button>
            <button class="btn sm primary" (click)="active.skipRest()">Skip</button>
          </div>
        </div>
      }

      @if (picking()) {
        <app-exercise-picker [multiple]="!replacing()" (picked)="picked($event)" (closed)="picking.set(false)" />
      }
    }
  `,
})
export class ActivePage implements OnInit {
  protected readonly active = inject(ActiveWorkout);
  private readonly auth = inject(AuthService);
  private readonly units = inject(Units);
  private readonly ui = inject(Ui);
  private readonly router = inject(Router);
  protected readonly clock = fmtClock;
  protected readonly picking = signal(false);
  protected readonly replacing = signal<EditExercise | null>(null);

  protected readonly totals = computed(() => {
    this.active.rev();
    let volume = 0;
    let sets = 0;
    for (const ex of this.active.state()?.exercises ?? []) {
      for (const set of ex.sets) {
        if (!set.done) continue;
        sets++;
        const v = this.units.fromEditSet(set, ex.type);
        if (set.type !== 'warmup') volume += (v.weightKg ?? 0) * (v.reps ?? 0);
      }
    }
    return { volume: this.units.volume(volume), sets };
  });

  ngOnInit(): void {
    if (!this.active.running()) void this.router.navigateByUrl('/workout', { replaceUrl: true });
    else void this.active.loadPrevious();
  }

  protected minimise(): void {
    void this.router.navigateByUrl('/workout');
  }

  protected rest(ex: EditExercise): void {
    this.active.startRest(ex.restSec ?? this.auth.user()?.defaultRestSec ?? 0);
  }

  protected picked(list: Exercise[]): void {
    const old = this.replacing();
    this.picking.set(false);
    this.replacing.set(null);
    const s = this.active.state();
    if (!s || !list.length) return;
    if (!old) {
      this.active.addExercises(list);
      return;
    }
    const e = list[0];
    Object.assign(old, { exerciseId: e.id, name: e.name, type: e.type, equipment: e.equipment, primaryMuscle: e.primaryMuscle });
    old.previous = undefined;
    for (const set of old.sets) set.done = false;
    this.active.touch();
    void this.active.loadPrevious();
  }

  protected async finish(): Promise<void> {
    const s = this.active.state()!;
    const all = s.exercises.flatMap((e) => e.sets);
    if (!all.some((set) => set.done)) {
      this.ui.toast('Tick off at least one set first');
      return;
    }
    const open = all.filter((set) => !set.done).length;
    if (open) {
      const ok = await this.ui.confirm(
        'Finish workout?',
        `${open} ${open === 1 ? 'set is' : 'sets are'} not ticked off and will be left out.`,
        'Finish',
      );
      if (!ok) return;
    }
    this.active.skipRest();
    void this.router.navigateByUrl('/active/finish');
  }

  protected async discard(): Promise<void> {
    if (!(await this.ui.confirm('Discard this workout?', 'Everything you logged in it will be lost.', 'Discard', true))) return;
    this.active.discard();
    void this.router.navigateByUrl('/workout', { replaceUrl: true });
  }
}
