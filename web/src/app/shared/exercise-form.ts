import { Component, inject, input, type OnInit, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api, errorText } from '../core/api';
import { EQUIPMENT, type Exercise, EXERCISE_TYPES, type ExerciseType, MUSCLES } from '../core/models';
import { Store } from '../core/store';
import { Ui } from '../core/ui';

/** Create or change one of the user's own exercises. */
@Component({
  selector: 'app-exercise-form',
  imports: [FormsModule],
  template: `
    <label class="field">
      <span class="label">Name</span>
      <input type="text" [(ngModel)]="name" maxlength="80" placeholder="e.g. Landmine Press" />
    </label>
    <label class="field">
      <span class="label">What you record</span>
      <select [(ngModel)]="type" [disabled]="!!exercise() && exercise()!.uses > 0">
        @for (t of types; track t[0]) {
          <option [value]="t[0]">{{ t[1] }}</option>
        }
      </select>
      @if (exercise() && exercise()!.uses > 0) {
        <div class="hint">This cannot change once the exercise has been logged.</div>
      }
    </label>
    <label class="field">
      <span class="label">Equipment</span>
      <select [(ngModel)]="equipment">
        @for (e of equipmentList; track e[0]) {
          <option [value]="e[0]">{{ e[1] }}</option>
        }
      </select>
    </label>
    <label class="field">
      <span class="label">Main muscle</span>
      <select [(ngModel)]="primaryMuscle">
        @for (m of muscles; track m[0]) {
          <option [value]="m[0]">{{ m[1] }}</option>
        }
      </select>
    </label>
    <div class="field">
      <span class="label">Other muscles</span>
      <div class="hrow wrap" style="gap: 6px">
        @for (m of muscles; track m[0]) {
          @if (m[0] !== primaryMuscle()) {
            <button type="button" class="chip" [class.gold]="secondary().includes(m[0])" (click)="toggle(m[0])">{{ m[1] }}</button>
          }
        }
      </div>
    </div>
    <label class="field">
      <span class="label">How to do it (optional)</span>
      <textarea [(ngModel)]="instructions" maxlength="4000" placeholder="Set-up, cues, anything worth remembering"></textarea>
    </label>
    <button class="btn primary block" [disabled]="busy() || !name().trim()" (click)="save()">
      {{ exercise() ? 'Save changes' : 'Create exercise' }}
    </button>
  `,
})
export class ExerciseForm implements OnInit {
  private readonly api = inject(Api);
  private readonly store = inject(Store);
  private readonly ui = inject(Ui);

  readonly exercise = input<Exercise | null>(null);
  readonly startName = input('');
  readonly saved = output<Exercise>();

  protected readonly types = Object.entries(EXERCISE_TYPES);
  protected readonly equipmentList = Object.entries(EQUIPMENT);
  protected readonly muscles = Object.entries(MUSCLES);
  protected readonly name = signal('');
  protected readonly type = signal<ExerciseType>('weight_reps');
  protected readonly equipment = signal('none');
  protected readonly primaryMuscle = signal('other');
  protected readonly secondary = signal<string[]>([]);
  protected readonly instructions = signal('');
  protected readonly busy = signal(false);

  ngOnInit(): void {
    const e = this.exercise();
    this.name.set(e?.name ?? this.startName());
    if (!e) return;
    this.type.set(e.type);
    this.equipment.set(e.equipment);
    this.primaryMuscle.set(e.primaryMuscle);
    this.secondary.set([...e.secondaryMuscles]);
    this.instructions.set(e.instructions);
  }

  protected toggle(muscle: string): void {
    this.secondary.update((list) => (list.includes(muscle) ? list.filter((m) => m !== muscle) : [...list, muscle]));
  }

  protected async save(): Promise<void> {
    this.busy.set(true);
    const body = {
      name: this.name().trim(),
      type: this.type(),
      equipment: this.equipment(),
      primaryMuscle: this.primaryMuscle(),
      secondaryMuscles: this.secondary().filter((m) => m !== this.primaryMuscle()),
      instructions: this.instructions(),
    };
    try {
      const existing = this.exercise();
      const result = existing ? await this.api.updateExercise(existing.id, body) : await this.api.createExercise(body);
      await this.store.loadExercises();
      this.saved.emit(result);
    } catch (err) {
      this.ui.error(errorText(err));
    } finally {
      this.busy.set(false);
    }
  }
}
