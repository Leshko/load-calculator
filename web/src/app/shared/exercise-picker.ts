import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject, input, type OnInit, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { EQUIPMENT, type Exercise, MUSCLES } from '../core/models';
import { Store } from '../core/store';
import { ExerciseForm } from './exercise-form';
import { Icon } from './icon';

/** Full-screen list for choosing exercises: search, filter, pick one or several, or make a new one. */
@Component({
  selector: 'app-exercise-picker',
  imports: [FormsModule, Icon, ExerciseForm, NgTemplateOutlet],
  template: `
    <div class="fullscreen">
      <div class="page bare">
        @if (creating()) {
          <div class="topbar">
            <button class="iconbtn" (click)="creating.set(false)" aria-label="Back"><app-icon name="left" /></button>
            <h1>New exercise</h1>
          </div>
          <app-exercise-form [startName]="query()" (saved)="created($event)" />
        } @else {
          <div class="topbar">
            <button class="iconbtn" (click)="closed.emit()" [attr.aria-label]="browse() ? 'Back' : 'Close'"><app-icon [name]="browse() ? 'left' : 'x'" /></button>
            <h1>{{ browse() ? 'Exercises' : multiple() ? 'Add exercises' : 'Choose exercise' }}</h1>
            <button class="btn ghost" (click)="creating.set(true)">Create</button>
          </div>
          <div class="searchbox mb">
            <app-icon name="search" [size]="18" />
            <input type="search" placeholder="Search exercises" [(ngModel)]="query" autocomplete="off" />
          </div>
          <div class="hrow mb">
            <select [(ngModel)]="equipment" aria-label="Equipment">
              <option value="">All equipment</option>
              @for (e of equipmentList; track e[0]) {
                <option [value]="e[0]">{{ e[1] }}</option>
              }
            </select>
            <select [(ngModel)]="muscle" aria-label="Muscle">
              <option value="">All muscles</option>
              @for (m of muscles; track m[0]) {
                <option [value]="m[0]">{{ m[1] }}</option>
              }
            </select>
          </div>

          @if (recent().length) {
            <div class="section-title">Recent</div>
            <div class="list">
              @for (e of recent(); track e.id) {
                <ng-container *ngTemplateOutlet="row; context: { $implicit: e }" />
              }
            </div>
            <div class="section-title">All exercises</div>
          }
          @if (results().length) {
            <div class="list">
              @for (e of results(); track e.id) {
                <ng-container *ngTemplateOutlet="row; context: { $implicit: e }" />
              }
            </div>
          } @else {
            <div class="empty">
              <b>No exercise matches</b>
              <button class="btn mt" (click)="creating.set(true)">Create "{{ query() || 'new exercise' }}"</button>
            </div>
          }

          <ng-template #row let-e>
            <button class="item" (click)="tap(e)" [attr.aria-pressed]="selected().has(e.id)">
              <div class="grow">
                <div class="title">{{ e.name }}</div>
                <div class="sub">{{ muscleName(e.primaryMuscle) }}{{ e.custom ? ' · Custom' : '' }}{{ e.uses ? ' · ' + e.uses + '×' : '' }}</div>
              </div>
              @if (selected().has(e.id)) {
                <app-icon name="check" class="gold" />
              }
            </button>
          </ng-template>

          @if (multiple() && selected().size) {
            <div style="position: fixed; left: 0; right: 0; bottom: 0; padding: 12px 16px calc(env(safe-area-inset-bottom) + 12px); background: var(--bg); border-top: 1px solid var(--line); z-index: 5">
              <button class="btn primary block" style="max-width: 608px; margin: 0 auto" (click)="confirm()">
                Add {{ selected().size }} {{ selected().size === 1 ? 'exercise' : 'exercises' }}
              </button>
            </div>
            <div style="height: 80px"></div>
          }
        }
      </div>
    </div>
  `,
})
export class ExercisePicker implements OnInit {
  private readonly store = inject(Store);
  readonly multiple = input(true);
  /** Library mode: tapping an exercise opens it instead of choosing it. */
  readonly browse = input(false);
  readonly picked = output<Exercise[]>();
  readonly closed = output<void>();

  protected readonly equipmentList = Object.entries(EQUIPMENT);
  protected readonly muscles = Object.entries(MUSCLES);
  protected readonly query = signal('');
  protected readonly equipment = signal('');
  protected readonly muscle = signal('');
  protected readonly creating = signal(false);
  protected readonly selected = signal(new Map<number, Exercise>());

  ngOnInit(): void {
    void this.store.loadExercises();
  }

  protected readonly filtering = computed(() => !!(this.query().trim() || this.equipment() || this.muscle()));

  protected readonly results = computed(() => {
    const words = this.query().toLowerCase().split(/\s+/).filter(Boolean);
    const equipment = this.equipment();
    const muscle = this.muscle();
    return this.store.exercises().filter((e) => {
      if (equipment && e.equipment !== equipment) return false;
      if (muscle && e.primaryMuscle !== muscle && !e.secondaryMuscles.includes(muscle)) return false;
      const name = e.name.toLowerCase();
      return words.every((w) => name.includes(w));
    });
  });

  protected readonly recent = computed(() =>
    this.filtering()
      ? []
      : this.store
          .exercises()
          .filter((e) => e.lastUsedAt)
          .sort((a, b) => b.lastUsedAt! - a.lastUsedAt!)
          .slice(0, 8),
  );

  protected muscleName(key: string): string {
    return MUSCLES[key] ?? key;
  }

  protected tap(e: Exercise): void {
    if (!this.multiple()) {
      this.picked.emit([e]);
      return;
    }
    this.selected.update((old) => {
      const next = new Map(old);
      if (!next.delete(e.id)) next.set(e.id, e);
      return next;
    });
  }

  protected confirm(): void {
    this.picked.emit([...this.selected().values()]);
  }

  protected created(e: Exercise): void {
    this.creating.set(false);
    this.query.set('');
    this.tap(e);
  }
}
