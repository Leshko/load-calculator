import { Component, computed, inject, input, type OnInit, signal } from '@angular/core';
import { Location } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { ActiveWorkout } from '../core/active';
import { Api, errorText } from '../core/api';
import { AuthService } from '../core/auth';
import { fmtLength } from '../core/format';
import { MUSCLES, type Routine, SET_TYPES } from '../core/models';
import { Store } from '../core/store';
import { Ui } from '../core/ui';
import { Units } from '../core/units';
import { Avatar } from '../shared/avatar';
import { Icon } from '../shared/icon';

/** One routine: what is in it, start it, share it, or (somebody else's) save a copy. */
@Component({
  selector: 'app-routine-view',
  imports: [RouterLink, Icon, Avatar],
  template: `
    <div class="page">
      <div class="topbar">
        <button class="iconbtn" (click)="location.back()" aria-label="Back"><app-icon name="left" /></button>
        <h1>Routine</h1>
        @if (routine()) {
          <button class="iconbtn" (click)="share()" aria-label="Share routine"><app-icon name="share" /></button>
          @if (mine()) {
            <button class="iconbtn" (click)="menu()" aria-label="Routine options"><app-icon name="more" /></button>
          }
        }
      </div>

      @if (routine(); as r) {
        <h2 style="font-size: 24px; font-weight: 900">{{ r.title }}</h2>
        @if (!mine() && r.owner; as o) {
          <a class="hrow mt" [routerLink]="['/users', o.id]">
            <app-avatar [name]="o.name" [url]="o.avatarUrl" [size]="28" />
            <span class="muted">Created by <b style="color: var(--text)">{{ o.name }}</b></span>
          </a>
        }
        @if (r.notes) {
          <p class="muted mt pre">{{ r.notes }}</p>
        }
        <div class="hrow mt">
          <button class="btn primary grow" (click)="start()">Start routine</button>
          @if (mine()) {
            <a class="btn" [routerLink]="['/routines', r.id, 'edit']"><app-icon name="edit" [size]="18" /> Edit</a>
          } @else {
            <button class="btn" [disabled]="busy()" (click)="saveCopy()"><app-icon name="download" [size]="18" /> Save</button>
          }
        </div>

        <div class="section-title">{{ r.exercises.length }} {{ r.exercises.length === 1 ? 'exercise' : 'exercises' }}</div>
        @for (e of r.exercises; track $index) {
          <div class="ex" [class.super]="e.supersetId !== null">
            <a class="ex-head" [routerLink]="['/exercises', e.exerciseId]">
              <span class="name">{{ e.name }}</span>
            </a>
            <div class="small muted" style="padding: 2px 4px 6px">
              {{ muscle(e.primaryMuscle) }}{{ e.restSec ? ' · Rest ' + length(e.restSec) : '' }}{{ e.supersetId !== null ? ' · Superset' : '' }}
            </div>
            @if (e.notes) {
              <p class="small" style="padding: 0 4px 6px">{{ e.notes }}</p>
            }
            @for (s of e.sets; track $index) {
              <div class="hrow" style="padding: 4px">
                <span class="set-badge" [class]="s.type" style="display: flex; align-items: center; justify-content: center; width: 28px; height: 28px">{{ badge(e.sets, $index) }}</span>
                <span>{{ units.describe(s, e.type) }}</span>
              </div>
            }
          </div>
        }
      } @else if (missing()) {
        <div class="empty"><b>Routine not found</b>It may have been deleted.</div>
      } @else {
        <div class="spinner"></div>
      }
    </div>
  `,
})
export class RoutineView implements OnInit {
  private readonly api = inject(Api);
  private readonly auth = inject(AuthService);
  private readonly active = inject(ActiveWorkout);
  private readonly store = inject(Store);
  private readonly ui = inject(Ui);
  private readonly router = inject(Router);
  protected readonly units = inject(Units);
  protected readonly location = inject(Location);
  protected readonly length = fmtLength;

  readonly id = input.required<string>();
  protected readonly routine = signal<Routine | null>(null);
  protected readonly missing = signal(false);
  protected readonly busy = signal(false);
  protected readonly mine = computed(() => this.routine()?.userId === this.auth.user()?.id);

  async ngOnInit(): Promise<void> {
    // Show the copy on the phone at once (works offline), then the fresh one.
    this.routine.set(this.store.routines().find((r) => r.id === Number(this.id())) ?? null);
    try {
      this.routine.set(await this.api.routine(Number(this.id())));
    } catch {
      if (!this.routine()) this.missing.set(true);
    }
  }

  protected muscle(key: string): string {
    return MUSCLES[key] ?? key;
  }

  protected badge(sets: { type: keyof typeof SET_TYPES }[], index: number): string {
    const set = sets[index];
    if (set.type !== 'normal') return SET_TYPES[set.type].short;
    return String(sets.slice(0, index + 1).filter((s) => s.type === 'normal').length);
  }

  protected share(): void {
    void this.ui.share(this.routine()!.title, `/routines/${this.id()}`);
  }

  protected async start(): Promise<void> {
    if (this.active.running()) {
      const ok = await this.ui.confirm('Replace the workout in progress?', 'The workout you have open will be discarded.', 'Discard and start', true);
      if (!ok) return;
    }
    this.active.startRoutine(this.routine()!, this.mine());
    void this.router.navigateByUrl('/active');
  }

  protected async saveCopy(): Promise<void> {
    this.busy.set(true);
    try {
      const copy = await this.api.copyRoutine(Number(this.id()));
      await this.store.refresh();
      this.ui.toast('Saved to your routines');
      await this.router.navigate(['/routines', copy.id], { replaceUrl: true });
    } catch (err) {
      this.ui.error(errorText(err));
    } finally {
      this.busy.set(false);
    }
  }

  protected async menu(): Promise<void> {
    const choice = await this.ui.sheet(this.routine()!.title, [
      { key: 'copy', label: 'Duplicate', icon: 'copy' },
      { key: 'delete', label: 'Delete routine', icon: 'trash', danger: true },
    ]);
    try {
      if (choice === 'copy') {
        await this.api.copyRoutine(Number(this.id()));
        await this.store.loadRoutines();
        this.ui.toast('Routine duplicated');
      } else if (choice === 'delete') {
        if (!(await this.ui.confirm('Delete this routine?', 'Workouts you already logged with it are kept.', 'Delete', true))) return;
        await this.api.deleteRoutine(Number(this.id()));
        await this.store.loadRoutines();
        await this.router.navigateByUrl('/workout', { replaceUrl: true });
      }
    } catch (err) {
      this.ui.error(errorText(err));
    }
  }
}
