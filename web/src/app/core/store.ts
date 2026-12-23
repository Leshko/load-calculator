import { computed, inject, Injectable, signal } from '@angular/core';
import { Api } from './api';
import type { Exercise, Folder, Routine } from './models';

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}
function write(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage full: the app still works, it just will not open offline */
  }
}

/**
 * The exercise library and the user's routines.
 * A copy is kept on the phone so a workout can be started in a gym with no signal.
 */
@Injectable({ providedIn: 'root' })
export class Store {
  private readonly api = inject(Api);
  readonly exercises = signal<Exercise[]>(read('load.exercises', []));
  readonly routines = signal<Routine[]>(read('load.routines', []));
  readonly folders = signal<Folder[]>(read('load.folders', []));
  readonly exerciseById = computed(() => new Map(this.exercises().map((e) => [e.id, e])));

  async loadExercises(): Promise<void> {
    try {
      const list = await this.api.exercises();
      this.exercises.set(list);
      write('load.exercises', list);
    } catch {
      /* offline: keep the saved copy */
    }
  }

  async loadRoutines(): Promise<void> {
    try {
      const { folders, routines } = await this.api.routines();
      this.folders.set(folders);
      this.routines.set(routines);
      write('load.folders', folders);
      write('load.routines', routines);
    } catch {
      /* offline: keep the saved copy */
    }
  }

  refresh(): Promise<void[]> {
    return Promise.all([this.loadExercises(), this.loadRoutines()]);
  }

  clear(): void {
    for (const key of ['load.exercises', 'load.routines', 'load.folders']) localStorage.removeItem(key);
    this.exercises.set([]);
    this.routines.set([]);
    this.folders.set([]);
  }
}
