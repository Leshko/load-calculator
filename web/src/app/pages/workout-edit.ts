import { Component, inject, input, type OnInit, signal } from '@angular/core';
import { Location } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Api, errorText } from '../core/api';
import { toLocalInput, uid } from '../core/format';
import type { EditExercise, Exercise, WorkoutInput } from '../core/models';
import { Ui } from '../core/ui';
import { Units } from '../core/units';
import { ExercisePicker } from '../shared/exercise-picker';
import { Icon } from '../shared/icon';
import { PhotoPicker } from '../shared/photo-picker';
import { WorkoutEditor } from '../shared/workout-editor';

/** Change a workout that is already saved: fix a number, add a forgotten set, rename it. */
@Component({
  selector: 'app-workout-edit',
  imports: [FormsModule, WorkoutEditor, ExercisePicker, PhotoPicker, Icon],
  template: `
    <div class="page">
      <div class="topbar">
        <button class="iconbtn" (click)="location.back()" aria-label="Cancel"><app-icon name="x" /></button>
        <h1>Edit workout</h1>
        <button class="btn primary sm" [disabled]="busy() || loading()" (click)="save()">Save</button>
      </div>
      @if (loading()) {
        <div class="spinner"></div>
      } @else {
        <label class="field"><span class="label">Title</span><input type="text" [(ngModel)]="title" maxlength="120" /></label>
        <label class="field"><span class="label">Description</span><textarea [(ngModel)]="description" maxlength="5000"></textarea></label>
        <div class="hrow">
          <label class="field grow"><span class="label">Started</span><input type="datetime-local" [(ngModel)]="startedAt" /></label>
          <label class="field" style="width: 120px"><span class="label">Minutes</span><input type="number" inputmode="numeric" min="1" [(ngModel)]="durationMin" /></label>
        </div>
        <div class="field"><span class="label">Photos</span><app-photo-picker [(urls)]="photos" /></div>
        <div class="card hrow mb">
          <app-icon [name]="isPublic() ? 'globe' : 'lock'" class="gold" />
          <div class="grow bold">{{ isPublic() ? 'Visible to followers' : 'Only you' }}</div>
          <button class="switch" [class.on]="isPublic()" (click)="isPublic.set(!isPublic())" role="switch" [attr.aria-checked]="isPublic()" aria-label="Visible to followers"></button>
        </div>

        <app-workout-editor [exercises]="exercises" mode="log" [rev]="rev()" (changed)="rev.set(rev() + 1)" (replace)="replacing.set($event); picking.set(true)" />
        <button class="btn block" style="color: var(--gold)" (click)="replacing.set(null); picking.set(true)"><app-icon name="plus" /> Add exercise</button>
      }
    </div>
    @if (picking()) {
      <app-exercise-picker [multiple]="!replacing()" (picked)="picked($event)" (closed)="picking.set(false)" />
    }
  `,
})
export class WorkoutEdit implements OnInit {
  private readonly api = inject(Api);
  private readonly units = inject(Units);
  private readonly ui = inject(Ui);
  private readonly router = inject(Router);
  protected readonly location = inject(Location);

  readonly id = input.required<string>();
  protected readonly title = signal('');
  protected readonly description = signal('');
  protected readonly startedAt = signal('');
  protected readonly durationMin = signal(1);
  protected readonly photos = signal<string[]>([]);
  protected readonly isPublic = signal(true);
  protected exercises: EditExercise[] = [];
  private routineId: number | null = null;
  protected readonly rev = signal(0);
  protected readonly loading = signal(true);
  protected readonly busy = signal(false);
  protected readonly picking = signal(false);
  protected readonly replacing = signal<EditExercise | null>(null);

  async ngOnInit(): Promise<void> {
    try {
      const w = await this.api.workout(Number(this.id()));
      this.title.set(w.title);
      this.description.set(w.description);
      this.startedAt.set(toLocalInput(w.startedAt));
      this.durationMin.set(Math.max(1, Math.round(w.durationSec / 60)));
      this.photos.set(w.photoUrls);
      this.isPublic.set(w.visibility === 'public');
      this.routineId = w.routineId;
      this.exercises = w.exercises.map((e) => this.units.toEditExercise(e, true));
    } catch (err) {
      this.ui.error(errorText(err));
      this.location.back();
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
          sets: [this.units.blankSet()],
        });
      }
    }
    this.rev.update((n) => n + 1);
  }

  protected async save(): Promise<void> {
    const started = new Date(this.startedAt()).getTime();
    if (!started) {
      this.ui.toast('Choose when the workout started');
      return;
    }
    const durationSec = Math.max(60, Math.round(Number(this.durationMin()) || 1) * 60);
    const body: WorkoutInput = {
      title: this.title().trim() || 'Workout',
      description: this.description().trim(),
      startedAt: started,
      endedAt: started + durationSec * 1000,
      durationSec,
      visibility: this.isPublic() ? 'public' : 'private',
      routineId: this.routineId,
      photoUrls: this.photos(),
      exercises: this.exercises.map((e) => ({
        exerciseId: e.exerciseId,
        notes: e.notes,
        supersetId: e.supersetId,
        // Rows left blank are dropped rather than saved as empty sets.
        sets: e.sets.filter((s) => this.units.hasValues(s, e.type)).map((s) => this.units.fromEditSet(s, e.type)),
      })),
    };
    this.busy.set(true);
    try {
      await this.api.updateWorkout(Number(this.id()), body);
      this.ui.toast('Workout updated');
      await this.router.navigate(['/workouts', this.id()], { replaceUrl: true });
    } catch (err) {
      this.ui.error(errorText(err));
    } finally {
      this.busy.set(false);
    }
  }
}
