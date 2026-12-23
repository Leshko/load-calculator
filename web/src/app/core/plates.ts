/** The original Load Calculator: which plates go on the bar for a target weight, from the plates you own. */

export interface Plate {
  id: string;
  weight: number;
  count: number;
  color?: string;
}
export interface BarDef {
  id: string;
  name: string;
  weight: number;
  oneSided?: boolean;
}
export interface GearConfig {
  version: number;
  unit: 'lb' | 'kg';
  bars: BarDef[];
  selectedBarId: string;
  plates: Plate[];
}

// Same key as the old stand-alone calculator, so gear set up there carries over.
const STORAGE_KEY = 'loadCalcConfig';
export const NO_BAR = 'none';

const DEFAULTS: Record<'lb' | 'kg', { plates: number[]; bars: [string, number][] }> = {
  lb: { plates: [45, 25, 10, 5, 2.5], bars: [['Olympic bar', 45], ['Light bar', 10]] },
  kg: { plates: [25, 20, 15, 10, 5, 2.5, 1.25], bars: [['Olympic bar', 20], ['Light bar', 10]] },
};

export function defaultGear(unit: 'lb' | 'kg'): GearConfig {
  const bars: BarDef[] = DEFAULTS[unit].bars.map(([name, weight], i) => ({ id: `b-${i}`, name, weight }));
  bars.push({ id: 'b-onesided', name: 'One-sided', weight: 0, oneSided: true });
  return {
    version: 2,
    unit,
    bars,
    selectedBarId: bars[0].id,
    plates: DEFAULTS[unit].plates.map((weight) => ({ id: `p${weight}`, weight, count: 4 })),
  };
}

export function loadGear(fallbackUnit: 'lb' | 'kg'): GearConfig {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null');
    if (saved && Array.isArray(saved.plates) && Array.isArray(saved.bars)) {
      return { version: 2, unit: saved.unit === 'kg' ? 'kg' : 'lb', bars: saved.bars, selectedBarId: saved.selectedBarId ?? NO_BAR, plates: saved.plates };
    }
  } catch {
    /* fall through to defaults */
  }
  return defaultGear(fallbackUnit);
}

export function saveGear(config: GearConfig): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
  } catch {
    /* storage unavailable: the calculator still works */
  }
}

export function defaultColor(weight: number, unit: 'lb' | 'kg'): string {
  const w = unit === 'kg' ? weight * 2.2 : weight;
  if (w >= 45) return '#3B4A5A';
  if (w >= 35) return '#8A2E2E';
  if (w >= 25) return '#C9971F';
  if (w >= 10) return '#2F6B4F';
  if (w >= 5) return '#5A5F66';
  return '#8A97A3';
}

export function lighten(hex: string, amount: number): string {
  const n = parseInt(hex.slice(1), 16);
  const mix = (v: number) => Math.min(255, Math.round(v + (255 - v) * amount));
  return '#' + [mix((n >> 16) & 255), mix((n >> 8) & 255), mix(n & 255)].map((v) => v.toString(16).padStart(2, '0')).join('');
}

export interface LoadResult {
  ok: boolean;
  /** Set when the target is lighter than the bar. */
  tooLight?: boolean;
  bar: number;
  barName: string | null;
  oneSided: boolean;
  /** Plates for one side, heaviest first. */
  used: { weight: number; count: number; color: string }[];
  total: number;
  exact: boolean;
  /** How far short of the target one side is. */
  remainder: number;
}

/** Greedy from the heaviest plate down, limited by how many pairs (or singles, for a one-sided bar) you own. */
export function solve(config: GearConfig, target: number): LoadResult | null {
  if (!target || target <= 0) return null;
  const barDef = config.bars.find((b) => b.id === config.selectedBarId) ?? null;
  const bar = barDef ? Number(barDef.weight) || 0 : 0;
  const oneSided = !!barDef?.oneSided;
  const base = { bar, barName: barDef ? barDef.name || 'Bar' : null, oneSided };
  if (target < bar) return { ...base, ok: false, tooLight: true, used: [], total: bar, exact: false, remainder: 0 };

  const sides = oneSided ? 1 : 2;
  let remaining = (target - bar) / sides;
  const perSide = remaining;
  const used: LoadResult['used'] = [];
  for (const p of [...config.plates].sort((a, b) => b.weight - a.weight)) {
    const available = Math.floor(p.count / sides);
    let n = 0;
    while (n < available && p.weight <= remaining + 1e-6) {
      remaining -= p.weight;
      n++;
    }
    if (n) used.push({ weight: p.weight, count: n, color: p.color ?? defaultColor(p.weight, config.unit) });
  }
  const remainder = Math.max(0, remaining);
  return {
    ...base,
    ok: true,
    used,
    total: Math.round((bar + (perSide - remainder) * sides) * 1000) / 1000,
    exact: remainder < 1e-6,
    remainder,
  };
}

export function plateHeight(weight: number, unit: 'lb' | 'kg'): number {
  const w = unit === 'kg' ? weight * 2.2 : weight;
  return Math.min(150, Math.max(60, 60 + Math.sqrt(w / 45) * 90));
}
export function plateWidth(weight: number, unit: 'lb' | 'kg'): number {
  const w = unit === 'kg' ? weight * 2.2 : weight;
  return Math.min(26, Math.max(10, 10 + (w / 45) * 16));
}
