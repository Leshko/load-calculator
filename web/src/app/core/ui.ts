import { Injectable, signal } from '@angular/core';

export interface SheetAction {
  key: string;
  label: string;
  icon?: string;
  danger?: boolean;
}

interface Dialog {
  kind: 'confirm' | 'sheet' | 'prompt';
  title: string;
  text?: string;
  okLabel?: string;
  danger?: boolean;
  actions?: SheetAction[];
  value?: string;
  placeholder?: string;
  password?: boolean;
  resolve: (value: any) => void;
}

/** Small pop-ups shared by every screen: messages, "are you sure?" questions, menus. */
@Injectable({ providedIn: 'root' })
export class Ui {
  readonly toasts = signal<{ id: number; text: string; bad: boolean }[]>([]);
  readonly dialog = signal<Dialog | null>(null);
  private nextId = 1;

  toast(text: string, bad = false): void {
    const id = this.nextId++;
    this.toasts.update((t) => [...t, { id, text, bad }]);
    setTimeout(() => this.toasts.update((t) => t.filter((x) => x.id !== id)), bad ? 5000 : 2800);
  }
  error(text: string): void {
    this.toast(text, true);
  }

  confirm(title: string, text = '', okLabel = 'OK', danger = false): Promise<boolean> {
    return new Promise((resolve) => this.dialog.set({ kind: 'confirm', title, text, okLabel, danger, resolve }));
  }

  /** A menu that slides up from the bottom. Resolves with the chosen key, or null when dismissed. */
  sheet(title: string, actions: SheetAction[]): Promise<string | null> {
    return new Promise((resolve) => this.dialog.set({ kind: 'sheet', title, actions, resolve }));
  }

  prompt(title: string, value = '', placeholder = '', okLabel = 'Save', password = false): Promise<string | null> {
    return new Promise((resolve) =>
      this.dialog.set({ kind: 'prompt', title, value, placeholder, okLabel, password, resolve }),
    );
  }

  close(result: unknown): void {
    const d = this.dialog();
    this.dialog.set(null);
    d?.resolve(result);
  }

  /** Shares a link with the phone's share menu, or copies it where there is none. */
  async share(title: string, path: string): Promise<void> {
    const url = location.origin + path;
    try {
      if (navigator.share) {
        await navigator.share({ title, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      this.toast('Link copied');
    } catch {
      /* the user closed the share menu */
    }
  }

  async copy(text: string, done = 'Copied'): Promise<void> {
    try {
      await navigator.clipboard.writeText(text);
      this.toast(done);
    } catch {
      this.error('Could not copy. Select and copy it by hand.');
    }
  }
}
