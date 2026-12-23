import { computed, Injectable, signal } from '@angular/core';
import type { Me } from './models';

const TOKEN_KEY = 'load.token';
const USER_KEY = 'load.user';

function read<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

/** Who is logged in on this phone. Kept in the browser so the app opens straight to the feed, even offline. */
@Injectable({ providedIn: 'root' })
export class AuthService {
  readonly token = signal<string | null>(localStorage.getItem(TOKEN_KEY));
  readonly user = signal<Me | null>(read<Me>(USER_KEY));
  readonly loggedIn = computed(() => !!this.token() && !!this.user());

  setSession(token: string, user: Me): void {
    localStorage.setItem(TOKEN_KEY, token);
    this.token.set(token);
    this.setUser(user);
  }

  setUser(user: Me): void {
    localStorage.setItem(USER_KEY, JSON.stringify(user));
    this.user.set(user);
  }

  clear(): void {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    this.token.set(null);
    this.user.set(null);
  }
}
