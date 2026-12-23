import { Component, computed, inject, input, type OnInit, signal } from '@angular/core';
import { Location } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../core/auth';
import { uid } from '../core/format';
import { type BarDef, defaultColor, type GearConfig, lighten, loadGear, NO_BAR, type Plate, plateHeight, plateWidth, saveGear, solve } from '../core/plates';
import { Units } from '../core/units';
import { Icon } from '../shared/icon';

/** "What goes on the bar": type a target weight, see the plates for each side. Gear lives on this phone. */
@Component({
  selector: 'app-plates',
  imports: [FormsModule, RouterLink, Icon],
  template: `
    <div class="page">
      <div class="topbar">
        <button class="iconbtn" (click)="back()" aria-label="Back"><app-icon name="left" /></button>
        <h1>{{ gearOpen() ? 'Your gear' : 'Plate calculator' }}</h1>
        @if (!gearOpen()) {
          <button class="iconbtn" (click)="gearOpen.set(true)" aria-label="Bars and plates"><app-icon name="settings" /></button>
        }
      </div>

      @if (!gearOpen()) {
        <div class="card">
          <span class="label">Bar</span>
          <div class="hrow wrap" style="gap: 8px">
            @for (b of barOptions(); track b.id) {
              <button class="btn" style="flex-direction: column; gap: 0; align-items: flex-start; min-height: 50px" [class.primary]="gear().selectedBarId === b.id" (click)="selectBar(b.id)" [attr.aria-pressed]="gear().selectedBarId === b.id">
                <span>{{ b.name }}</span><span class="tiny" style="opacity: 0.75">{{ b.sub }}</span>
              </button>
            }
          </div>
        </div>
        <div class="card">
          <label class="label" for="target">Target weight ({{ gear().unit }})</label>
          <input id="target" type="text" inputmode="decimal" [ngModel]="target()" (ngModelChange)="target.set($event)" placeholder="e.g. {{ gear().unit === 'lb' ? 135 : 60 }}" style="font-size: 24px; font-weight: 900" />
        </div>

        @if (result(); as r) {
          @if (r.tooLight) {
            <div class="card center bold" style="background: var(--red-bg); border-color: var(--red-line); color: var(--red)">Target is lighter than the bar itself ({{ r.bar }} {{ gear().unit }}).</div>
          } @else {
            <div class="card">
              <div style="display: flex; align-items: center; justify-content: center; height: 170px; overflow: hidden" aria-hidden="true">
                @if (!r.oneSided) {
                  @for (p of blocksLeft(); track $index) {
                    <div [style.background]="p.color" [style.border]="'2px solid ' + p.ring" [style.height.px]="p.h" [style.width.px]="p.w" style="border-radius: 3px; flex-shrink: 1; min-width: 4px; margin-left: -2px"></div>
                  }
                }
                <div style="height: 10px; width: 90px; flex-shrink: 1; min-width: 24px" [style.background]="r.barName ? '#5A6572' : 'var(--line)'"></div>
                @for (p of blocksRight(); track $index) {
                  <div [style.background]="p.color" [style.border]="'2px solid ' + p.ring" [style.height.px]="p.h" [style.width.px]="p.w" style="border-radius: 3px; flex-shrink: 1; min-width: 4px; margin-left: -2px"></div>
                }
              </div>
              <div class="center" style="font-size: 44px; font-weight: 900; line-height: 1.1" [style.color]="r.exact ? 'var(--gold)' : 'var(--text)'">
                {{ r.total }}<span class="muted" style="font-size: 20px; margin-left: 4px">{{ gear().unit }}</span>
              </div>
              @if (r.exact) {
                <div class="center small" style="color: var(--green)">Exact match</div>
              } @else {
                <div class="center small" style="color: var(--chart)">Closest possible: off by {{ fix(r.remainder * (r.oneSided ? 1 : 2)) }} {{ gear().unit }}{{ r.oneSided ? '' : ' (short ' + fix(r.remainder) + ' per side)' }}</div>
              }
              <hr class="divider" />
              <div class="label center">{{ r.oneSided ? 'On one side' : 'Per side' }}{{ r.barName ? ' · ' + r.barName + ' ' + r.bar + ' ' + gear().unit : ' · no bar' }}</div>
              @if (r.used.length) {
                <div class="hrow wrap" style="justify-content: center; gap: 8px">
                  @for (u of r.used; track u.weight) {
                    <span style="padding: 6px 12px; border-radius: 6px; font-family: ui-monospace, monospace; font-weight: 700; color: #fff" [style.background]="u.color">{{ u.weight }} × {{ u.count }}</span>
                  }
                </div>
              } @else {
                <div class="center muted">{{ r.barName ? 'Just the bar. No plates needed.' : 'No plates needed.' }}</div>
              }
            </div>
          }
        }
        @if (!auth.loggedIn()) {
          <p class="center small muted mt-lg">Your bars and plates are saved on this phone. <a routerLink="/login" style="color: var(--gold)">Log in</a> to track workouts too.</p>
        }
      } @else {
        <div class="card">
          <span class="label">Unit</span>
          <div class="seg" style="max-width: 160px">
            <button [class.on]="gear().unit === 'lb'" (click)="setUnit('lb')">lb</button>
            <button [class.on]="gear().unit === 'kg'" (click)="setUnit('kg')">kg</button>
          </div>
        </div>

        <div class="card">
          <div class="bold">Bars</div>
          <p class="small muted mb">Each bar gets a quick-select button above the target weight.</p>
          @for (b of gear().bars; track b.id) {
            <div class="hrow" style="margin-bottom: 6px">
              <input type="text" [ngModel]="b.name" (ngModelChange)="patchBar(b, { name: $event })" aria-label="Bar name" />
              <input type="text" inputmode="decimal" style="width: 84px" [ngModel]="b.weight" (ngModelChange)="patchBar(b, { weight: number($event) })" aria-label="Bar weight" />
              <button class="iconbtn" (click)="removeBar(b)" aria-label="Delete bar"><app-icon name="x" [size]="16" /></button>
            </div>
            <label class="hrow small muted" style="margin-bottom: 14px; gap: 8px">
              <input type="checkbox" style="width: 18px; height: 18px; accent-color: var(--gold)" [ngModel]="!!b.oneSided" (ngModelChange)="patchBar(b, { oneSided: $event })" />
              One-sided (all plates go on one side)
            </label>
          }
          <button class="btn sm" (click)="addBar()"><app-icon name="plus" [size]="16" /> Add bar</button>
        </div>

        <div class="card">
          <div class="bold">Plates</div>
          <p class="small muted mb">Count is the total you own, both sides. Tap a colour dot to change it.</p>
          @for (p of sortedPlates(); track p.id) {
            <div class="hrow" style="margin-bottom: 10px">
              <label style="position: relative; width: 26px; height: 26px; border-radius: 50%; border: 2px solid var(--line-strong); overflow: hidden; flex-shrink: 0" [style.background]="colorOf(p)">
                <input type="color" [ngModel]="colorOf(p)" (ngModelChange)="patchPlate(p, { color: $event })" style="opacity: 0; position: absolute; inset: -4px; width: 34px; height: 34px; padding: 0; border: 0" [attr.aria-label]="'Colour of the ' + p.weight + ' plate'" />
              </label>
              <span style="width: 60px; text-align: center; border-radius: 6px; padding: 5px 0; font-weight: 700; color: #fff" [style.background]="colorOf(p)">{{ p.weight }}</span>
              <button class="btn sm" (click)="patchPlate(p, { count: max0(p.count - 1) })" aria-label="One fewer">−</button>
              <span class="bold center" style="width: 28px; font-family: ui-monospace, monospace">{{ p.count }}</span>
              <button class="btn sm" (click)="patchPlate(p, { count: p.count + 1 })" aria-label="One more">+</button>
              <span class="grow"></span>
              <button class="iconbtn" (click)="removePlate(p)" aria-label="Delete plate"><app-icon name="x" [size]="16" /></button>
            </div>
          }
          <div class="hrow mt">
            <input type="text" inputmode="decimal" placeholder="Add plate weight" [ngModel]="newPlate()" (ngModelChange)="newPlate.set($event)" (keyup.enter)="addPlate()" />
            <button class="btn" (click)="addPlate()">Add</button>
          </div>
        </div>
      }
    </div>
  `,
})
export class PlatesPage implements OnInit {
  private readonly units = inject(Units);
  private readonly router = inject(Router);
  private readonly location = inject(Location);
  protected readonly auth = inject(AuthService);

  /** ?target= pre-fills the weight, e.g. when opened from an exercise in a workout. */
  readonly targetParam = input<string>('', { alias: 'target' });
  protected readonly gear = signal<GearConfig>(loadGear(this.units.weightUnit()));
  protected readonly target = signal('');
  protected readonly gearOpen = signal(false);
  protected readonly newPlate = signal('');

  protected readonly barOptions = computed(() => [
    ...[...this.gear().bars]
      .sort((a, b) => b.weight - a.weight)
      .map((b) => ({ id: b.id, name: b.name || 'Bar', sub: `${b.weight} ${this.gear().unit}${b.oneSided ? ' · one side' : ''}` })),
    { id: NO_BAR, name: 'No bar', sub: `0 ${this.gear().unit}` },
  ]);
  protected readonly sortedPlates = computed(() => [...this.gear().plates].sort((a, b) => b.weight - a.weight));
  protected readonly result = computed(() => solve(this.gear(), this.number(this.target())));
  protected readonly blocksRight = computed(() =>
    (this.result()?.used ?? []).flatMap((u) =>
      Array.from({ length: u.count }, () => ({
        color: u.color,
        ring: lighten(u.color, 0.35),
        h: plateHeight(u.weight, this.gear().unit),
        w: plateWidth(u.weight, this.gear().unit),
      })),
    ),
  );
  protected readonly blocksLeft = computed(() => [...this.blocksRight()].reverse());

  protected back(): void {
    if (this.gearOpen()) this.gearOpen.set(false);
    // Opened directly (a bookmark, the home-screen shortcut): there is no screen to go back to.
    else if ((history.state?.navigationId ?? 1) > 1) this.location.back();
    else void this.router.navigateByUrl(this.auth.loggedIn() ? '/workout' : '/login');
  }

  ngOnInit(): void {
    if (this.targetParam()) this.target.set(this.targetParam());
  }

  protected number(text: unknown): number {
    const n = Number(String(text ?? '').replace(',', '.'));
    return Number.isFinite(n) && n > 0 ? n : 0;
  }
  protected max0(n: number): number {
    return Math.max(0, n);
  }
  protected fix(n: number): string {
    return n.toFixed(2);
  }
  protected colorOf(p: Plate): string {
    return p.color ?? defaultColor(p.weight, this.gear().unit);
  }

  private update(change: (g: GearConfig) => GearConfig): void {
    const next = change(this.gear());
    if (next.selectedBarId !== NO_BAR && !next.bars.some((b) => b.id === next.selectedBarId)) {
      next.selectedBarId = next.bars[0]?.id ?? NO_BAR;
    }
    this.gear.set(next);
    saveGear(next);
  }

  protected selectBar(id: string): void {
    this.update((g) => ({ ...g, selectedBarId: id }));
  }
  protected setUnit(unit: 'lb' | 'kg'): void {
    this.update((g) => ({ ...g, unit }));
  }
  protected patchBar(bar: BarDef, patch: Partial<BarDef>): void {
    this.update((g) => ({ ...g, bars: g.bars.map((b) => (b.id === bar.id ? { ...b, ...patch } : b)) }));
  }
  protected removeBar(bar: BarDef): void {
    this.update((g) => ({ ...g, bars: g.bars.filter((b) => b.id !== bar.id) }));
  }
  protected addBar(): void {
    this.update((g) => ({ ...g, bars: [...g.bars, { id: 'b-' + uid(), name: 'New bar', weight: g.unit === 'lb' ? 45 : 20 }] }));
  }
  protected patchPlate(plate: Plate, patch: Partial<Plate>): void {
    this.update((g) => ({ ...g, plates: g.plates.map((p) => (p.id === plate.id ? { ...p, ...patch } : p)) }));
  }
  protected removePlate(plate: Plate): void {
    this.update((g) => ({ ...g, plates: g.plates.filter((p) => p.id !== plate.id) }));
  }
  protected addPlate(): void {
    const weight = this.number(this.newPlate());
    if (!weight || this.gear().plates.some((p) => p.weight === weight)) return;
    this.update((g) => ({ ...g, plates: [...g.plates, { id: 'p-' + uid(), weight, count: 2 }] }));
    this.newPlate.set('');
  }
}
