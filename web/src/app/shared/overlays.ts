import { Component, inject, signal } from '@angular/core';
import { Ui } from '../core/ui';
import { Icon } from './icon';

/** Draws the pop-ups that the Ui service asks for. Lives once, at the root of the app. */
@Component({
  selector: 'app-overlays',
  imports: [Icon],
  template: `
    <div class="toasts" aria-live="polite">
      @for (t of ui.toasts(); track t.id) {
        <div class="toast" [class.bad]="t.bad">{{ t.text }}</div>
      }
    </div>

    @if (ui.dialog(); as d) {
      @if (d.kind === 'sheet') {
        <div class="backdrop" (click)="ui.close(null)">
          <div class="sheet" role="menu" (click)="$event.stopPropagation()">
            @if (d.title) {
              <h3>{{ d.title }}</h3>
            }
            @for (a of d.actions; track a.key) {
              <button class="item" [class.danger]="a.danger" role="menuitem" (click)="ui.close(a.key)">
                @if (a.icon) {
                  <app-icon [name]="a.icon" />
                }
                <span>{{ a.label }}</span>
              </button>
            }
          </div>
        </div>
      } @else {
        <div class="backdrop mid" (click)="ui.close(d.kind === 'confirm' ? false : null)">
          <div class="dialog" role="dialog" aria-modal="true" (click)="$event.stopPropagation()">
            <h3>{{ d.title }}</h3>
            @if (d.text) {
              <p class="muted pre">{{ d.text }}</p>
            }
            @if (d.kind === 'prompt') {
              <input
                #box
                class="mt"
                [type]="d.password ? 'password' : 'text'"
                [value]="d.value ?? ''"
                [placeholder]="d.placeholder ?? ''"
                (input)="typed.set(box.value)"
                (keyup.enter)="ui.close(box.value)"
                autofocus
              />
              <div class="actions">
                <button class="btn quiet" (click)="ui.close(null)">Cancel</button>
                <button class="btn primary" (click)="ui.close(box.value)">{{ d.okLabel }}</button>
              </div>
            } @else {
              <div class="actions">
                <button class="btn quiet" (click)="ui.close(false)">Cancel</button>
                <button class="btn" [class.primary]="!d.danger" [class.danger]="d.danger" (click)="ui.close(true)">
                  {{ d.okLabel }}
                </button>
              </div>
            }
          </div>
        </div>
      }
    }
  `,
})
export class Overlays {
  protected readonly ui = inject(Ui);
  protected readonly typed = signal('');
}
