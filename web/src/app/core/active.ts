import { computed, inject, Injectable, signal } from '@angular/core';
import { Api, isOffline } from './api';
import { AuthService } from './auth';
import { defaultWorkoutTitle, uid } from './format';
import type { EditExercise, Exercise, Routine, Workout, WorkoutInput } from './models';
import { Units } from './units';

interface ActiveState {
  clientId: string;
  title: string;
  startedAt: number;
  routineId: number | null;
  exercises: EditExercise[];
}
interface Rest {
  endsAt: number;
  total: number;
}

const ACTIVE_KEY = 'load.active';
const REST_KEY = 'load.rest';
const PENDING_KEY = 'load.pending';

function read<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

/**
 * The workout in progress. It lives on the phone and is saved after every tap, so closing the app,
 * losing signal or a dead battery never loses a set. It only goes to the server when finished.
 */
@Injectable({ providedIn: 'root' })
export class ActiveWorkout {
  private readonly api = inject(Api);
  private readonly auth = inject(AuthService);
  private readonly units = inject(Units);

  readonly state = signal<ActiveState | null>(read<ActiveState>(ACTIVE_KEY));
  /** Goes up on every change so screens showing the workout redraw. */
  readonly rev = signal(0);
  readonly now = signal(Date.now());
  readonly rest = signal<Rest | null>(read<Rest>(REST_KEY));
  readonly pending = signal<WorkoutInput[]>(read<WorkoutInput[]>(PENDING_KEY) ?? []);

  readonly running = computed(() => this.state() !== null);
  readonly elapsedSec = computed(() => {
    const s = this.state();
    return s ? Math.max(0, Math.floor((this.now() - s.startedAt) / 1000)) : 0;
  });
  readonly restLeft = computed(() => {
    const r = this.rest();
    return r ? Math.max(0, Math.ceil((r.endsAt - this.now()) / 1000)) : 0;
  });

  constructor() {
    setInterval(() => this.tick(), 1000);
    document.addEventListener('visibilitychange', () => this.tick());
    window.addEventListener('online', () => void this.flushPending());
  }

  private tick(): void {
    if (!this.state() && !this.rest()) return;
    this.now.set(Date.now());
    const r = this.rest();
    if (r && Date.now() >= r.endsAt) {
      this.setRest(null);
      this.restDone();
    }
  }

  private persist(): void {
    const s = this.state();
    try {
      if (s) localStorage.setItem(ACTIVE_KEY, JSON.stringify(s));
      else localStorage.removeItem(ACTIVE_KEY);
    } catch {
      /* storage full */
    }
  }

  /** Call after changing anything inside the workout. */
  touch(): void {
    this.persist();
    this.rev.update((n) => n + 1);
  }

  // ---------- starting ----------

  private begin(title: string, routineId: number | null, exercises: EditExercise[]): void {
    this.now.set(Date.now());
    this.state.set({ clientId: uid() + uid(), title, startedAt: Date.now(), routineId, exercises });
    this.setRest(null);
    this.touch();
    void this.loadPrevious();
  }

  startEmpty(): void {
    this.begin(defaultWorkoutTitle(Date.now()), null, []);
  }

  startRoutine(routine: Routine, mine: boolean): void {
    this.begin(
      routine.title,
      mine ? routine.id : null,
      routine.exercises.map((e) => this.units.toEditExercise(e)),
    );
  }

  /** Do a past workout again: same exercises and sets, nothing ticked off yet. */
  startFromWorkout(workout: Workout): void {
    this.begin(
      workout.title,
      null,
      workout.exercises.map((e) => this.units.toEditExercise(e)),
    );
  }

  // ---------- editing ----------

  addExercises(list: Exercise[]): void {
    const s = this.state();
    if (!s) return;
    for (const e of list) {
      s.exercises.push({
        key: uid(),
        exerciseId: e.id,
        name: e.name,
        type: e.type,
        equipment: e.equipment,
        primaryMuscle: e.primaryMuscle,
        notes: '',
        supersetId: null,
        restSec: null,
        sets: [this.units.blankSet()],
      });
    }
    this.touch();
    void this.loadPrevious();
  }

  /** Fetches "what I did last time" for exercises that do not have it yet. */
  async loadPrevious(): Promise<void> {
    const s = this.state();
    if (!s) return;
    const missing = s.exercises.filter((e) => e.previous === undefined);
    if (!missing.length) return;
    try {
      const previous = await this.api.previous([...new Set(missing.map((e) => e.exerciseId))]);
      for (const e of missing) e.previous = previous[e.exerciseId] ?? null;
      this.touch();
    } catch {
      /* offline: the workout works without it */
    }
  }

  discard(): void {
    this.state.set(null);
    this.setRest(null);
    this.touch();
  }

  // ---------- rest timer ----------

  private setRest(rest: Rest | null): void {
    this.rest.set(rest);
    if (rest) localStorage.setItem(REST_KEY, JSON.stringify(rest));
    else localStorage.removeItem(REST_KEY);
  }

  startRest(seconds: number): void {
    if (seconds <= 0) return;
    this.now.set(Date.now());
    this.setRest({ endsAt: Date.now() + seconds * 1000, total: seconds });
  }

  adjustRest(delta: number): void {
    const r = this.rest();
    if (!r) return;
    const endsAt = r.endsAt + delta * 1000;
    if (endsAt <= Date.now()) this.setRest(null);
    else this.setRest({ endsAt, total: Math.max(1, r.total + delta) });
    this.now.set(Date.now());
  }

  skipRest(): void {
    this.setRest(null);
  }

  /** Buzz and beep when the rest is over. */
  private restDone(): void {
    try {
      navigator.vibrate?.([200, 100, 200]);
      const Ctx = window.AudioContext ?? (window as any).webkitAudioContext;
      const ctx: AudioContext = new Ctx();
      for (const at of [0, 0.25]) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.frequency.value = 880;
        gain.gain.setValueAtTime(0.25, ctx.currentTime + at);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + at + 0.2);
        osc.connect(gain).connect(ctx.destination);
        osc.start(ctx.currentTime + at);
        osc.stop(ctx.currentTime + at + 0.2);
      }
      setTimeout(() => void ctx.close(), 1000);
    } catch {
      /* no sound on this device */
    }
  }

  // ---------- finishing ----------

  /** Sends a finished workout. With no signal it is kept on the phone and sent later. */
  async save(input: WorkoutInput): Promise<{ workout: Workout | null; queued: boolean }> {
    try {
      return { workout: await this.api.createWorkout(input), queued: false };
    } catch (err) {
      if (!isOffline(err)) throw err;
      this.setPending([...this.pending(), input]);
      return { workout: null, queued: true };
    }
  }

  private setPending(list: WorkoutInput[]): void {
    this.pending.set(list);
    localStorage.setItem(PENDING_KEY, JSON.stringify(list));
  }

  /** Uploads workouts that were finished without signal. Safe to call any time. */
  async flushPending(): Promise<number> {
    if (!this.auth.loggedIn()) return 0;
    let sent = 0;
    for (const input of [...this.pending()]) {
      try {
        await this.api.createWorkout(input);
      } catch (err) {
        if (isOffline(err)) break;
        // The server refused it for good (for example a deleted exercise): keep trying would never work.
      }
      this.setPending(this.pending().filter((p) => p !== input));
      sent++;
    }
    return sent;
  }
}
