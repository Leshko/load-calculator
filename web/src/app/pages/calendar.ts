import { Component, computed, inject, signal } from '@angular/core';
import { Location } from '@angular/common';
import { RouterLink } from '@angular/router';
import { Api } from '../core/api';
import { byDay, weekStreak } from '../core/activity';
import { dayKey, fmtLength } from '../core/format';
import type { Activity } from '../core/models';
import { Icon } from '../shared/icon';

/** A month at a time, with the days you trained filled in. Tap a day to see its workouts. */
@Component({
  selector: 'app-calendar',
  imports: [RouterLink, Icon],
  template: `
    <div class="page">
      <div class="topbar">
        <button class="iconbtn" (click)="location.back()" aria-label="Back"><app-icon name="left" /></button>
        <h1>Calendar</h1>
      </div>

      <div class="stats mb" style="padding: 0 4px">
        <div class="stat"><div class="k">Week streak</div><div class="v hrow" style="gap: 4px"><app-icon name="flame" [size]="16" class="gold" />{{ streak() }}</div></div>
        <div class="stat"><div class="k">This month</div><div class="v">{{ monthCount() }}</div></div>
        <div class="stat"><div class="k">This year</div><div class="v">{{ yearCount() }}</div></div>
      </div>

      <div class="card">
        <div class="hrow mb">
          <button class="iconbtn" (click)="shift(-1)" aria-label="Previous month"><app-icon name="left" /></button>
          <div class="grow center bold">{{ monthLabel() }}</div>
          <button class="iconbtn" (click)="shift(1)" aria-label="Next month"><app-icon name="right" /></button>
        </div>
        <div class="cal">
          @for (d of ['M', 'T', 'W', 'T', 'F', 'S', 'S']; track $index) {
            <div class="dow">{{ d }}</div>
          }
          @for (cell of cells(); track $index) {
            @if (cell) {
              <button class="day" [class.on]="cell.count > 0" [class.today]="cell.key === today" [disabled]="!cell.count" (click)="selected.set(cell.key)" [attr.aria-label]="cell.day + (cell.count ? ', ' + cell.count + ' workouts' : '')">
                {{ cell.day }}
              </button>
            } @else {
              <div></div>
            }
          }
        </div>
      </div>

      @if (selectedWorkouts().length) {
        <div class="section-title">{{ selectedLabel() }}</div>
        <div class="list">
          @for (w of selectedWorkouts(); track w.id) {
            <a class="item" [routerLink]="['/workouts', w.id]">
              <div class="grow"><div class="title ellipsis">{{ w.title }}</div><div class="sub">{{ length(w.durationSec) }} · {{ w.setCount }} sets</div></div>
              <app-icon name="right" class="muted" />
            </a>
          }
        </div>
      }
    </div>
  `,
})
export class CalendarPage {
  private readonly api = inject(Api);
  protected readonly location = inject(Location);
  protected readonly length = fmtLength;
  protected readonly today = dayKey(Date.now());

  protected readonly activity = signal<Activity[]>([]);
  protected readonly month = signal(new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  protected readonly selected = signal<string | null>(null);

  private readonly days = computed(() => byDay(this.activity()));
  protected readonly streak = computed(() => weekStreak(this.activity()));
  protected readonly monthLabel = computed(() => this.month().toLocaleDateString(undefined, { month: 'long', year: 'numeric' }));
  protected readonly monthCount = computed(() => {
    const now = new Date();
    return this.activity().filter((a) => new Date(a.startedAt).getMonth() === now.getMonth() && new Date(a.startedAt).getFullYear() === now.getFullYear()).length;
  });
  protected readonly yearCount = computed(() => this.activity().filter((a) => new Date(a.startedAt).getFullYear() === new Date().getFullYear()).length);

  /** The month as a grid starting on Monday; blanks before the 1st. */
  protected readonly cells = computed(() => {
    const first = this.month();
    const blanks = (first.getDay() + 6) % 7;
    const count = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
    const cells: ({ day: number; key: string; count: number } | null)[] = Array(blanks).fill(null);
    for (let day = 1; day <= count; day++) {
      const key = dayKey(new Date(first.getFullYear(), first.getMonth(), day).getTime());
      cells.push({ day, key, count: this.days().get(key)?.length ?? 0 });
    }
    return cells;
  });

  protected readonly selectedWorkouts = computed(() => (this.selected() ? (this.days().get(this.selected()!) ?? []) : []));
  protected readonly selectedLabel = computed(() => {
    const key = this.selected();
    if (!key) return '';
    const [y, m, d] = key.split('-').map(Number);
    return new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
  });

  constructor() {
    this.api.activity().then((a) => this.activity.set(a)).catch(() => undefined);
  }

  protected shift(by: number): void {
    const m = this.month();
    this.month.set(new Date(m.getFullYear(), m.getMonth() + by, 1));
    this.selected.set(null);
  }
}
