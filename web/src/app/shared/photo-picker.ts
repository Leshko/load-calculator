import { Component, inject, input, model, signal } from '@angular/core';
import { Api, errorText } from '../core/api';
import { shrinkImage } from '../core/images';
import { Ui } from '../core/ui';
import { Icon } from './icon';

/** A strip of photos with an add button. Photos are shrunk on the phone, then uploaded straight away. */
@Component({
  selector: 'app-photo-picker',
  imports: [Icon],
  template: `
    <div class="hrow wrap">
      @for (url of urls(); track url) {
        <div style="position: relative">
          <img [src]="url" alt="" style="width: 76px; height: 76px; object-fit: cover; border-radius: 10px" />
          <button (click)="remove(url)" aria-label="Remove photo" style="position: absolute; top: -6px; right: -6px; width: 24px; height: 24px; border-radius: 50%; border: 0; background: var(--text); color: var(--bg); display: flex; align-items: center; justify-content: center">
            <app-icon name="x" [size]="14" />
          </button>
        </div>
      }
      @if (urls().length < max()) {
        <label style="width: 76px; height: 76px; border-radius: 10px; border: 1px dashed var(--line-strong); display: flex; flex-direction: column; align-items: center; justify-content: center; color: var(--muted); font-size: 11px; cursor: pointer">
          @if (busy()) {
            <div class="spinner" style="margin: 0"></div>
          } @else {
            <app-icon name="camera" /> Add photo
          }
          <input type="file" accept="image/*" hidden (change)="add($event)" />
        </label>
      }
    </div>
  `,
})
export class PhotoPicker {
  private readonly api = inject(Api);
  private readonly ui = inject(Ui);
  readonly urls = model<string[]>([]);
  readonly max = input(4);
  protected readonly busy = signal(false);

  protected async add(event: Event): Promise<void> {
    const box = event.target as HTMLInputElement;
    const file = box.files?.[0];
    box.value = '';
    if (!file) return;
    this.busy.set(true);
    try {
      const { url } = await this.api.upload(await shrinkImage(file));
      this.urls.update((list) => [...list, url]);
    } catch (err) {
      this.ui.error(err instanceof Error ? 'That picture could not be read.' : errorText(err));
    } finally {
      this.busy.set(false);
    }
  }

  protected remove(url: string): void {
    this.urls.update((list) => list.filter((u) => u !== url));
  }
}
