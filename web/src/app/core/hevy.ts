import type { SetType, Workout } from './models';

/** Reading and writing workout history as a CSV file in the layout the Hevy app exports. */

const KG_PER_LB = 0.45359237;
const M_PER_MI = 1609.344;
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

export interface ImportedWorkout {
  title: string;
  description: string;
  startedAt: number;
  endedAt: number;
  exercises: {
    name: string;
    notes: string;
    supersetId: number | null;
    sets: {
      type: SetType;
      weightKg: number | null;
      reps: number | null;
      distanceM: number | null;
      durationSec: number | null;
      rpe: number | null;
    }[];
  }[];
}

/** Splits CSV text into rows of cells, honouring quotes, doubled quotes and line breaks inside quotes. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  const src = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++;
      row.push(cell);
      cell = '';
      if (row.length > 1 || row[0] !== '') rows.push(row);
      row = [];
    } else cell += ch;
  }
  row.push(cell);
  if (row.length > 1 || row[0] !== '') rows.push(row);
  return rows;
}

/** "23 Dec 2024, 17:49" in the phone's time zone. Falls back to whatever the browser can read. */
export function parseHevyDate(text: string): number | null {
  const m = /^(\d{1,2}) ([A-Za-z]{3})[a-z]* (\d{4}),? (\d{1,2}):(\d{2})/.exec(text.trim());
  if (m) {
    const month = MONTHS.indexOf(m[2].toLowerCase());
    if (month >= 0) return new Date(Number(m[3]), month, Number(m[1]), Number(m[4]), Number(m[5])).getTime();
  }
  const fallback = Date.parse(text);
  return Number.isNaN(fallback) ? null : fallback;
}

function num(text: string | undefined): number | null {
  if (text === undefined || text.trim() === '') return null;
  const n = Number(text);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

const SET_TYPE: Record<string, SetType> = { normal: 'normal', warmup: 'warmup', warm_up: 'warmup', dropset: 'drop', drop: 'drop', failure: 'failure' };

export function parseHevyCsv(text: string): ImportedWorkout[] {
  const rows = parseCsv(text);
  if (rows.length < 2) throw new Error('That file is empty.');
  const header = rows[0].map((h) => h.trim().toLowerCase());
  const col = (name: string) => header.indexOf(name);
  const c = {
    title: col('title'),
    start: col('start_time'),
    end: col('end_time'),
    description: col('description'),
    exercise: col('exercise_title'),
    superset: col('superset_id'),
    notes: col('exercise_notes'),
    type: col('set_type'),
    kg: col('weight_kg'),
    lbs: col('weight_lbs'),
    reps: col('reps'),
    km: col('distance_km'),
    miles: col('distance_miles'),
    meters: col('distance_meters'),
    duration: col('duration_seconds'),
    rpe: col('rpe'),
  };
  if (c.title < 0 || c.start < 0 || c.exercise < 0) {
    throw new Error('That does not look like a Hevy export. It should have title, start_time and exercise_title columns.');
  }

  const workouts = new Map<string, ImportedWorkout>();
  for (const row of rows.slice(1)) {
    const startedAt = parseHevyDate(row[c.start] ?? '');
    const name = (row[c.exercise] ?? '').trim();
    if (startedAt === null || !name) continue;
    const title = (row[c.title] ?? '').trim() || 'Workout';
    const key = `${startedAt}|${title}`;
    let workout = workouts.get(key);
    if (!workout) {
      workout = {
        title: title.slice(0, 120),
        description: (row[c.description] ?? '').slice(0, 5000),
        startedAt,
        endedAt: Math.max(startedAt, parseHevyDate(row[c.end] ?? '') ?? startedAt),
        exercises: [],
      };
      workouts.set(key, workout);
    }
    // Rows of one exercise follow each other; the same exercise later in the workout is a new block.
    let exercise = workout.exercises[workout.exercises.length - 1];
    if (!exercise || exercise.name !== name.slice(0, 80)) {
      exercise = {
        name: name.slice(0, 80),
        notes: (row[c.notes] ?? '').slice(0, 2000),
        supersetId: num(row[c.superset]),
        sets: [],
      };
      workout.exercises.push(exercise);
    }
    const lbs = num(row[c.lbs]);
    const miles = num(row[c.miles]);
    const km = num(row[c.km]);
    const reps = num(row[c.reps]);
    const duration = num(row[c.duration]);
    const rpe = num(row[c.rpe]);
    exercise.sets.push({
      type: SET_TYPE[(row[c.type] ?? '').trim().toLowerCase()] ?? 'normal',
      weightKg: num(row[c.kg]) ?? (lbs !== null ? lbs * KG_PER_LB : null),
      reps: reps !== null ? Math.round(reps) : null,
      distanceM: num(row[c.meters]) ?? (km !== null ? km * 1000 : miles !== null ? miles * M_PER_MI : null),
      durationSec: duration !== null ? Math.round(duration) : null,
      rpe: rpe !== null && rpe >= 1 && rpe <= 10 ? rpe : null,
    });
  }
  return [...workouts.values()].sort((a, b) => a.startedAt - b.startedAt);
}

function hevyDate(ms: number): string {
  const d = new Date(ms);
  const month = MONTHS[d.getMonth()];
  return `${d.getDate()} ${month[0].toUpperCase()}${month.slice(1)} ${d.getFullYear()}, ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function cell(value: string | number | null): string {
  if (value === null || value === '') return '';
  if (typeof value === 'number') return String(Math.round(value * 1000) / 1000);
  return `"${value.replace(/"/g, '""')}"`;
}

/** The same layout back out, in the units the user has chosen. */
export function toHevyCsv(workouts: Workout[], weightUnit: 'kg' | 'lb', distanceUnit: 'km' | 'mi'): string {
  const lines = [
    [
      'title', 'start_time', 'end_time', 'description', 'exercise_title', 'superset_id', 'exercise_notes', 'set_index', 'set_type',
      weightUnit === 'lb' ? 'weight_lbs' : 'weight_kg', 'reps', distanceUnit === 'mi' ? 'distance_miles' : 'distance_km', 'duration_seconds', 'rpe',
    ].map((h) => `"${h}"`).join(','),
  ];
  const typeOut: Record<string, string> = { normal: 'normal', warmup: 'warmup', drop: 'dropset', failure: 'failure' };
  for (const w of workouts) {
    for (const e of w.exercises) {
      e.sets.forEach((s, i) => {
        lines.push(
          [
            cell(w.title), cell(hevyDate(w.startedAt)), cell(hevyDate(w.endedAt)), cell(w.description), cell(e.name),
            cell(e.supersetId), cell(e.notes), String(i), cell(typeOut[s.type] ?? 'normal'),
            cell(s.weightKg === null ? null : weightUnit === 'lb' ? s.weightKg / KG_PER_LB : s.weightKg),
            cell(s.reps),
            cell(s.distanceM === null ? null : distanceUnit === 'mi' ? s.distanceM / M_PER_MI : s.distanceM / 1000),
            cell(s.durationSec), cell(s.rpe ?? null),
          ].join(','),
        );
      });
    }
  }
  return lines.join('\n') + '\n';
}
