import { Component, inject } from '@angular/core';
import { Location } from '@angular/common';
import { Router } from '@angular/router';
import type { Exercise } from '../core/models';
import { ExercisePicker } from '../shared/exercise-picker';

/** The exercise library: browse, search, create your own, tap one for its history and records. */
@Component({
  selector: 'app-exercises',
  imports: [ExercisePicker],
  template: `<app-exercise-picker [multiple]="false" [browse]="true" (picked)="open($event)" (closed)="location.back()" />`,
})
export class ExercisesPage {
  private readonly router = inject(Router);
  protected readonly location = inject(Location);

  protected open(list: Exercise[]): void {
    if (list[0]) void this.router.navigate(['/exercises', list[0].id]);
  }
}
