import { Component, computed, input } from '@angular/core';

/** A person's picture, or their initial on a coloured disc when they have none. */
@Component({
  selector: 'app-avatar',
  template: `
    @if (url()) {
      <img [src]="url()" alt="" [style.width.px]="size()" [style.height.px]="size()" />
    } @else {
      <span [style.width.px]="size()" [style.height.px]="size()" [style.fontSize.px]="size() * 0.42" [style.background]="color()">{{
        initial()
      }}</span>
    }
  `,
  styles: `
    :host { display: inline-flex; flex-shrink: 0; }
    img, span { border-radius: 50%; object-fit: cover; }
    span { display: flex; align-items: center; justify-content: center; font-weight: 800; color: #14181c; }
  `,
})
export class Avatar {
  readonly name = input('');
  readonly url = input<string | null | undefined>(null);
  readonly size = input(40);
  protected readonly initial = computed(() => (this.name().trim()[0] ?? '?').toUpperCase());
  protected readonly color = computed(() => {
    const hues = ['#E8B923', '#6FB1A0', '#8AA4D6', '#D69A8A', '#B79AD6', '#9BC27A'];
    let sum = 0;
    for (const ch of this.name()) sum += ch.charCodeAt(0);
    return hues[sum % hues.length];
  });
}
