import { Component, computed, inject, input, type OnInit, signal } from '@angular/core';
import { Location } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ActiveWorkout } from '../core/active';
import { Api, errorText } from '../core/api';
import { AuthService } from '../core/auth';
import { fmtDateTime, fmtLength, timeAgo } from '../core/format';
import { type Comment, SET_TYPES, type SetValues, type UserSummary, type Workout } from '../core/models';
import { Ui } from '../core/ui';
import { Units } from '../core/units';
import { Avatar } from '../shared/avatar';
import { Icon } from '../shared/icon';

const PR_NAMES: Record<string, string> = {
  weight: 'Heaviest weight',
  '1rm': 'Best 1RM',
  volume: 'Best set volume',
  reps: 'Most reps',
  duration: 'Longest',
  distance: 'Farthest',
};

/** One finished workout in full: every set, records, photos, likes and comments. */
@Component({
  selector: 'app-workout-view',
  imports: [RouterLink, FormsModule, Avatar, Icon],
  template: `
    <div class="page">
      <div class="topbar">
        <button class="iconbtn" (click)="back()" aria-label="Back"><app-icon name="left" /></button>
        <h1>Workout</h1>
        @if (workout()) {
          <button class="iconbtn" (click)="share()" aria-label="Share workout"><app-icon name="share" /></button>
          <button class="iconbtn" (click)="menu()" aria-label="Workout options"><app-icon name="more" /></button>
        }
      </div>

      @if (workout(); as w) {
        @if (done()) {
          <div class="card mb center" style="border-color: var(--gold)">
            <div class="eyebrow">Workout saved</div>
            <div style="font-size: 22px; font-weight: 900; margin-top: 6px">Nice work.</div>
            @if (w.prCount) {
              <div class="mt hrow" style="justify-content: center"><app-icon name="medal" class="gold" /> <b>{{ w.prCount }} new personal {{ w.prCount === 1 ? 'record' : 'records' }}</b></div>
            }
          </div>
        }

        <a class="hrow" [routerLink]="['/users', w.user.id]">
          <app-avatar [name]="w.user.name" [url]="w.user.avatarUrl" [size]="44" />
          <div class="grow">
            <div class="bold">{{ w.user.name }}</div>
            <div class="small muted">{{ dateTime(w.startedAt) }}</div>
          </div>
          @if (w.visibility === 'private') {
            <span class="chip"><app-icon name="lock" [size]="12" /> Only you</span>
          }
        </a>
        <h2 style="font-size: 24px; font-weight: 900; margin-top: 12px">{{ w.title }}</h2>
        @if (w.description) {
          <p class="pre" style="margin-top: 4px">{{ w.description }}</p>
        }

        <div class="card mt">
          <div class="stats wrap">
            <div class="stat"><div class="k">Duration</div><div class="v">{{ length(w.durationSec) }}</div></div>
            <div class="stat"><div class="k">Volume</div><div class="v">{{ units.volume(w.volumeKg) }}</div></div>
            <div class="stat"><div class="k">Sets</div><div class="v">{{ w.setCount }}</div></div>
            @if (w.prCount) {
              <div class="stat"><div class="k">Records</div><div class="v hrow" style="gap: 4px"><app-icon name="medal" [size]="16" class="gold" />{{ w.prCount }}</div></div>
            }
          </div>
        </div>

        @if (w.photoUrls.length) {
          <div class="wcard mt"><div class="photos">
            @for (url of w.photoUrls; track url) {
              <img [src]="url" alt="Workout photo" />
            }
          </div></div>
        }

        <div class="section-title">Exercises</div>
        @for (e of w.exercises; track $index) {
          <div class="ex" [class.super]="e.supersetId !== null">
            <a class="ex-head" [routerLink]="['/exercises', e.exerciseId]"><span class="name">{{ e.name }}</span></a>
            @if (e.notes) {
              <p class="small muted pre" style="padding: 2px 4px 4px">{{ e.notes }}</p>
            }
            @for (s of e.sets; track $index) {
              <div class="hrow wrap" style="padding: 4px; row-gap: 4px">
                <span class="set-badge" [class]="s.type" style="display: flex; align-items: center; justify-content: center; width: 28px; height: 28px; flex-shrink: 0">{{ badge(e.sets, $index) }}</span>
                <span class="bold" style="white-space: nowrap">{{ units.describe(s, e.type) }}</span>
                @if (s.rpe) {
                  <span class="small muted">RPE {{ s.rpe }}</span>
                }
                <span class="grow"></span>
                @for (pr of s.prs ?? []; track pr) {
                  <span class="badge-pr"><app-icon name="medal" [size]="11" />{{ prName(pr) }}</span>
                }
              </div>
            }
          </div>
        }
        @if (!w.exercises.length) {
          <p class="muted">No exercises were logged.</p>
        }

        <div class="hrow mt" id="comments">
          <button class="btn" [style.color]="w.liked ? 'var(--gold)' : null" (click)="like()" [attr.aria-pressed]="w.liked">
            <app-icon name="heart" [fill]="w.liked" /> {{ w.liked ? 'Liked' : 'Like' }}
          </button>
          @if (w.likeCount) {
            <button class="linkbtn" style="color: var(--muted)" (click)="showLikers()">{{ w.likeCount }} {{ w.likeCount === 1 ? 'like' : 'likes' }}</button>
          }
        </div>

        <div class="section-title">Comments</div>
        @for (c of comments(); track c.id) {
          <div class="hrow" style="align-items: flex-start; margin-bottom: 12px">
            <a [routerLink]="['/users', c.user.id]" [attr.aria-label]="c.user.name"><app-avatar [name]="c.user.name" [url]="c.user.avatarUrl" [size]="32" /></a>
            <div class="grow">
              <div><b>{{ c.user.name }}</b>&ngsp;<span class="small muted">{{ ago(c.createdAt) }}</span></div>
              <div class="pre">{{ c.text }}</div>
            </div>
            @if (c.user.id === me() || w.user.id === me()) {
              <button class="iconbtn" (click)="deleteComment(c)" aria-label="Delete comment"><app-icon name="trash" [size]="16" /></button>
            }
          </div>
        }
        @if (!comments().length) {
          <p class="muted small mb">No comments yet.</p>
        }
        <form class="hrow" (ngSubmit)="addComment()">
          <input type="text" name="comment" [(ngModel)]="draft" placeholder="Write a comment…" maxlength="1000" autocomplete="off" />
          <button class="btn primary" type="submit" [disabled]="!draft().trim() || sending()">Post</button>
        </form>
      } @else if (missing()) {
        <div class="empty"><b>Workout not found</b>It was deleted, or it is private.</div>
      } @else {
        <div class="spinner"></div>
      }
    </div>

    @if (likers(); as list) {
      <div class="backdrop" (click)="likers.set(null)">
        <div class="sheet" (click)="$event.stopPropagation()">
          <h3>Liked by</h3>
          @for (u of list; track u.id) {
            <a class="item" [routerLink]="['/users', u.id]"><app-avatar [name]="u.name" [url]="u.avatarUrl" [size]="32" /><span>{{ u.name }}</span></a>
          }
        </div>
      </div>
    }
  `,
})
export class WorkoutView implements OnInit {
  private readonly api = inject(Api);
  private readonly auth = inject(AuthService);
  private readonly active = inject(ActiveWorkout);
  private readonly ui = inject(Ui);
  private readonly router = inject(Router);
  private readonly location = inject(Location);
  protected readonly units = inject(Units);
  protected readonly dateTime = fmtDateTime;
  protected readonly length = fmtLength;
  protected readonly ago = timeAgo;

  readonly id = input.required<string>();
  /** ?done=1 right after finishing, to celebrate. */
  readonly done = input<string>();

  protected readonly workout = signal<Workout | null>(null);
  protected readonly comments = signal<Comment[]>([]);
  protected readonly likers = signal<UserSummary[] | null>(null);
  protected readonly missing = signal(false);
  protected readonly draft = signal('');
  protected readonly sending = signal(false);
  protected readonly me = computed(() => this.auth.user()?.id);

  async ngOnInit(): Promise<void> {
    try {
      const [workout, comments] = await Promise.all([this.api.workout(Number(this.id())), this.api.comments(Number(this.id()))]);
      this.workout.set(workout);
      this.comments.set(comments);
    } catch {
      this.missing.set(true);
    }
  }

  protected back(): void {
    if (this.done()) void this.router.navigateByUrl('/feed');
    else this.location.back();
  }

  protected prName(key: string): string {
    return PR_NAMES[key] ?? key;
  }

  protected badge(sets: SetValues[], index: number): string {
    const set = sets[index];
    if (set.type !== 'normal') return SET_TYPES[set.type].short;
    return String(sets.slice(0, index + 1).filter((s) => s.type === 'normal').length);
  }

  protected share(): void {
    void this.ui.share(this.workout()!.title, `/workouts/${this.id()}`);
  }

  protected async like(): Promise<void> {
    const w = this.workout()!;
    const liked = !w.liked;
    this.workout.set({ ...w, liked, likeCount: w.likeCount + (liked ? 1 : -1) });
    try {
      await (liked ? this.api.like(w.id) : this.api.unlike(w.id));
    } catch (err) {
      this.workout.set(w);
      this.ui.error(errorText(err));
    }
  }

  protected async showLikers(): Promise<void> {
    try {
      this.likers.set(await this.api.likers(Number(this.id())));
    } catch (err) {
      this.ui.error(errorText(err));
    }
  }

  protected async addComment(): Promise<void> {
    const text = this.draft().trim();
    if (!text) return;
    this.sending.set(true);
    try {
      const comment = await this.api.addComment(Number(this.id()), text);
      this.comments.update((list) => [...list, comment]);
      this.draft.set('');
    } catch (err) {
      this.ui.error(errorText(err));
    } finally {
      this.sending.set(false);
    }
  }

  protected async deleteComment(c: Comment): Promise<void> {
    if (!(await this.ui.confirm('Delete this comment?', '', 'Delete', true))) return;
    try {
      await this.api.deleteComment(c.id);
      this.comments.update((list) => list.filter((x) => x.id !== c.id));
    } catch (err) {
      this.ui.error(errorText(err));
    }
  }

  protected async menu(): Promise<void> {
    const w = this.workout()!;
    const mine = w.user.id === this.me();
    const choice = await this.ui.sheet(w.title, [
      ...(mine ? [{ key: 'edit', label: 'Edit workout', icon: 'edit' }] : []),
      { key: 'again', label: 'Do this workout', icon: 'play' },
      { key: 'routine', label: 'Save as routine', icon: 'copy' },
      ...(mine ? [{ key: 'delete', label: 'Delete workout', icon: 'trash', danger: true }] : []),
    ]);
    if (choice === 'edit') {
      void this.router.navigate(['/workouts', w.id, 'edit']);
    } else if (choice === 'routine') {
      void this.router.navigate(['/routines/new'], { queryParams: { fromWorkout: w.id } });
    } else if (choice === 'again') {
      if (this.active.running()) {
        const ok = await this.ui.confirm('Replace the workout in progress?', 'The workout you have open will be discarded.', 'Discard and start', true);
        if (!ok) return;
      }
      if (!mine && w.exercises.some((e) => !e.name)) return;
      this.active.startFromWorkout(w);
      void this.router.navigateByUrl('/active');
    } else if (choice === 'delete') {
      if (!(await this.ui.confirm('Delete this workout?', 'This cannot be undone. Records it set go back to earlier workouts.', 'Delete', true))) return;
      try {
        await this.api.deleteWorkout(w.id);
        this.ui.toast('Workout deleted');
        await this.router.navigateByUrl('/profile', { replaceUrl: true });
      } catch (err) {
        this.ui.error(errorText(err));
      }
    }
  }
}
