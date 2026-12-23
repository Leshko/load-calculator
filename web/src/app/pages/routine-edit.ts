import { Component, inject, input, type OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Location } from '@angular/common';
import { Router } from '@angular/router';
import { Api, errorText } from '../core/api';
import { uid } from '../core/format';
import type { EditExercise, Exercise, RoutineInput } from '../core/models';
import { Store } from '../core/store';
import { Ui } from '../core/ui';
import { Units } from '../core/units';
import { ExercisePicker } from '../shared/exercise-picker';
import { Icon } from '../shared/icon';
import { WorkoutEditor } from '../shared/workout-editor';

/** Make a new routine, change one, or turn a finished workout into one (?fromWorkout=ID). */
@Component({
  selector: 'app-routine-edit',
  imports: [FormsModule, WorkoutEditor, ExercisePicker, Icon],
  template: `
    <div class="page">
      <div class="topbar">
        <button class="iconbtn" (click)="location.back()" aria-label="Cancel"><app-icon name="x" /></button>
        <h1>{{ id() ? 'Edit routine' : 'New routine' }}</h1>
        <button class="btn primary sm" [disabled]="busy() || loading()" (click)="save()">Save</button>
      </div>

      @if (loading()) {
        <div class="spinner"></div>
      } @else {
        <label class="field">
          <span class="label">Routine title</span>
          <input type="text" [(ngModel)]="title" maxlength="120" placeholder="e.g. Push day" />
        </label>
        <label class="field">
          <span class="label">Notes</span>
          <input type="text" [(ngModel)]="notes" maxlength="5000" placeholder="Optional" />
        </label>
        @if (store.folders().length) {
          <label class="field">
            <span class="label">Folder</span>
            <select [(ngModel)]="folderId">
              <option [ngValue]="null">No folder</option>
              @for (f of store.folders(); track f.id) {
                <option [ngValue]="f.id">{{ f.name }}</option>
              }
            </select>
          </label>
        }

        @if (!exercises.length) {
          <div class="empty"><app-icon name="dumbbell" [size]="36" /><b class="mt">Add the exercises</b>Then set how many sets, and the weight and reps to aim for.</div>
        }
        <app-workout-editor [exercises]="exercises" mode="routine" [rev]="rev()" (changed)="rev.set(rev() + 1)" (replace)="replacing.set($event); picking.set(true)" />
        <button class="btn block" style="color: var(--gold)" (click)="replacing.set(null); picking.set(true)"><app-icon name="plus" /> Add exercise</button>
      }
    </div>
    @if (picking()) {
      <app-exercise-picker [multiple]="!replacing()" (picked)="picked($event)" (closed)="picking.set(false)" />
    }
  `,
})
export class RoutineEdit implements OnInit {
  private readonly api = inject(Api);
  private readonly units = inject(Units);
  private readonly ui = inject(Ui);
  private readonly router = inject(Router);
  protected readonly store = inject(Store);
  protected readonly location = inject(Location);

  /** From the address: /routines/:id/edit, ?fromWorkout=, ?folder= */
  readonly id = input<string>();
  readonly fromWorkout = input<string>();
  readonly folder = input<string>();

  protected readonly title = signal('');
  protected readonly notes = signal('');
  protected readonly folderId = signal<number | null>(null);
  protected exercises: EditExercise[] = [];
  protected readonly rev = signal(0);
  protected readonly loading = signal(false);
  protected readonly busy = signal(false);
  protected readonly picking = signal(false);
  protected readonly replacing = signal<EditExercise | null>(null);

  async ngOnInit(): Promise<void> {
    if (this.folder()) this.folderId.set(Number(this.folder()));
    const source = this.id() ? 'routine' : this.fromWorkout() ? 'workout' : null;
    if (!source) return;
    this.loading.set(true);
    try {
      if (source === 'routine') {
        const r = await this.api.routine(Number(this.id()));
        this.title.set(r.title);
        this.notes.set(r.notes);
        this.folderId.set(r.folderId);
        this.exercises = r.exercises.map((e) => this.units.toEditExercise(e));
      } else {
        const w = await this.api.workout(Number(this.fromWorkout()));
        this.title.set(w.title);
        this.exercises = w.exercises.map((e) => ({ ...this.units.toEditExercise(e), notes: '' }));
      }
    } catch (err) {
      this.ui.error(errorText(err));
    } finally {
      this.loading.set(false);
    }
  }

  protected picked(list: Exercise[]): void {
    const old = this.replacing();
    this.picking.set(false);
    this.replacing.set(null);
    if (old && list[0]) {
      const e = list[0];
      Object.assign(old, { exerciseId: e.id, name: e.name, type: e.type, equipment: e.equipment, primaryMuscle: e.primaryMuscle });
    } else {
      for (const e of list) {
        this.exercises.push({
          key: uid(),
          exerciseId: e.id,
          name: e.name,
          type: e.type,
          equipment: e.equipment,
          primaryMuscle: e.primaryMuscle,
          notes: '',
          supersetId: null,
          restSec: null,
          sets: [this.units.blankSet(), this.units.blankSet(), this.units.blankSet()],
        });
      }
    }
    this.rev.update((n) => n + 1);
  }

  protected async save(): Promise<void> {
    if (!this.title().trim()) {
      this.ui.toast('Give the routine a title');
      return;
    }
    const body: RoutineInput = {
      title: this.title().trim(),
      notes: this.notes().trim(),
      folderId: this.folderId(),
      exercises: this.exercises.map((e) => ({
        exerciseId: e.exerciseId,
        notes: e.notes,
        supersetId: e.supersetId,
        restSec: e.restSec,
        sets: e.sets.map((s) => {
          const { rpe: _rpe, ...values } = this.units.fromEditSet(s, e.type);
          return values;
        }),
      })),
    };
    this.busy.set(true);
    try {
      const saved = this.id() ? await this.api.updateRoutine(Number(this.id()), body) : await this.api.createRoutine(body);
      await this.store.loadRoutines();
      await this.router.navigate(['/routines', saved.id], { replaceUrl: true });
    } catch (err) {
      this.ui.error(errorText(err));
    } finally {
      this.busy.set(false);
    }
  }
}
