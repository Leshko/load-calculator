import { inject } from '@angular/core';
import { type CanActivateFn, Router, type Routes } from '@angular/router';
import { AuthService } from './core/auth';

const loggedIn: CanActivateFn = (_route, state) => {
  const auth = inject(AuthService);
  if (auth.loggedIn()) return true;
  // Remember where they were going (a shared workout or routine link) for after login.
  if (state.url !== '/') sessionStorage.setItem('load.next', state.url);
  return inject(Router).parseUrl('/login');
};

const loggedOut: CanActivateFn = () => {
  return inject(AuthService).loggedIn() ? inject(Router).parseUrl('/') : true;
};

export const routes: Routes = [
  { path: 'login', canActivate: [loggedOut], loadComponent: () => import('./pages/auth').then((m) => m.AuthPage) },
  { path: 'join', canActivate: [loggedOut], loadComponent: () => import('./pages/auth').then((m) => m.AuthPage) },
  // The plate calculator on its own: no account needed, nothing sent to the server.
  { path: 'calculator', loadComponent: () => import('./pages/plates').then((m) => m.PlatesPage) },
  { path: 'active', canActivate: [loggedIn], loadComponent: () => import('./pages/active').then((m) => m.ActivePage) },
  { path: 'active/finish', canActivate: [loggedIn], loadComponent: () => import('./pages/finish').then((m) => m.FinishPage) },
  {
    path: '',
    canActivate: [loggedIn],
    loadComponent: () => import('./pages/shell').then((m) => m.Shell),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'feed' },
      { path: 'feed', loadComponent: () => import('./pages/feed').then((m) => m.FeedPage) },
      { path: 'workout', loadComponent: () => import('./pages/workout-tab').then((m) => m.WorkoutTab) },
      { path: 'profile', loadComponent: () => import('./pages/profile').then((m) => m.ProfilePage) },
      { path: 'users/:userId', loadComponent: () => import('./pages/profile').then((m) => m.ProfilePage) },
      { path: 'users/:userId/:list', loadComponent: () => import('./pages/people').then((m) => m.PeoplePage) },
      { path: 'people', loadComponent: () => import('./pages/people').then((m) => m.PeoplePage) },
      { path: 'notifications', loadComponent: () => import('./pages/notifications').then((m) => m.NotificationsPage) },
      { path: 'workouts/:id', loadComponent: () => import('./pages/workout-view').then((m) => m.WorkoutView) },
      { path: 'workouts/:id/edit', loadComponent: () => import('./pages/workout-edit').then((m) => m.WorkoutEdit) },
      { path: 'routines/new', loadComponent: () => import('./pages/routine-edit').then((m) => m.RoutineEdit) },
      { path: 'routines/:id', loadComponent: () => import('./pages/routine-view').then((m) => m.RoutineView) },
      { path: 'routines/:id/edit', loadComponent: () => import('./pages/routine-edit').then((m) => m.RoutineEdit) },
      { path: 'exercises', loadComponent: () => import('./pages/exercises').then((m) => m.ExercisesPage) },
      { path: 'exercises/:id', loadComponent: () => import('./pages/exercise-view').then((m) => m.ExerciseView) },
      { path: 'statistics', loadComponent: () => import('./pages/statistics').then((m) => m.StatisticsPage) },
      { path: 'calendar', loadComponent: () => import('./pages/calendar').then((m) => m.CalendarPage) },
      { path: 'measurements', loadComponent: () => import('./pages/measurements').then((m) => m.MeasurementsPage) },
      { path: 'plates', loadComponent: () => import('./pages/plates').then((m) => m.PlatesPage) },
      { path: 'settings', loadComponent: () => import('./pages/settings').then((m) => m.SettingsPage) },
    ],
  },
  { path: '**', redirectTo: '' },
];
