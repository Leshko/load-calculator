import { Component, inject, type OnInit, signal } from '@angular/core';
import { Location } from '@angular/common';
import { Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { ActiveWorkout } from '../core/active';
import { Api, errorText } from '../core/api';
import { AuthService } from '../core/auth';
import { dayKey, fmtDate, timeAgo } from '../core/format';
import { parseHevyCsv, toHevyCsv } from '../core/hevy';
import { shrinkImage } from '../core/images';
import type { AdminUser, Me } from '../core/models';
import { Store } from '../core/store';
import { Ui } from '../core/ui';
import { Avatar } from '../shared/avatar';
import { Icon } from '../shared/icon';

const REST_CHOICES = [0, 30, 45, 60, 90, 120, 150, 180, 240, 300];

/** Profile, units, moving data in and out, the password, and (for the owner) who is allowed in. */
@Component({
  selector: 'app-settings',
  imports: [FormsModule, Avatar, Icon],
  template: `
    <div class="page">
      <div class="topbar">
        <button class="iconbtn" (click)="location.back()" aria-label="Back"><app-icon name="left" /></button>
        <h1>Settings</h1>
      </div>

      @if (auth.user(); as me) {
        <div class="section-title">Profile</div>
        <div class="card">
          <div class="hrow" style="margin-bottom: 14px">
            <app-avatar [name]="me.name" [url]="me.avatarUrl" [size]="64" />
            <div class="grow">
              <label class="btn sm">
                @if (photoBusy()) {
                  Uploading…
                } @else {
                  <app-icon name="camera" [size]="16" /> Change photo
                }
                <input type="file" accept="image/*" hidden (change)="setPhoto($event)" />
              </label>
              @if (me.avatarUrl) {
                <button class="btn sm ghost" (click)="save({ avatarUrl: null })">Remove</button>
              }
              <div class="tiny muted" style="margin-top: 6px">&#64;{{ me.username }}</div>
            </div>
          </div>
          <label class="field"><span class="label">Name</span><input type="text" maxlength="60" [(ngModel)]="name" /></label>
          <label class="field"><span class="label">Bio</span><textarea rows="2" maxlength="300" [(ngModel)]="bio" placeholder="A line about you"></textarea></label>
          <button class="btn primary block" [disabled]="!name.trim() || (name.trim() === me.name && bio === me.bio)" (click)="save({ name: name.trim(), bio: bio }, 'Profile saved')">Save profile</button>
        </div>

        <div class="card">
          <label class="hrow">
            <div class="grow">
              <div class="bold">Private profile</div>
              <div class="small muted">People must ask to follow you before they can see your workouts.</div>
            </div>
            <input type="checkbox" class="switch" [ngModel]="me.isPrivate" (ngModelChange)="save({ isPrivate: $event })" aria-label="Private profile" />
          </label>
        </div>

        <div class="section-title">Units</div>
        <div class="card">
          <div class="hrow" style="margin-bottom: 12px">
            <span class="grow bold">Weight</span>
            <div class="seg" style="width: 150px">
              <button [class.on]="me.weightUnit === 'lb'" (click)="save({ weightUnit: 'lb' })">lb</button>
              <button [class.on]="me.weightUnit === 'kg'" (click)="save({ weightUnit: 'kg' })">kg</button>
            </div>
          </div>
          <div class="hrow" style="margin-bottom: 12px">
            <span class="grow bold">Distance</span>
            <div class="seg" style="width: 150px">
              <button [class.on]="me.distanceUnit === 'mi'" (click)="save({ distanceUnit: 'mi' })">miles</button>
              <button [class.on]="me.distanceUnit === 'km'" (click)="save({ distanceUnit: 'km' })">km</button>
            </div>
          </div>
          <div class="hrow">
            <span class="grow bold">Body measurements</span>
            <div class="seg" style="width: 150px">
              <button [class.on]="me.sizeUnit === 'in'" (click)="save({ sizeUnit: 'in' })">in</button>
              <button [class.on]="me.sizeUnit === 'cm'" (click)="save({ sizeUnit: 'cm' })">cm</button>
            </div>
          </div>
        </div>

        <div class="section-title">Workouts</div>
        <div class="card">
          <label class="hrow">
            <div class="grow">
              <div class="bold">Default rest timer</div>
              <div class="small muted">Used for exercises that have no rest time of their own.</div>
            </div>
            <select style="width: 110px" [ngModel]="me.defaultRestSec" (ngModelChange)="save({ defaultRestSec: +$event })" aria-label="Default rest timer">
              @for (s of restChoices; track s) {
                <option [ngValue]="s">{{ restLabel(s) }}</option>
              }
              @if (!restChoices.includes(me.defaultRestSec)) {
                <option [ngValue]="me.defaultRestSec">{{ restLabel(me.defaultRestSec) }}</option>
              }
            </select>
          </label>
        </div>

        <div class="section-title">Your data</div>
        <div class="card">
          <div class="bold">Bring your history from Hevy</div>
          <p class="small muted" style="margin: 4px 0 12px">In Hevy: Profile → Settings → Export &amp; Import Data → Export Workouts. Then choose that file here. Importing the same file twice is safe; workouts already here are skipped.</p>
          @if (importing(); as p) {
            <div class="small bold">Importing… {{ p.done }} of {{ p.total }} workouts</div>
            <div style="height: 6px; border-radius: 3px; background: var(--line); margin-top: 8px; overflow: hidden">
              <div style="height: 100%; background: var(--gold)" [style.width.%]="(p.done / p.total) * 100"></div>
            </div>
          } @else {
            <label class="btn block"><app-icon name="upload" [size]="18" /> Choose Hevy CSV file<input type="file" accept=".csv,text/csv,text/plain" hidden (change)="importFile($event)" /></label>
          }
          @if (importResult(); as r) {
            <div class="small mt" style="color: var(--green)">{{ r }}</div>
          }
          <hr class="divider" />
          <div class="bold">Download your workouts</div>
          <p class="small muted" style="margin: 4px 0 12px">A spreadsheet file (CSV) of every set you have logged, in the same layout Hevy uses.</p>
          <button class="btn block" [disabled]="exporting()" (click)="exportFile(me)"><app-icon name="download" [size]="18" /> {{ exporting() ? 'Preparing…' : 'Download CSV' }}</button>
        </div>

        @if (me.isAdmin) {
          <div class="section-title">Your server</div>
          <div class="card">
            <div class="bold">Invite a friend</div>
            <p class="small muted" style="margin: 4px 0 12px">Send this link. Anyone who has it can create an account, so make a new one if it gets out. Old links stop working.</p>
            @if (inviteCode(); as code) {
              <input type="text" readonly [value]="inviteLink(code)" (focus)="$any($event.target).select()" aria-label="Invite link" />
              <div class="hrow mt">
                <button class="btn primary grow" (click)="shareInvite(code)"><app-icon name="share" [size]="18" /> Share link</button>
                <button class="btn" (click)="newInvite()">New link</button>
              </div>
            } @else {
              <div class="spinner"></div>
            }
          </div>
          <div class="card">
            <div class="bold mb">People ({{ people().length }})</div>
            @for (u of people(); track u.id) {
              <div class="hrow" style="padding: 8px 0; border-top: 1px solid var(--line)">
                <app-avatar [name]="u.name" [url]="u.avatarUrl" [size]="36" />
                <div class="grow" style="min-width: 0">
                  <div class="bold">{{ u.name }} @if (u.isAdmin) { <span class="tiny muted">· owner</span> }</div>
                  <div class="tiny muted">&#64;{{ u.username }} · {{ u.workouts }} {{ u.workouts === 1 ? 'workout' : 'workouts' }}{{ u.lastWorkoutAt ? ' · last ' + ago(u.lastWorkoutAt) : '' }}</div>
                </div>
                @if (u.id !== me.id) {
                  <button class="iconbtn" (click)="manage(u)" [attr.aria-label]="'Manage ' + u.name"><app-icon name="more" /></button>
                }
              </div>
            }
          </div>
        }

        <div class="section-title">Account</div>
        <div class="list">
          <button class="item" (click)="changePassword()"><app-icon name="lock" class="lead" /><span class="title grow">Change password</span><app-icon name="right" class="muted" /></button>
          <button class="item" (click)="logout()"><app-icon name="logout" class="lead" /><span class="title grow">Log out</span></button>
          <button class="item" style="color: var(--red)" (click)="deleteAccount()"><app-icon name="trash" class="lead" /><span class="title grow">Delete account</span></button>
        </div>
        <p class="tiny muted center mt">Member since {{ date(me.createdAt) }}</p>
      }
    </div>
  `,
})
export class SettingsPage implements OnInit {
  private readonly api = inject(Api);
  private readonly ui = inject(Ui);
  private readonly store = inject(Store);
  private readonly active = inject(ActiveWorkout);
  private readonly router = inject(Router);
  protected readonly auth = inject(AuthService);
  protected readonly location = inject(Location);
  protected readonly restChoices = REST_CHOICES;

  protected name = this.auth.user()?.name ?? '';
  protected bio = this.auth.user()?.bio ?? '';
  protected readonly photoBusy = signal(false);
  protected readonly importing = signal<{ done: number; total: number } | null>(null);
  protected readonly importResult = signal('');
  protected readonly exporting = signal(false);
  protected readonly inviteCode = signal('');
  protected readonly people = signal<AdminUser[]>([]);

  ngOnInit(): void {
    if (this.auth.user()?.isAdmin) void this.loadAdmin();
  }

  protected restLabel(sec: number): string {
    if (!sec) return 'Off';
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return m ? (s ? `${m} min ${s} s` : `${m} min`) : `${s} s`;
  }
  protected date(ms: number): string {
    return fmtDate(ms);
  }
  protected ago(ms: number): string {
    return timeAgo(ms);
  }
  protected inviteLink(code: string): string {
    return `${location.origin}/join?code=${code}`;
  }

  protected async save(patch: Partial<Me>, done = ''): Promise<void> {
    try {
      this.auth.setUser(await this.api.updateMe(patch));
      if (done) this.ui.toast(done);
    } catch (err) {
      this.ui.error(errorText(err));
    }
  }

  protected async setPhoto(event: Event): Promise<void> {
    const box = event.target as HTMLInputElement;
    const file = box.files?.[0];
    box.value = '';
    if (!file) return;
    this.photoBusy.set(true);
    try {
      const { url } = await this.api.upload(await shrinkImage(file, 512));
      await this.save({ avatarUrl: url });
    } catch (err) {
      this.ui.error(err instanceof Error ? 'That picture could not be read.' : errorText(err));
    } finally {
      this.photoBusy.set(false);
    }
  }

  // ---- data in and out

  protected async importFile(event: Event): Promise<void> {
    const box = event.target as HTMLInputElement;
    const file = box.files?.[0];
    box.value = '';
    if (!file) return;
    this.importResult.set('');
    let workouts;
    try {
      workouts = parseHevyCsv(await file.text());
    } catch (err) {
      this.ui.error(err instanceof Error ? err.message : 'That file could not be read.');
      return;
    }
    if (!workouts.length) {
      this.ui.error('No workouts were found in that file.');
      return;
    }
    // Oldest first, so records are awarded in the order they really happened.
    workouts.sort((a, b) => a.startedAt - b.startedAt);
    const total = { imported: 0, skipped: 0, exercisesCreated: 0 };
    this.importing.set({ done: 0, total: workouts.length });
    try {
      for (let i = 0; i < workouts.length; i += 100) {
        const result = await this.api.importWorkouts(workouts.slice(i, i + 100));
        total.imported += result.imported;
        total.skipped += result.skipped;
        total.exercisesCreated += result.exercisesCreated;
        this.importing.set({ done: Math.min(i + 100, workouts.length), total: workouts.length });
      }
      const bits = [`${total.imported} ${total.imported === 1 ? 'workout' : 'workouts'} imported`];
      if (total.skipped) bits.push(`${total.skipped} already here`);
      if (total.exercisesCreated) bits.push(`${total.exercisesCreated} custom ${total.exercisesCreated === 1 ? 'exercise' : 'exercises'} added`);
      this.importResult.set(bits.join(' · '));
      void this.store.loadExercises();
    } catch (err) {
      this.ui.error(`${errorText(err)} ${total.imported ? total.imported + ' workouts made it in; choose the file again to finish.' : ''}`);
    } finally {
      this.importing.set(null);
    }
  }

  protected async exportFile(me: Me): Promise<void> {
    this.exporting.set(true);
    try {
      const csv = toHevyCsv(await this.api.exportWorkouts(), me.weightUnit, me.distanceUnit);
      const link = document.createElement('a');
      link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
      link.download = `load-workouts-${dayKey(Date.now())}.csv`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
    } catch (err) {
      this.ui.error(errorText(err));
    } finally {
      this.exporting.set(false);
    }
  }

  // ---- account

  protected async changePassword(): Promise<void> {
    const current = await this.ui.prompt('Current password', '', 'Current password', 'Next', true);
    if (!current) return;
    const next = await this.ui.prompt('New password', '', 'At least 8 characters', 'Change', true);
    if (!next) return;
    try {
      const session = await this.api.changePassword(current, next);
      this.auth.setSession(session.token, session.user);
      this.ui.toast('Password changed. Other devices are logged out.');
    } catch (err) {
      this.ui.error(errorText(err));
    }
  }

  private leave(): void {
    this.active.discard();
    this.store.clear();
    this.auth.clear();
    void this.router.navigateByUrl('/login');
  }

  protected async logout(): Promise<void> {
    const waiting = this.active.pending().length;
    const warning = this.active.running()
      ? 'The workout you have in progress will be thrown away.'
      : waiting
        ? `${waiting} finished ${waiting === 1 ? 'workout has' : 'workouts have'} not uploaded yet and would be lost.`
        : '';
    if (!(await this.ui.confirm('Log out?', warning, 'Log out', !!warning))) return;
    this.leave();
  }

  protected async deleteAccount(): Promise<void> {
    if (!(await this.ui.confirm('Delete your account?', 'Every workout, routine, measurement and photo of yours is removed for good. This cannot be undone.', 'Continue', true))) return;
    const password = await this.ui.prompt('Type your password to delete everything', '', 'Password', 'Delete account', true);
    if (!password) return;
    try {
      await this.api.deleteMe(password);
      this.leave();
    } catch (err) {
      this.ui.error(errorText(err));
    }
  }

  // ---- the owner's tools

  private async loadAdmin(): Promise<void> {
    try {
      const [invite, people] = await Promise.all([this.api.invite(), this.api.adminUsers()]);
      this.inviteCode.set(invite.code);
      this.people.set(people);
    } catch (err) {
      this.ui.error(errorText(err));
    }
  }

  protected async shareInvite(code: string): Promise<void> {
    const url = this.inviteLink(code);
    try {
      if (navigator.share) await navigator.share({ title: 'Join me on Load', url });
      else await this.ui.copy(url, 'Link copied');
    } catch {
      /* share menu closed */
    }
  }

  protected async newInvite(): Promise<void> {
    if (!(await this.ui.confirm('Make a new invite link?', 'The current link stops working straight away.', 'New link'))) return;
    try {
      this.inviteCode.set((await this.api.newInvite()).code);
    } catch (err) {
      this.ui.error(errorText(err));
    }
  }

  protected async manage(u: AdminUser): Promise<void> {
    const choice = await this.ui.sheet(u.name, [
      { key: 'reset', label: 'Reset password', icon: 'lock' },
      { key: 'remove', label: 'Remove from server', icon: 'trash', danger: true },
    ]);
    try {
      if (choice === 'reset') {
        if (!(await this.ui.confirm(`Reset ${u.name}'s password?`, 'They get a temporary password that you pass on to them.', 'Reset'))) return;
        const { password } = await this.api.resetPassword(u.id);
        if (await this.ui.confirm('Temporary password', `${password}\n\nGive this to ${u.name}. They can change it in Settings.`, 'Copy')) {
          await this.ui.copy(password);
        }
      } else if (choice === 'remove') {
        if (!(await this.ui.confirm(`Remove ${u.name}?`, 'Their account and everything they logged is deleted for good.', 'Remove', true))) return;
        await this.api.adminDeleteUser(u.id);
        this.people.update((list) => list.filter((x) => x.id !== u.id));
      }
    } catch (err) {
      this.ui.error(errorText(err));
    }
  }
}
