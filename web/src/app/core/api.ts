import { HttpClient, HttpErrorResponse, type HttpInterceptorFn } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, firstValueFrom, throwError } from 'rxjs';
import { AuthService } from './auth';
import type {
  Activity,
  AdminUser,
  Comment,
  Exercise,
  ExerciseStats,
  Folder,
  Me,
  Measurement,
  MuscleStats,
  Notice,
  Page,
  PreviousSets,
  Profile,
  Routine,
  RoutineInput,
  UserListItem,
  UserSummary,
  Workout,
  WorkoutInput,
} from './models';

/** Adds the login token to every request; a rejected token sends the user back to the login screen. */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const token = auth.token();
  const sent = token ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : req;
  return next(sent).pipe(
    catchError((err: HttpErrorResponse) => {
      if (err.status === 401 && token && !req.url.includes('/auth/login')) {
        auth.clear();
        void router.navigateByUrl('/login');
      }
      return throwError(() => err);
    }),
  );
};

/** The server's explanation of what went wrong, in words fit to show the user. */
export function errorText(err: unknown): string {
  if (err instanceof HttpErrorResponse) {
    if (err.status === 0) return 'No connection to the server.';
    const message = err.error?.message;
    if (Array.isArray(message)) return message.map((m: string) => m.replace(/^[\w.]+: /, '')).join(' ');
    if (typeof message === 'string') return message;
    return `Something went wrong (${err.status}).`;
  }
  return 'Something went wrong.';
}

export function isOffline(err: unknown): boolean {
  return err instanceof HttpErrorResponse && (err.status === 0 || err.status >= 502);
}

type Session = { token: string; user: Me };

@Injectable({ providedIn: 'root' })
export class Api {
  private readonly http = inject(HttpClient);

  private get<T>(url: string, params?: Record<string, string | number>): Promise<T> {
    return firstValueFrom(this.http.get<T>(`/api${url}`, { params }));
  }
  private post<T>(url: string, body: unknown = {}): Promise<T> {
    return firstValueFrom(this.http.post<T>(`/api${url}`, body));
  }
  private put<T>(url: string, body: unknown): Promise<T> {
    return firstValueFrom(this.http.put<T>(`/api${url}`, body));
  }
  private patch<T>(url: string, body: unknown): Promise<T> {
    return firstValueFrom(this.http.patch<T>(`/api${url}`, body));
  }
  private del(url: string): Promise<void> {
    return firstValueFrom(this.http.delete<void>(`/api${url}`));
  }
  private page(before?: number | null): Record<string, number> {
    return before ? { before } : {};
  }

  // accounts
  status = () => this.get<{ needsSetup: boolean }>('/auth/status');
  login = (username: string, password: string) => this.post<Session>('/auth/login', { username, password });
  register = (body: { username: string; password: string; name: string; inviteCode?: string }) =>
    this.post<Session>('/auth/register', body);
  me = () => this.get<Me>('/auth/me');
  changePassword = (current: string, next: string) => this.post<Session>('/auth/password', { current, next });
  updateMe = (patch: Partial<Me>) => this.patch<Me>('/users/me', patch);
  deleteMe = (password: string) => this.post<void>('/users/me/delete', { password });

  // people
  users = (q = '') => this.get<UserListItem[]>('/users', { q });
  profile = (id: number) => this.get<Profile>(`/users/${id}`);
  followers = (id: number) => this.get<UserListItem[]>(`/users/${id}/followers`);
  following = (id: number) => this.get<UserListItem[]>(`/users/${id}/following`);
  follow = (id: number) => this.post<{ followStatus: 'pending' | 'accepted' }>(`/users/${id}/follow`);
  unfollow = (id: number) => this.del(`/users/${id}/follow`);
  removeFollower = (id: number) => this.del(`/users/${id}/follower`);
  followRequests = () => this.get<{ id: number; user: UserSummary; createdAt: number }[]>('/follow-requests');
  acceptRequest = (id: number) => this.post<void>(`/follow-requests/${id}/accept`);
  declineRequest = (id: number) => this.del(`/follow-requests/${id}`);

  // exercises
  exercises = () => this.get<Exercise[]>('/exercises');
  createExercise = (body: Partial<Exercise>) => this.post<Exercise>('/exercises', body);
  updateExercise = (id: number, body: Partial<Exercise>) => this.put<Exercise>(`/exercises/${id}`, body);
  deleteExercise = (id: number) => this.del(`/exercises/${id}`);
  exerciseStats = (id: number, userId?: number) =>
    this.get<ExerciseStats>(`/exercises/${id}/stats`, userId ? { userId } : {});

  // routines
  routines = () => this.get<{ folders: Folder[]; routines: Routine[] }>('/routines');
  routine = (id: number) => this.get<Routine>(`/routines/${id}`);
  createRoutine = (body: RoutineInput) => this.post<Routine>('/routines', body);
  updateRoutine = (id: number, body: RoutineInput) => this.put<Routine>(`/routines/${id}`, body);
  deleteRoutine = (id: number) => this.del(`/routines/${id}`);
  copyRoutine = (id: number) => this.post<Routine>(`/routines/${id}/copy`);
  orderRoutines = (body: { folders: number[]; routines: { id: number; folderId: number | null }[] }) =>
    this.put<void>('/routines/order', body);
  createFolder = (name: string) => this.post<Folder>('/routines/folders', { name });
  renameFolder = (id: number, name: string) => this.patch<void>(`/routines/folders/${id}`, { name });
  deleteFolder = (id: number) => this.del(`/routines/folders/${id}`);

  // workouts
  feed = (before?: number | null) => this.get<Page<Workout>>('/feed', this.page(before));
  discover = (before?: number | null) => this.get<Page<Workout>>('/discover', this.page(before));
  workouts = (userId: number, before?: number | null) =>
    this.get<Page<Workout>>('/workouts', { userId, ...this.page(before) });
  workout = (id: number) => this.get<Workout>(`/workouts/${id}`);
  createWorkout = (body: WorkoutInput) => this.post<Workout>('/workouts', body);
  updateWorkout = (id: number, body: WorkoutInput) => this.put<Workout>(`/workouts/${id}`, body);
  deleteWorkout = (id: number) => this.del(`/workouts/${id}`);
  previous = (ids: number[]) =>
    this.get<Record<number, PreviousSets>>('/workouts/previous', { exerciseIds: ids.join(',') });
  like = (id: number) => this.post<void>(`/workouts/${id}/like`);
  unlike = (id: number) => this.del(`/workouts/${id}/like`);
  likers = (id: number) => this.get<UserSummary[]>(`/workouts/${id}/likes`);
  comments = (id: number) => this.get<Comment[]>(`/workouts/${id}/comments`);
  addComment = (id: number, text: string) => this.post<Comment>(`/workouts/${id}/comments`, { text });
  deleteComment = (id: number) => this.del(`/comments/${id}`);

  // statistics
  activity = (userId?: number) => this.get<Activity[]>('/stats/activity', userId ? { userId } : {});
  muscles = (from: number, to: number, userId?: number) =>
    this.get<MuscleStats>('/stats/muscles', { from, to, ...(userId ? { userId } : {}) });

  // body
  measurements = () => this.get<Measurement[]>('/measurements');
  createMeasurement = (body: Omit<Measurement, 'id'>) => this.post<Measurement>('/measurements', body);
  updateMeasurement = (id: number, body: Omit<Measurement, 'id'>) => this.put<Measurement>(`/measurements/${id}`, body);
  deleteMeasurement = (id: number) => this.del(`/measurements/${id}`);

  // notifications
  notifications = () => this.get<Notice[]>('/notifications');
  notificationSummary = () => this.get<{ unread: number; requests: number }>('/notifications/summary');
  markNotificationsRead = () => this.post<void>('/notifications/read');

  // photos, import, export
  upload = (dataUrl: string) => this.post<{ url: string }>('/uploads', { dataUrl });
  importWorkouts = (workouts: unknown[]) =>
    this.post<{ imported: number; skipped: number; exercisesCreated: number }>('/transfer/import', { workouts });
  exportWorkouts = () => this.get<Workout[]>('/transfer/export');

  // admin
  adminUsers = () => this.get<AdminUser[]>('/admin/users');
  invite = () => this.get<{ code: string }>('/admin/invite');
  newInvite = () => this.post<{ code: string }>('/admin/invite');
  resetPassword = (id: number) => this.post<{ password: string }>(`/admin/users/${id}/reset-password`);
  adminDeleteUser = (id: number) => this.del(`/admin/users/${id}`);
}
