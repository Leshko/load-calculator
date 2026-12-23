import { Component, computed, inject, input, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../core/auth';
import { fmtLength } from '../core/format';
import { type EditExercise, type EditSet, fieldsFor, SET_TYPES, type SetType } from '../core/models';
import { Ui } from '../core/ui';
import { Units } from '../core/units';
import { Icon } from './icon';

const REST_CHOICES = [0, 30, 45, 60, 90, 120, 150, 180, 240, 300];
const SUPERSET_LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

/**
 * The list of exercises with their sets, used in three places:
 *  - live:    the workout in progress (previous numbers, tick boxes, rest timer)
 *  - log:     editing a workout that is already saved
 *  - routine: planning a routine (target numbers, rest per exercise)
 * It changes the exercises it is given in place and says so through (changed).
 */
@Component({
  selector: 'app-workout-editor',
  imports: [FormsModule, RouterLink, Icon],
  template: `
    @for (ex of list(); track ex.key; let i = $index) {
      <div class="ex" [class.super]="ex.supersetId !== null">
        @if (ex.supersetId !== null) {
          <div class="tiny bold" style="color: var(--blue); padding: 0 4px 4px">SUPERSET {{ letter(ex.supersetId) }}</div>
        }
        <div class="ex-head">
          <a class="name ellipsis" [routerLink]="['/exercises', ex.exerciseId]">{{ ex.name }}</a>
          <button class="iconbtn" (click)="menu(ex, i)" [attr.aria-label]="'Options for ' + ex.name"><app-icon name="more" /></button>
        </div>
        <input
          class="ex-notes"
          type="text"
          placeholder="Add notes here…"
          [ngModel]="ex.notes"
          (ngModelChange)="ex.notes = $event; changed.emit()"
          maxlength="2000"
        />
        @if (mode() !== 'log') {
          <button class="ex-rest" (click)="pickRest(ex)">
            <app-icon name="timer" [size]="16" /> Rest timer: {{ restLabel(ex) }}
          </button>
        }

        <div class="sets">
          <div class="set-row head">
            <div class="c-set">Set</div>
            @if (mode() === 'live') {
              <div class="c-prev">Previous</div>
            }
            @for (f of fields(ex); track f) {
              <div class="c-in" [class.wide]="mode() !== 'live'">{{ fieldLabel(ex, f) }}</div>
            }
            @if (mode() === 'live') {
              <div class="c-check"><app-icon name="check" [size]="16" /></div>
            }
          </div>

          @for (set of ex.sets; track $index; let si = $index) {
            <div class="set-row" [class.done]="mode() === 'live' && set.done">
              <div class="c-set">
                <button class="set-badge" [class]="set.type" (click)="setMenu(ex, si)" [attr.aria-label]="'Set ' + (si + 1) + ' options'">
                  {{ badge(ex, si) }}
                </button>
              </div>
              @if (mode() === 'live') {
                <div class="c-prev">
                  <button class="prev-btn" (click)="usePrevious(ex, si)" [disabled]="!previousText(ex, si)">
                    {{ previousText(ex, si) || '—' }}
                  </button>
                </div>
              }
              @for (f of fields(ex); track f) {
                <div class="c-in" [class.wide]="mode() !== 'live'">
                  <input
                    type="text"
                    [attr.inputmode]="f === 'duration' ? 'text' : f === 'reps' ? 'numeric' : 'decimal'"
                    [attr.aria-label]="fieldLabel(ex, f) + ', set ' + (si + 1)"
                    [placeholder]="placeholder(ex, si, f)"
                    [ngModel]="set[f]"
                    (ngModelChange)="set[f] = $event; changed.emit()"
                    (focus)="select($event)"
                    autocomplete="off"
                  />
                </div>
              }
              @if (mode() === 'live') {
                <div class="c-check">
                  <button class="check-btn" (click)="toggleDone(ex, si)" [attr.aria-label]="set.done ? 'Mark set not done' : 'Mark set done'" [attr.aria-pressed]="set.done">
                    <app-icon name="check" [size]="18" />
                  </button>
                </div>
              }
            </div>
            @if (set.rpe && mode() !== 'routine') {
              <div class="tiny muted" style="padding: 0 0 2px 46px">RPE {{ set.rpe }}</div>
            }
          }
        </div>
        <button class="add-set" (click)="addSet(ex)">+ Add set</button>
      </div>
    }
  `,
})
export class WorkoutEditor {
  private readonly ui = inject(Ui);
  private readonly units = inject(Units);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  readonly exercises = input.required<EditExercise[]>();
  readonly mode = input<'live' | 'log' | 'routine'>('live');
  /** Bump this when the exercises change from outside, so the list redraws. */
  readonly rev = input(0);
  readonly changed = output<void>();
  /** A set was ticked off (live mode): time to rest. */
  readonly setDone = output<EditExercise>();
  /** The user asked to swap this exercise for another. */
  readonly replace = output<EditExercise>();

  protected readonly list = computed(() => {
    this.rev();
    return this.exercises();
  });

  protected fields(ex: EditExercise) {
    return fieldsFor(ex.type);
  }

  protected fieldLabel(ex: EditExercise, f: string): string {
    switch (f) {
      case 'weight': {
        const sign = ex.type === 'weighted_bodyweight' ? '+' : ex.type === 'assisted_bodyweight' ? '−' : '';
        return sign + this.units.weightUnit();
      }
      case 'reps':
        return 'Reps';
      case 'distance':
        return this.units.distanceUnit();
      default:
        return 'Time';
    }
  }

  protected letter(id: number | null): string {
    return id === null ? '' : (SUPERSET_LETTERS[id % 26] ?? '');
  }

  /** Normal sets are numbered 1, 2, 3; the others show W, F or D. */
  protected badge(ex: EditExercise, index: number): string {
    const set = ex.sets[index];
    if (set.type !== 'normal') return SET_TYPES[set.type].short;
    return String(ex.sets.slice(0, index + 1).filter((s) => s.type === 'normal').length);
  }

  protected restLabel(ex: EditExercise): string {
    const sec = ex.restSec ?? this.auth.user()?.defaultRestSec ?? 0;
    return sec > 0 ? fmtLength(sec) : 'Off';
  }

  protected previousText(ex: EditExercise, index: number): string {
    const prev = ex.previous?.sets[index];
    return prev ? this.units.describe(prev, ex.type) : '';
  }

  protected placeholder(ex: EditExercise, index: number, field: 'weight' | 'reps' | 'distance' | 'duration'): string {
    const prev = this.mode() === 'live' ? ex.previous?.sets[index] : undefined;
    if (prev) {
      const text = this.units.toEditSet(prev)[field];
      if (text) return text;
    }
    return field === 'duration' ? '0:00' : '';
  }

  protected select(event: FocusEvent): void {
    (event.target as HTMLInputElement).select();
  }

  /** Copies last time's numbers into this set. */
  protected usePrevious(ex: EditExercise, index: number): void {
    const prev = ex.previous?.sets[index];
    if (!prev) return;
    const filled = this.units.toEditSet(prev);
    const set = ex.sets[index];
    set.weight = filled.weight;
    set.reps = filled.reps;
    set.distance = filled.distance;
    set.duration = filled.duration;
    this.changed.emit();
  }

  protected toggleDone(ex: EditExercise, index: number): void {
    const set = ex.sets[index];
    if (set.done) {
      set.done = false;
      this.changed.emit();
      return;
    }
    // Empty boxes take last time's numbers, so repeating a set is one tap.
    const prev = ex.previous?.sets[index];
    if (prev) {
      const filled = this.units.toEditSet(prev);
      for (const f of fieldsFor(ex.type)) if (!set[f].trim()) set[f] = filled[f];
    }
    if (!this.units.hasValues(set, ex.type)) {
      this.ui.toast('Fill in the set first');
      this.changed.emit();
      return;
    }
    set.done = true;
    this.changed.emit();
    this.setDone.emit(ex);
  }

  protected addSet(ex: EditExercise): void {
    const last = ex.sets[ex.sets.length - 1];
    const set: EditSet = this.units.blankSet();
    // A new set starts from the one above it; planned routines and logs carry the numbers over too.
    if (last && this.mode() !== 'live') {
      set.weight = last.weight;
      set.reps = last.reps;
      set.distance = last.distance;
      set.duration = last.duration;
    }
    ex.sets.push(set);
    this.changed.emit();
  }

  protected async setMenu(ex: EditExercise, index: number): Promise<void> {
    const set = ex.sets[index];
    const choice = await this.ui.sheet(`Set ${index + 1}`, [
      ...(Object.keys(SET_TYPES) as SetType[]).map((t) => ({
        key: `type:${t}`,
        label: SET_TYPES[t].label + (set.type === t ? '  ✓' : ''),
      })),
      ...(this.mode() !== 'routine' ? [{ key: 'rpe', label: set.rpe ? `Effort (RPE ${set.rpe})` : 'Rate effort (RPE)' }] : []),
      { key: 'remove', label: 'Remove set', icon: 'trash', danger: true },
    ]);
    if (!choice) return;
    if (choice === 'remove') {
      ex.sets.splice(index, 1);
    } else if (choice === 'rpe') {
      const rpe = await this.ui.sheet('How hard was it? (RPE)', [
        { key: '0', label: 'No rating' },
        ...[6, 7, 7.5, 8, 8.5, 9, 9.5, 10].map((n) => ({ key: String(n), label: String(n) })),
      ]);
      if (rpe === null) return;
      set.rpe = Number(rpe) || null;
    } else {
      set.type = choice.slice(5) as SetType;
    }
    this.changed.emit();
  }

  protected async pickRest(ex: EditExercise): Promise<void> {
    const fallback = this.auth.user()?.defaultRestSec ?? 0;
    const choice = await this.ui.sheet(`Rest after each set of ${ex.name}`, [
      { key: 'default', label: `Use my default (${fallback > 0 ? fmtLength(fallback) : 'off'})` },
      ...REST_CHOICES.map((s) => ({ key: String(s), label: s === 0 ? 'Off' : fmtLength(s) })),
    ]);
    if (choice === null) return;
    ex.restSec = choice === 'default' ? null : Number(choice);
    this.changed.emit();
  }

  protected async menu(ex: EditExercise, index: number): Promise<void> {
    const list = this.exercises();
    const choice = await this.ui.sheet(ex.name, [
      ...(index > 0 ? [{ key: 'up', label: 'Move up', icon: 'up' }] : []),
      ...(index < list.length - 1 ? [{ key: 'down', label: 'Move down', icon: 'down' }] : []),
      { key: 'replace', label: 'Replace exercise', icon: 'swap' },
      ex.supersetId === null
        ? { key: 'superset', label: 'Add to superset', icon: 'link' }
        : { key: 'unsuperset', label: 'Remove from superset', icon: 'link' },
      ...(ex.equipment === 'barbell' ? [{ key: 'plates', label: 'Plate calculator', icon: 'calculator' }] : []),
      { key: 'remove', label: 'Remove exercise', icon: 'trash', danger: true },
    ]);
    if (!choice) return;
    switch (choice) {
      case 'up':
        [list[index - 1], list[index]] = [list[index], list[index - 1]];
        break;
      case 'down':
        [list[index + 1], list[index]] = [list[index], list[index + 1]];
        break;
      case 'replace':
        this.replace.emit(ex);
        return;
      case 'superset':
        await this.superset(ex);
        return;
      case 'unsuperset': {
        const id = ex.supersetId;
        ex.supersetId = null;
        // A superset of one is not a superset.
        const rest = list.filter((e) => e.supersetId === id);
        if (rest.length === 1) rest[0].supersetId = null;
        break;
      }
      case 'plates': {
        const weights = ex.sets.map((s) => s.weight).filter((w) => w.trim());
        void this.router.navigate(['/plates'], { queryParams: { target: weights[weights.length - 1] ?? '' } });
        return;
      }
      case 'remove':
        list.splice(index, 1);
        break;
    }
    this.changed.emit();
  }

  private async superset(ex: EditExercise): Promise<void> {
    const others = this.exercises().filter((e) => e !== ex);
    if (!others.length) {
      this.ui.toast('Add another exercise first');
      return;
    }
    const choice = await this.ui.sheet(
      `Superset ${ex.name} with…`,
      others.map((e) => ({
        key: e.key,
        label: e.supersetId !== null ? `${e.name} (superset ${this.letter(e.supersetId)})` : e.name,
      })),
    );
    const partner = others.find((e) => e.key === choice);
    if (!partner) return;
    if (partner.supersetId === null) {
      const used = new Set(this.exercises().map((e) => e.supersetId));
      let id = 0;
      while (used.has(id)) id++;
      partner.supersetId = id;
    }
    ex.supersetId = partner.supersetId;
    this.changed.emit();
  }
}
