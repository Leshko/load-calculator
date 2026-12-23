import { Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { SwUpdate } from '@angular/service-worker';
import { ActiveWorkout } from './core/active';
import { Overlays } from './shared/overlays';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, Overlays],
  template: `<router-outlet /><app-overlays />`,
})
export class App {
  private readonly updates = inject(SwUpdate);
  private readonly active = inject(ActiveWorkout);
  private updateReady = false;

  constructor() {
    if (!this.updates.isEnabled) return;
    // A new version is picked up quietly: it is applied the next time the app is brought back
    // to the front, and never in the middle of a workout.
    this.updates.versionUpdates.subscribe((event) => {
      if (event.type === 'VERSION_READY') this.updateReady = true;
    });
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState !== 'visible') return;
      if (this.updateReady && !this.active.running()) location.reload();
      else void this.updates.checkForUpdate().catch(() => undefined);
    });
  }
}
