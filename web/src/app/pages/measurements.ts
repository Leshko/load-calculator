import { Component, computed, inject, type OnInit, signal } from '@angular/core';
import { Location } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Api, errorText } from '../core/api';
import { dayKey, fmtDate } from '../core/format';
import { BODY_PARTS, type Measurement } from '../core/models';
import { Ui } from '../core/ui';
import { Units } from '../core/units';
import { LineChart, type LinePoint } from '../shared/charts';
import { Icon } from '../shared/icon';
import { PhotoPicker } from '../shared/photo-picker';

function dateMs(date: string): number {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(y, m - 1, d).getTime();
}

/** Body weight, body fat, tape measurements and progress photos over time. Private to you. */
@Component({
  selector: 'app-measurements',
  imports: [FormsModule, Icon, LineChart, PhotoPicker],
  template: `
    <div class="page">
      <div class="topbar">
        <button class="iconbtn" (click)="editing() ? editing.set(null) : location.back()" aria-label="Back"><app-icon name="left" /></button>
        <h1>{{ editing() ? (editing()!.id ? 'Edit entry' : 'New entry') : 'Measures' }}</h1>
        @if (!editing()) {
          <button class="btn primary sm" (click)="add()"><app-icon name="plus" [size]="16" /> Add</button>
        }
      </div>

      @if (editing(); as e) {
        <label class="field"><span class="label">Date</span><input type="date" [(ngModel)]="form.date" /></label>
        <div class="hrow">
          <label class="field grow"><span class="label">Body weight ({{ units.weightUnit() }})</span><input type="text" inputmode="decimal" [(ngModel)]="form.weight" /></label>
          <label class="field grow"><span class="label">Body fat (%)</span><input type="text" inputmode="decimal" [(ngModel)]="form.bodyFat" /></label>
        </div>
        <div class="section-title">Tape measurements ({{ units.sizeUnit() }})</div>
        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 0 10px">
          @for (p of parts; track p[0]) {
            <label class="field"><span class="label">{{ p[1] }}</span><input type="text" inputmode="decimal" [(ngModel)]="form.parts[p[0]]" /></label>
          }
        </div>
        <div class="field"><span class="label">Progress photo</span><app-photo-picker [(urls)]="photo" [max]="1" /></div>
        <button class="btn primary block" [disabled]="busy()" (click)="save()">Save</button>
        @if (e.id) {
          <button class="btn danger block mt" (click)="remove(e.id)">Delete entry</button>
        }
      } @else if (entries(); as list) {
        @if (!list.length) {
          <div class="empty"><app-icon name="ruler" [size]="36" /><b class="mt">Nothing measured yet</b>Add your body weight, tape measurements or a progress photo and watch them change.</div>
        } @else {
          <div class="card">
            <select [(ngModel)]="metric" aria-label="What to chart">
              @for (m of metrics(); track m.key) {
                <option [value]="m.key">{{ m.label }}</option>
              }
            </select>
            @if (points().length) {
              <app-line-chart class="mt" [points]="points()" [format]="format()" [title]="metricLabel() + ' over time'" />
            }
          </div>

          @if (photos().length) {
            <div class="section-title">Progress photos</div>
            <div class="hrow" style="overflow-x: auto; padding-bottom: 4px">
              @for (m of photos(); track m.id) {
                <button style="background: none; border: 0; padding: 0; flex-shrink: 0" (click)="edit(m)">
                  <img [src]="m.photoUrl" alt="Progress photo" style="width: 110px; height: 150px; object-fit: cover; border-radius: 10px" loading="lazy" />
                  <div class="tiny muted center" style="margin-top: 4px">{{ date(m.date) }}</div>
                </button>
              }
            </div>
          }

          <div class="section-title">History</div>
          <div class="list">
            @for (m of list; track m.id) {
              <button class="item" (click)="edit(m)">
                <div class="grow"><div class="title">{{ date(m.date) }}</div><div class="sub">{{ summary(m) }}</div></div>
                <app-icon name="right" class="muted" />
              </button>
            }
          </div>
        }
      } @else {
        <div class="spinner"></div>
      }
    </div>
  `,
})
export class MeasurementsPage implements OnInit {
  private readonly api = inject(Api);
  private readonly ui = inject(Ui);
  protected readonly units = inject(Units);
  protected readonly location = inject(Location);
  protected readonly parts = Object.entries(BODY_PARTS);

  protected readonly entries = signal<Measurement[] | null>(null);
  protected readonly editing = signal<{ id: number | null } | null>(null);
  protected form = { date: '', weight: '', bodyFat: '', parts: {} as Record<string, string> };
  protected readonly photo = signal<string[]>([]);
  protected readonly busy = signal(false);
  protected readonly metric = signal('weight');

  /** Only things that have been measured at least once can be charted. */
  protected readonly metrics = computed(() => {
    const list = this.entries() ?? [];
    return [
      { key: 'weight', label: 'Body weight' },
      ...(list.some((m) => m.bodyFatPct != null) ? [{ key: 'bodyFat', label: 'Body fat' }] : []),
      ...this.parts.filter(([key]) => list.some((m) => m.parts[key] != null)).map(([key, label]) => ({ key, label })),
    ];
  });
  protected readonly metricLabel = computed(() => this.metrics().find((m) => m.key === this.metric())?.label ?? 'Body weight');
  protected readonly format = computed<(v: number) => string>(() => {
    const key = this.metric();
    if (key === 'weight') return (v) => `${v} ${this.units.weightUnit()}`;
    if (key === 'bodyFat') return (v) => `${v}%`;
    return (v) => `${v} ${this.units.sizeUnit()}`;
  });
  protected readonly points = computed<LinePoint[]>(() => {
    const key = this.metric();
    const value = (m: Measurement): number | null => {
      if (key === 'weight') return m.weightKg == null ? null : Number(this.units.weight(m.weightKg, 1));
      if (key === 'bodyFat') return m.bodyFatPct;
      return m.parts[key] == null ? null : Number(this.units.size(m.parts[key]));
    };
    return [...(this.entries() ?? [])]
      .reverse()
      .map((m) => ({ t: dateMs(m.date), value: value(m), label: this.date(m.date) }))
      .filter((p): p is LinePoint => p.value !== null);
  });
  protected readonly photos = computed(() => (this.entries() ?? []).filter((m) => m.photoUrl));

  ngOnInit(): void {
    void this.load();
  }

  private async load(): Promise<void> {
    try {
      this.entries.set(await this.api.measurements());
    } catch (err) {
      this.entries.set([]);
      this.ui.error(errorText(err));
    }
  }

  protected date(day: string): string {
    return fmtDate(dateMs(day));
  }

  protected summary(m: Measurement): string {
    const bits = [
      m.weightKg != null ? this.units.weightLabel(m.weightKg, 1) : '',
      m.bodyFatPct != null ? `${m.bodyFatPct}% fat` : '',
      Object.keys(m.parts).length ? `${Object.keys(m.parts).length} tape` : '',
      m.photoUrl ? 'photo' : '',
    ].filter(Boolean);
    return bits.join(' · ') || 'Empty';
  }

  protected add(): void {
    this.form = { date: dayKey(Date.now()), weight: '', bodyFat: '', parts: {} };
    this.photo.set([]);
    this.editing.set({ id: null });
  }

  protected edit(m: Measurement): void {
    this.form = {
      date: m.date,
      weight: this.units.weight(m.weightKg, 1),
      bodyFat: m.bodyFatPct != null ? String(m.bodyFatPct) : '',
      parts: Object.fromEntries(Object.entries(m.parts).map(([k, cm]) => [k, this.units.size(cm)])),
    };
    this.photo.set(m.photoUrl ? [m.photoUrl] : []);
    this.editing.set({ id: m.id });
  }

  protected async save(): Promise<void> {
    const parts: Record<string, number> = {};
    for (const [key, text] of Object.entries(this.form.parts)) {
      const cm = this.units.toCm(String(text ?? ''));
      if (cm) parts[key] = Math.round(cm * 100) / 100;
    }
    const fat = Number(String(this.form.bodyFat).replace(',', '.'));
    const body = {
      date: this.form.date || dayKey(Date.now()),
      weightKg: this.units.toKg(String(this.form.weight)) || null,
      bodyFatPct: this.form.bodyFat !== '' && fat >= 0 && fat <= 100 ? fat : null,
      parts,
      photoUrl: this.photo()[0] ?? null,
    };
    if (body.weightKg === null && body.bodyFatPct === null && !Object.keys(parts).length && !body.photoUrl) {
      this.ui.toast('Fill in at least one thing');
      return;
    }
    this.busy.set(true);
    try {
      const id = this.editing()?.id;
      await (id ? this.api.updateMeasurement(id, body) : this.api.createMeasurement(body));
      this.editing.set(null);
      await this.load();
    } catch (err) {
      this.ui.error(errorText(err));
    } finally {
      this.busy.set(false);
    }
  }

  protected async remove(id: number): Promise<void> {
    if (!(await this.ui.confirm('Delete this entry?', '', 'Delete', true))) return;
    try {
      await this.api.deleteMeasurement(id);
      this.editing.set(null);
      await this.load();
    } catch (err) {
      this.ui.error(errorText(err));
    }
  }
}
