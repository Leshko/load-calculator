import { Component, computed, Directive, effect, ElementRef, inject, input, signal, type OnDestroy } from '@angular/core';

/** Round axis steps: 0 / 50 / 100, never 0 / 37 / 74. */
function niceTicks(max: number, count = 3): number[] {
  if (max <= 0) return [0, 1];
  const rough = max / count;
  const pow = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * pow).find((s) => s >= rough) ?? 10 * pow;
  const ticks: number[] = [];
  for (let v = 0; v < max + step * 0.999; v += step) ticks.push(Math.round(v * 1e6) / 1e6);
  return ticks;
}

function compact(v: number): string {
  if (v >= 1_000_000) return `${Math.round(v / 100_000) / 10}M`;
  if (v >= 10_000) return `${Math.round(v / 1000)}K`;
  return String(Math.round(v * 100) / 100);
}

/** Measures the element so the drawing can match its width exactly (crisp text, no stretching). */
@Directive()
abstract class Measured implements OnDestroy {
  protected readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  protected readonly width = signal(320);
  private readonly observer = new ResizeObserver(([entry]) => {
    const w = Math.round(entry.contentRect.width);
    if (w > 0 && w !== this.width()) this.width.set(w);
  });
  constructor() {
    this.observer.observe(this.host.nativeElement);
  }
  ngOnDestroy(): void {
    this.observer.disconnect();
  }
  /** Index of the mark nearest to where the finger or pointer is. */
  protected nearest(event: PointerEvent, xs: number[]): number {
    const rect = this.host.nativeElement.getBoundingClientRect();
    const x = event.clientX - rect.left;
    let best = 0;
    for (let i = 1; i < xs.length; i++) if (Math.abs(xs[i] - x) < Math.abs(xs[best] - x)) best = i;
    return best;
  }
}

export interface LinePoint {
  /** When (epoch ms). */
  t: number;
  value: number;
  /** Shown under the value in the readout, e.g. the date. */
  label: string;
}

const M = { top: 46, right: 12, bottom: 8, left: 40 };

/** One measure over time. Drag across it to read any point; it shows the latest by default. */
@Component({
  selector: 'app-line-chart',
  template: `
    <div class="chart" (pointermove)="pick($event)" (pointerdown)="pick($event)" (pointerleave)="picked.set(null)">
      @if (shown(); as s) {
        <div class="tip" [style.left.px]="clampTip(s.x)">
          <b>{{ format()(s.p.value) }}</b><span>{{ s.p.label }}</span>
        </div>
      }
      <svg [attr.viewBox]="'0 0 ' + width() + ' ' + height()" [attr.height]="height()" role="img" [attr.aria-label]="title()">
        @for (tick of geo().ticks; track tick.v) {
          <line [attr.x1]="m.left" [attr.x2]="width() - m.right" [attr.y1]="tick.y" [attr.y2]="tick.y" stroke="var(--line)" stroke-width="1" />
          <text [attr.x]="m.left - 6" [attr.y]="tick.y + 4" text-anchor="end" font-size="11" fill="var(--muted)">{{ tick.text }}</text>
        }
        @if (geo().area) {
          <path [attr.d]="geo().area" fill="var(--chart)" opacity="0.1" />
          <path [attr.d]="geo().line" fill="none" stroke="var(--chart)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" />
        }
        @if (shown(); as s) {
          <line [attr.x1]="s.x" [attr.x2]="s.x" [attr.y1]="m.top - 6" [attr.y2]="height() - m.bottom" stroke="var(--line-strong)" stroke-width="1" />
          <circle [attr.cx]="s.x" [attr.cy]="s.y" r="5" fill="var(--chart)" stroke="var(--card)" stroke-width="2" />
        }
      </svg>
      <table class="sr-only">
        <caption>{{ title() }}</caption>
        @for (p of points(); track p.t) {
          <tr><th>{{ p.label }}</th><td>{{ format()(p.value) }}</td></tr>
        }
      </table>
    </div>
  `,
  styles: ':host { display: block; }',
})
export class LineChart extends Measured {
  readonly points = input.required<LinePoint[]>();
  readonly format = input<(v: number) => string>((v) => String(v));
  readonly title = input('Chart');
  readonly height = input(190);
  protected readonly m = M;
  protected readonly picked = signal<number | null>(null);

  constructor() {
    super();
    effect(() => {
      this.points();
      this.picked.set(null);
    });
  }

  protected readonly geo = computed(() => {
    const pts = this.points();
    const w = this.width();
    const h = this.height();
    const plotW = w - M.left - M.right;
    const plotH = h - M.top - M.bottom;
    const max = Math.max(0, ...pts.map((p) => p.value));
    const min = pts.length ? Math.min(...pts.map((p) => p.value)) : 0;
    // Progress lines sit far from zero; start the axis below the lowest point so the change is visible.
    const floor = min > 0 && max > 0 && min / max > 0.4 ? Math.floor((min - (max - min) * 0.5) / 5) * 5 : 0;
    const base = Math.max(0, floor);
    const ticks = niceTicks(max - base).map((t) => t + base);
    const top = ticks[ticks.length - 1] || 1;
    const t0 = pts[0]?.t ?? 0;
    const t1 = pts[pts.length - 1]?.t ?? 1;
    const x = (t: number) => (t1 === t0 ? M.left + plotW / 2 : M.left + ((t - t0) / (t1 - t0)) * plotW);
    const y = (v: number) => M.top + plotH - ((v - base) / (top - base || 1)) * plotH;
    const xy = pts.map((p) => ({ x: x(p.t), y: y(p.value) }));
    const line = xy.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join('');
    const area = xy.length > 1 ? `${line}L${xy[xy.length - 1].x.toFixed(1)},${M.top + plotH}L${xy[0].x.toFixed(1)},${M.top + plotH}Z` : '';
    return { xy, line: xy.length > 1 ? line : '', area, ticks: ticks.map((v) => ({ v, y: y(v), text: compact(v) })) };
  });

  protected readonly shown = computed(() => {
    const pts = this.points();
    if (!pts.length) return null;
    const i = Math.min(this.picked() ?? pts.length - 1, pts.length - 1);
    return { p: pts[i], ...this.geo().xy[i] };
  });

  protected clampTip(x: number): number {
    return Math.min(Math.max(x, 50), this.width() - 50);
  }

  protected pick(event: PointerEvent): void {
    const xs = this.geo().xy.map((p) => p.x);
    if (xs.length) this.picked.set(this.nearest(event, xs));
  }
}

export interface Bar {
  /** Short label for the axis, e.g. "Mar 3". */
  label: string;
  value: number;
  /** Longer label for the readout, e.g. "Week of 3 Mar". */
  tip?: string;
}

/** A row of columns, one per period. Tap a column to read it; the latest is shown by default. */
@Component({
  selector: 'app-bar-chart',
  template: `
    <div class="chart" (pointermove)="pick($event)" (pointerdown)="pick($event)" (pointerleave)="picked.set(null)">
      @if (shown(); as s) {
        <div class="tip" [style.left.px]="clampTip(s.x)">
          <b>{{ format()(s.b.value) }}</b><span>{{ s.b.tip ?? s.b.label }}</span>
        </div>
      }
      <svg [attr.viewBox]="'0 0 ' + width() + ' ' + height()" [attr.height]="height()" role="img" [attr.aria-label]="title()">
        @for (tick of geo().ticks; track tick.v) {
          <line [attr.x1]="m.left" [attr.x2]="width() - m.right" [attr.y1]="tick.y" [attr.y2]="tick.y" stroke="var(--line)" stroke-width="1" />
          <text [attr.x]="m.left - 6" [attr.y]="tick.y + 4" text-anchor="end" font-size="11" fill="var(--muted)">{{ tick.text }}</text>
        }
        @for (b of geo().bars; track $index) {
          @if (b.d) {
            <path [attr.d]="b.d" fill="var(--chart)" [attr.opacity]="shownIndex() === $index ? 1 : 0.55" />
          }
          @if (b.text) {
            <text [attr.x]="b.cx" [attr.y]="height() - 4" text-anchor="middle" font-size="11" fill="var(--muted)">{{ b.text }}</text>
          }
        }
      </svg>
      <table class="sr-only">
        <caption>{{ title() }}</caption>
        @for (b of bars(); track $index) {
          <tr><th>{{ b.tip ?? b.label }}</th><td>{{ format()(b.value) }}</td></tr>
        }
      </table>
    </div>
  `,
  styles: ':host { display: block; }',
})
export class BarChart extends Measured {
  readonly bars = input.required<Bar[]>();
  readonly format = input<(v: number) => string>((v) => String(v));
  readonly title = input('Chart');
  readonly height = input(190);
  /** Appended to the axis numbers, e.g. "h" for hours. */
  readonly unit = input('');
  protected readonly m = { ...M, bottom: 22 };
  protected readonly picked = signal<number | null>(null);

  protected readonly geo = computed(() => {
    const bars = this.bars();
    const w = this.width();
    const h = this.height();
    const plotW = w - this.m.left - this.m.right;
    const plotH = h - this.m.top - this.m.bottom;
    const ticks = niceTicks(Math.max(0, ...bars.map((b) => b.value)));
    const top = ticks[ticks.length - 1] || 1;
    const band = plotW / Math.max(1, bars.length);
    const bw = Math.max(3, Math.min(24, band - 2));
    const baseline = this.m.top + plotH;
    // Show as many axis labels as fit without touching.
    const every = Math.max(1, Math.ceil(46 / band));
    return {
      ticks: ticks.map((v) => ({ v, y: baseline - (v / top) * plotH, text: compact(v) + (v ? this.unit() : '') })),
      bars: bars.map((b, i) => {
        const cx = this.m.left + band * (i + 0.5);
        const height = (b.value / top) * plotH;
        const x = cx - bw / 2;
        const y = baseline - height;
        const r = Math.min(4, height, bw / 2);
        const d =
          height > 0
            ? `M${x},${baseline}V${y + r}Q${x},${y} ${x + r},${y}H${x + bw - r}Q${x + bw},${y} ${x + bw},${y + r}V${baseline}Z`
            : '';
        return { cx, d, text: (bars.length - 1 - i) % every === 0 ? b.label : '' };
      }),
    };
  });

  protected readonly shownIndex = computed(() => {
    const n = this.bars().length;
    return n ? Math.min(this.picked() ?? n - 1, n - 1) : -1;
  });
  protected readonly shown = computed(() => {
    const i = this.shownIndex();
    return i < 0 ? null : { b: this.bars()[i], x: this.geo().bars[i].cx };
  });

  protected clampTip(x: number): number {
    return Math.min(Math.max(x, 60), this.width() - 60);
  }

  protected pick(event: PointerEvent): void {
    const xs = this.geo().bars.map((b) => b.cx);
    if (xs.length) this.picked.set(this.nearest(event, xs));
  }
}
