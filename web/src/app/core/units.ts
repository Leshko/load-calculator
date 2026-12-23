import { computed, inject, Injectable } from '@angular/core';
import { AuthService } from './auth';
import { fmtClock, parseClock, trimNumber } from './format';
import {
  type EditExercise,
  type EditSet,
  type ExerciseType,
  fieldsFor,
  type SetValues,
  type WorkoutExercise,
} from './models';
import { uid } from './format';

const KG_PER_LB = 0.45359237;
const M_PER_MI = 1609.344;
const CM_PER_IN = 2.54;

function parseNumber(text: string): number | null {
  const t = String(text ?? '').trim().replace(',', '.');
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

/** Everything is stored in metric. This turns it into the units the user picked, and back. */
@Injectable({ providedIn: 'root' })
export class Units {
  private readonly auth = inject(AuthService);
  readonly weightUnit = computed(() => this.auth.user()?.weightUnit ?? 'lb');
  readonly distanceUnit = computed(() => this.auth.user()?.distanceUnit ?? 'mi');
  readonly sizeUnit = computed(() => this.auth.user()?.sizeUnit ?? 'in');

  // weight
  weightNum(kg: number): number {
    return this.weightUnit() === 'lb' ? kg / KG_PER_LB : kg;
  }
  weight(kg: number | null | undefined, digits = 2): string {
    return kg == null ? '' : trimNumber(this.weightNum(kg), digits);
  }
  weightLabel(kg: number | null | undefined, digits = 2): string {
    return kg == null ? '-' : `${this.weight(kg, digits)} ${this.weightUnit()}`;
  }
  toKg(text: string): number | null {
    const n = parseNumber(text);
    return n === null ? null : this.weightUnit() === 'lb' ? n * KG_PER_LB : n;
  }
  /** Total weight lifted, rounded and with thousands separators: "12,450 lb". */
  volume(kg: number): string {
    return `${Math.round(this.weightNum(kg)).toLocaleString()} ${this.weightUnit()}`;
  }

  // distance
  distanceNum(m: number): number {
    return this.distanceUnit() === 'mi' ? m / M_PER_MI : m / 1000;
  }
  distance(m: number | null | undefined): string {
    return m == null ? '' : trimNumber(this.distanceNum(m), 2);
  }
  distanceLabel(m: number | null | undefined): string {
    return m == null ? '-' : `${this.distance(m)} ${this.distanceUnit()}`;
  }
  toMeters(text: string): number | null {
    const n = parseNumber(text);
    return n === null ? null : this.distanceUnit() === 'mi' ? n * M_PER_MI : n * 1000;
  }

  // body measurements
  size(cm: number | null | undefined): string {
    return cm == null ? '' : trimNumber(this.sizeUnit() === 'in' ? cm / CM_PER_IN : cm, 1);
  }
  toCm(text: string): number | null {
    const n = parseNumber(text);
    return n === null ? null : this.sizeUnit() === 'in' ? n * CM_PER_IN : n;
  }

  /** A set in a few words: "225 lb x 5", "12 reps", "+25 lb x 8", "0.5 mi in 4:10". */
  describe(s: SetValues, type: ExerciseType): string {
    const w = s.weightKg != null ? this.weightLabel(s.weightKg) : null;
    const reps = s.reps != null ? s.reps : null;
    const time = s.durationSec != null ? fmtClock(s.durationSec) : null;
    const dist = s.distanceM != null ? this.distanceLabel(s.distanceM) : null;
    switch (type) {
      case 'weight_reps':
        return `${w ?? '-'} × ${reps ?? '-'}`;
      case 'weighted_bodyweight':
        return w ? `+${w} × ${reps ?? '-'}` : `${reps ?? '-'} reps`;
      case 'assisted_bodyweight':
        return w ? `−${w} × ${reps ?? '-'}` : `${reps ?? '-'} reps`;
      case 'bodyweight_reps':
        return `${reps ?? '-'} reps`;
      case 'duration':
        return time ?? '-';
      case 'duration_weight':
        return w ? `${w} · ${time ?? '-'}` : (time ?? '-');
      case 'distance_duration':
        return time ? `${dist ?? '-'} in ${time}` : (dist ?? '-');
      case 'weight_distance':
        return `${w ?? '-'} · ${dist ?? '-'}`;
    }
  }

  // ---- sets being typed in ----

  toEditSet(s: SetValues, done = false): EditSet {
    return {
      type: s.type ?? 'normal',
      weight: this.weight(s.weightKg),
      reps: s.reps != null ? String(s.reps) : '',
      distance: this.distance(s.distanceM),
      duration: s.durationSec != null ? fmtClock(s.durationSec) : '',
      rpe: s.rpe ?? null,
      done,
    };
  }

  blankSet(): EditSet {
    return { type: 'normal', weight: '', reps: '', distance: '', duration: '', rpe: null, done: false };
  }

  fromEditSet(s: EditSet, type: ExerciseType): SetValues {
    const fields = fieldsFor(type);
    const reps = parseNumber(s.reps);
    return {
      type: s.type,
      weightKg: fields.includes('weight') ? this.toKg(s.weight) : null,
      reps: fields.includes('reps') && reps !== null ? Math.round(reps) : null,
      distanceM: fields.includes('distance') ? this.toMeters(s.distance) : null,
      durationSec: fields.includes('duration') ? parseClock(s.duration, type === 'distance_duration') : null,
      rpe: s.rpe,
    };
  }

  toEditExercise(e: WorkoutExercise & { restSec?: number | null }, done = false): EditExercise {
    return {
      key: uid(),
      exerciseId: e.exerciseId,
      name: e.name,
      type: e.type,
      equipment: e.equipment,
      primaryMuscle: e.primaryMuscle,
      notes: e.notes ?? '',
      supersetId: e.supersetId ?? null,
      restSec: e.restSec ?? null,
      sets: e.sets.map((s) => this.toEditSet(s, done)),
    };
  }

  /** A set counts when the boxes that matter for its exercise have something in them. */
  hasValues(s: EditSet, type: ExerciseType): boolean {
    const v = this.fromEditSet(s, type);
    switch (type) {
      case 'weight_reps':
      case 'weighted_bodyweight':
      case 'assisted_bodyweight':
      case 'bodyweight_reps':
        return v.reps != null;
      case 'duration':
      case 'duration_weight':
        return v.durationSec != null;
      case 'distance_duration':
        return v.distanceM != null || v.durationSec != null;
      case 'weight_distance':
        return v.distanceM != null;
    }
  }
}
