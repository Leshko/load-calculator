import { Component, computed, inject, type OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { ActiveWorkout } from '../core/active';
import { Api, errorText } from '../core/api';
import { fmtLength, toLocalInput } from '../core/format';
import type { RoutineInput, WorkoutInput } from '../core/models';
import { Store } from '../core/store';
import { Ui } from '../core/ui';
import { Units } from '../core/units';
import { Icon } from '../shared/icon';
import { PhotoPicker } from '../shared/photo-picker';

/** Last step of a workout: name it, add a note and photos, choose who sees it, save. */
@Component({
  selector: 'app-finish',
  imports: [FormsModule, Icon, PhotoPicker],
  template: `
    <div class="page bare">
      <div class="topbar">
        <button class="iconbtn" (click)="back()" aria-label="Back to workout"><app-icon name="left" /></button>
        <h1>Save workout</h1>
        <button class="btn primary sm" [disabled]="busy()" (click)="save()">Save</button>
      </div>

      <label class="field">
        <span class="label">Title</span>
        <input type="text" [(ngModel)]="title" maxlength="120" />
      </label>

      <div class="card mb">
        <div class="stats">
          <div class="stat"><div class="k">Duration</div><div class="v">{{ length(durationMin() * 60) }}</div></div>
          <div class="stat"><div class="k">Volume</div><div class="v">{{ summary().volume }}</div></div>
          <div class="stat"><div class="k">Sets</div><div class="v">{{ summary().sets }}</div></div>
        </div>
      </div>

      <div class="hrow">
        <label class="field grow">
          <span class="label">Started</span>
          <input type="datetime-local" [(ngModel)]="startedAt" />
        </label>
        <label class="field" style="width: 120px">
          <span class="label">Minutes</span>
          <input type="number" inputmode="numeric" min="1" [(ngModel)]="durationMin" />
        </label>
      </div>

      <label class="field">
        <span class="label">Description</span>
        <textarea [(ngModel)]="description" maxlength="5000" placeholder="How did it go? Leave a note."></textarea>
      </label>

      <div class="field">
        <span class="label">Photos</span>
        <app-photo-picker [(urls)]="photos" />
      </div>

      <div class="card hrow">
        <app-icon [name]="isPublic() ? 'globe' : 'lock'" class="gold" />
        <div class="grow">
          <div class="bold">{{ isPublic() ? 'Visible to followers' : 'Only you' }}</div>
          <div class="small muted">{{ isPublic() ? 'Shows up in your followers\\' feeds.' : 'Private. Nobody else can see this workout.' }}</div>
        </div>
        <button class="switch" [class.on]="isPublic()" (click)="isPublic.set(!isPublic())" role="switch" [attr.aria-checked]="isPublic()" aria-label="Visible to followers"></button>
      </div>

      <button class="btn primary block mt-lg" [disabled]="busy()" (click)="save()">{{ busy() ? 'Saving…' : 'Save workout' }}</button>
    </div>
  `,
})
export class FinishPage implements OnInit {
  private readonly active = inject(ActiveWorkout);
  private readonly api = inject(Api);
  private readonly store = inject(Store);
  private readonly units = inject(Units);
  private readonly ui = inject(Ui);
  private readonly router = inject(Router);
  protected readonly length = fmtLength;

  protected readonly title = signal('');
  protected readonly description = signal('');
  protected readonly startedAt = signal('');
  protected readonly durationMin = signal(1);
  protected readonly photos = signal<string[]>([]);
  protected readonly isPublic = signal(localStorage.getItem('load.lastVisibility') !== 'private');
  protected readonly busy = signal(false);

  /** Only the sets that were ticked off, in server units. */
  private readonly exercises = computed(() =>
    (this.active.state()?.exercises ?? [])
      .map((e) => ({
        source: e,
        exerciseId: e.exerciseId,
        notes: e.notes,
        supersetId: e.supersetId,
        sets: e.sets.filter((s) => s.done).map((s) => this.units.fromEditSet(s, e.type)),
      }))
      .filter((e) => e.sets.length),
  );

  protected readonly summary = computed(() => {
    let volume = 0;
    let sets = 0;
    for (const e of this.exercises()) {
      for (const s of e.sets) {
        sets++;
        if (s.type !== 'warmup') volume += (s.weightKg ?? 0) * (s.reps ?? 0);
      }
    }
    return { volume: this.units.volume(volume), sets };
  });

  ngOnInit(): void {
    const s = this.active.state();
    if (!s || !this.exercises().length) {
      void this.router.navigateByUrl(s ? '/active' : '/workout', { replaceUrl: true });
      return;
    }
    this.title.set(s.title);
    this.startedAt.set(toLocalInput(s.startedAt));
    this.durationMin.set(Math.max(1, Math.round((Date.now() - s.startedAt) / 60_000)));
  }

  protected back(): void {
    void this.router.navigateByUrl('/active');
  }

  protected async save(): Promise<void> {
    const s = this.active.state();
    if (!s) return;
    const started = new Date(this.startedAt()).getTime() || s.startedAt;
    const durationSec = Math.max(60, Math.round(Number(this.durationMin()) || 1) * 60);
    const input: WorkoutInput = {
      clientId: s.clientId,
      title: this.title().trim() || s.title,
      description: this.description().trim(),
      startedAt: started,
      endedAt: started + durationSec * 1000,
      durationSec,
      visibility: this.isPublic() ? 'public' : 'private',
      routineId: s.routineId,
      photoUrls: this.photos(),
      exercises: this.exercises().map(({ source: _source, ...rest }) => rest),
    };
    this.busy.set(true);
    try {
      const { workout, queued } = await this.active.save(input);
      localStorage.setItem('load.lastVisibility', input.visibility);
      const routineUpdate = this.routineUpdate(s.routineId);
      this.active.discard();
      if (queued || !workout) {
        this.ui.toast('No signal. Saved on this phone; it uploads when you are back online.');
        await this.router.navigateByUrl('/workout', { replaceUrl: true });
        return;
      }
      await this.router.navigate(['/workouts', workout.id], { replaceUrl: true, queryParams: { done: 1 } });
      if (routineUpdate) await this.offerRoutineUpdate(routineUpdate.id, routineUpdate.title, routineUpdate.body);
      void this.store.loadExercises();
    } catch (err) {
      this.ui.error(errorText(err));
    } finally {
      this.busy.set(false);
    }
  }

  /** If today's workout differs from the routine it came from, the routine as it would be after an update. */
  private routineUpdate(routineId: number | null): { id: number; title: string; body: RoutineInput } | null {
    const routine = this.store.routines().find((r) => r.id === routineId);
    if (!routine) return null;
    const restByExercise = new Map(routine.exercises.map((e) => [e.exerciseId, e.restSec]));
    const body: RoutineInput = {
      title: routine.title,
      notes: routine.notes,
      folderId: routine.folderId,
      exercises: this.exercises().map((e) => ({
        exerciseId: e.exerciseId,
        notes: routine.exercises.find((r) => r.exerciseId === e.exerciseId)?.notes ?? '',
        supersetId: e.supersetId,
        restSec: e.source.restSec ?? restByExercise.get(e.exerciseId) ?? null,
        sets: e.sets.map(({ rpe: _rpe, ...set }) => set),
      })),
    };
    const shape = (list: { exerciseId: number; sets: { type: string; weightKg: number | null; reps: number | null }[] }[]) =>
      JSON.stringify(list.map((e) => [e.exerciseId, e.sets.map((s) => [s.type, Math.round((s.weightKg ?? 0) * 100), s.reps ?? 0])]));
    return shape(body.exercises) === shape(routine.exercises) ? null : { id: routine.id, title: routine.title, body };
  }

  private async offerRoutineUpdate(id: number, title: string, body: RoutineInput): Promise<void> {
    const ok = await this.ui.confirm(
      `Update "${title}"?`,
      'This workout was different from the routine. Update the routine with the exercises, sets and numbers you just did?',
      'Update routine',
    );
    if (!ok) return;
    try {
      await this.api.updateRoutine(id, body);
      await this.store.loadRoutines();
      this.ui.toast('Routine updated');
    } catch (err) {
      this.ui.error(errorText(err));
    }
  }
}
