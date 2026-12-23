import { Component, inject, type OnInit } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { ActiveWorkout } from '../core/active';
import { Api } from '../core/api';
import { AuthService } from '../core/auth';
import { fmtClock } from '../core/format';
import { Store } from '../core/store';
import { Ui } from '../core/ui';
import { Icon } from '../shared/icon';

/** The frame around every signed-in screen: bottom tabs, and a bar for the workout in progress. */
@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, Icon],
  template: `
    <router-outlet />

    @if (active.running()) {
      <div class="livebar">
        <div class="in">
          <a class="grow" routerLink="/active">
            <div class="bold ellipsis">{{ active.state()!.title }}</div>
            <div class="small gold">Workout in progress · {{ clock(active.elapsedSec()) }}</div>
          </a>
          <a class="btn primary sm" routerLink="/active"><app-icon name="play" [size]="14" [fill]="true" /> Resume</a>
        </div>
      </div>
    }

    <div class="tabbar">
      <nav aria-label="Main">
        <a routerLink="/feed" routerLinkActive="on"><app-icon name="home" [size]="22" /><span>Home</span></a>
        <a routerLink="/workout" routerLinkActive="on"><app-icon name="dumbbell" [size]="22" /><span>Workout</span></a>
        <a routerLink="/profile" routerLinkActive="on"><app-icon name="user" [size]="22" /><span>Profile</span></a>
      </nav>
    </div>
  `,
})
export class Shell implements OnInit {
  protected readonly active = inject(ActiveWorkout);
  private readonly api = inject(Api);
  private readonly auth = inject(AuthService);
  private readonly store = inject(Store);
  private readonly ui = inject(Ui);
  protected readonly clock = fmtClock;

  async ngOnInit(): Promise<void> {
    void this.store.refresh();
    try {
      this.auth.setUser(await this.api.me());
    } catch {
      /* offline: carry on with what the phone remembers */
    }
    const sent = await this.active.flushPending();
    if (sent) this.ui.toast(sent === 1 ? 'Your saved workout was uploaded' : `${sent} saved workouts were uploaded`);
  }
}
