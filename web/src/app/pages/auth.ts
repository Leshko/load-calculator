import { Component, inject, type OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Api, errorText } from '../core/api';
import { AuthService } from '../core/auth';
import { Icon } from '../shared/icon';

/** Log in, join with an invite link, or (on a brand-new server) create the first account. */
@Component({
  selector: 'app-auth',
  imports: [FormsModule, RouterLink, Icon],
  template: `
    <div class="page bare" style="max-width: 420px; padding-top: calc(env(safe-area-inset-top) + 48px)">
      <div class="eyebrow">Load</div>
      <h1 style="font-size: 34px; font-weight: 900; letter-spacing: -0.02em; line-height: 1.05; margin: 8px 0 28px">
        {{ mode() === 'login' ? 'Log your lifts.' : mode() === 'setup' ? 'Set up your gym log.' : 'Join the crew.' }}
      </h1>

      @if (mode() === 'setup') {
        <p class="muted mb">This server is brand new. The first account runs it and can invite everyone else.</p>
      }
      @if (mode() === 'join' && !invite()) {
        <p class="muted mb">You need an invite link from the person who runs this server.</p>
      }

      <form (ngSubmit)="submit()" class="card">
        @if (mode() !== 'login') {
          <label class="field">
            <span class="label">Your name</span>
            <input type="text" name="name" [(ngModel)]="name" autocomplete="name" maxlength="60" required />
          </label>
        }
        <label class="field">
          <span class="label">Username</span>
          <input type="text" name="username" [(ngModel)]="username" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false" maxlength="24" required />
        </label>
        <label class="field">
          <span class="label">Password</span>
          <input type="password" name="password" [(ngModel)]="password" [autocomplete]="mode() === 'login' ? 'current-password' : 'new-password'" required />
          @if (mode() !== 'login') {
            <div class="hint">At least 8 characters.</div>
          }
        </label>
        @if (mode() === 'join') {
          <label class="field">
            <span class="label">Invite code</span>
            <input type="text" name="invite" [(ngModel)]="invite" autocapitalize="none" autocomplete="off" />
          </label>
        }
        @if (error()) {
          <p class="error-text mb" role="alert">{{ error() }}</p>
        }
        <button class="btn primary block" type="submit" [disabled]="busy()">
          {{ mode() === 'login' ? 'Log in' : 'Create account' }}
        </button>
      </form>

      @if (mode() === 'login') {
        <p class="center muted mt-lg">Have an invite code? <button class="linkbtn" (click)="mode.set('join')">Create an account</button></p>
      } @else if (mode() === 'join') {
        <p class="center muted mt-lg">Already have an account? <button class="linkbtn" (click)="mode.set('login')">Log in</button></p>
      }
      <p class="center mt-lg"><a class="btn" routerLink="/calculator"><app-icon name="calculator" [size]="18" /> Just the plate calculator</a></p>
    </div>
  `,
})
export class AuthPage implements OnInit {
  private readonly api = inject(Api);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  protected readonly mode = signal<'login' | 'join' | 'setup'>('login');
  protected readonly name = signal('');
  protected readonly username = signal('');
  protected readonly password = signal('');
  protected readonly invite = signal('');
  protected readonly error = signal('');
  protected readonly busy = signal(false);

  async ngOnInit(): Promise<void> {
    const code = this.route.snapshot.queryParamMap.get('code');
    if (code) this.invite.set(code);
    if (this.route.snapshot.routeConfig?.path === 'join') this.mode.set('join');
    try {
      if ((await this.api.status()).needsSetup) this.mode.set('setup');
    } catch {
      /* offline: show the login form anyway */
    }
  }

  protected async submit(): Promise<void> {
    this.error.set('');
    this.busy.set(true);
    try {
      const session =
        this.mode() === 'login'
          ? await this.api.login(this.username().trim(), this.password())
          : await this.api.register({
              username: this.username().trim(),
              password: this.password(),
              name: this.name().trim(),
              ...(this.mode() === 'join' ? { inviteCode: this.invite().trim() } : {}),
            });
      this.auth.setSession(session.token, session.user);
      const next = sessionStorage.getItem('load.next');
      sessionStorage.removeItem('load.next');
      await this.router.navigateByUrl(next ?? '/');
    } catch (err) {
      this.error.set(errorText(err));
    } finally {
      this.busy.set(false);
    }
  }
}
