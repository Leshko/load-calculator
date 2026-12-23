import { Component, inject, input, linkedSignal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Api, errorText } from '../core/api';
import { fmtLength, timeAgo } from '../core/format';
import type { Workout } from '../core/models';
import { Ui } from '../core/ui';
import { Units } from '../core/units';
import { Avatar } from './avatar';
import { Icon } from './icon';

/** A workout as it appears in a feed or on a profile. */
@Component({
  selector: 'app-workout-card',
  imports: [RouterLink, Avatar, Icon],
  template: `
    @let w = item();
    <article class="wcard">
      <div class="body">
        <div class="hrow">
          <a [routerLink]="['/users', w.user.id]" [attr.aria-label]="w.user.name"><app-avatar [name]="w.user.name" [url]="w.user.avatarUrl" /></a>
          <a class="grow" [routerLink]="['/users', w.user.id]">
            <div class="bold ellipsis">{{ w.user.name }}</div>
            <div class="small muted">{{ ago(w.startedAt) }}</div>
          </a>
          @if (w.visibility === 'private') {
            <span class="chip"><app-icon name="lock" [size]="12" /> Only you</span>
          }
        </div>
        <a [routerLink]="['/workouts', w.id]" style="display: block">
          <h3>{{ w.title }}</h3>
          @if (w.description) {
            <p class="muted pre" style="display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden">{{ w.description }}</p>
          }
          <div class="stats" style="margin: 12px 0">
            <div class="stat"><div class="k">Time</div><div class="v">{{ length(w.durationSec) }}</div></div>
            <div class="stat"><div class="k">Volume</div><div class="v">{{ units.volume(w.volumeKg) }}</div></div>
            @if (w.prCount) {
              <div class="stat"><div class="k">Records</div><div class="v hrow" style="gap: 4px"><app-icon name="medal" [size]="16" class="gold" />{{ w.prCount }}</div></div>
            }
          </div>
          @for (e of w.exercises.slice(0, 3); track $index) {
            <div class="exline"><span class="n">{{ e.sets.length }} {{ e.sets.length === 1 ? 'set' : 'sets' }}</span><span class="ellipsis">{{ e.name }}</span></div>
          }
          @if (w.exercises.length > 3) {
            <div class="small muted" style="padding-top: 4px">See {{ w.exercises.length - 3 }} more {{ w.exercises.length - 3 === 1 ? 'exercise' : 'exercises' }}</div>
          }
        </a>
      </div>
      @if (w.photoUrls.length) {
        <a class="photos" [routerLink]="['/workouts', w.id]">
          @for (url of w.photoUrls; track url) {
            <img [src]="url" alt="Workout photo" loading="lazy" />
          }
        </a>
      }
      <div class="actions">
        <button [class.on]="w.liked" (click)="like()" [attr.aria-pressed]="w.liked" aria-label="Like">
          <app-icon name="heart" [fill]="w.liked" /> {{ w.likeCount || '' }}
        </button>
        <a [routerLink]="['/workouts', w.id]" fragment="comments" style="flex: 1; display: flex">
          <button aria-label="Comments" tabindex="-1"><app-icon name="comment" /> {{ w.commentCount || '' }}</button>
        </a>
        <button (click)="ui.share(w.title, '/workouts/' + w.id)" aria-label="Share"><app-icon name="share" /></button>
      </div>
    </article>
  `,
})
export class WorkoutCard {
  private readonly api = inject(Api);
  protected readonly ui = inject(Ui);
  protected readonly units = inject(Units);
  readonly workout = input.required<Workout>();
  /** A local copy so a like shows at once, without waiting for the server. */
  protected readonly item = linkedSignal(() => this.workout());
  protected readonly ago = timeAgo;
  protected readonly length = fmtLength;

  protected async like(): Promise<void> {
    const w = this.item();
    const liked = !w.liked;
    this.item.set({ ...w, liked, likeCount: w.likeCount + (liked ? 1 : -1) });
    try {
      await (liked ? this.api.like(w.id) : this.api.unlike(w.id));
    } catch (err) {
      this.item.set(w);
      this.ui.error(errorText(err));
    }
  }
}
