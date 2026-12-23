import { Component, computed, inject, type OnInit, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { ActiveWorkout } from '../core/active';
import { Api, errorText } from '../core/api';
import type { Folder, Routine } from '../core/models';
import { Store } from '../core/store';
import { Ui } from '../core/ui';
import { Icon } from '../shared/icon';

/** The middle tab: start a workout, and keep routines in order. */
@Component({
  selector: 'app-workout-tab',
  imports: [RouterLink, Icon],
  template: `
    <div class="page">
      <div class="topbar"><div class="eyebrow">Workout</div></div>

      <div class="section-title" style="margin-top: 4px">Quick start</div>
      <button class="btn primary block" (click)="startEmpty()"><app-icon name="plus" /> Start empty workout</button>

      <div class="hrow" style="margin-top: 22px">
        <div class="section-title grow" style="margin: 0 2px">Routines</div>
        <button class="btn sm" (click)="newFolder()"><app-icon name="folder" [size]="16" /> Folder</button>
        <a class="btn sm" routerLink="/routines/new"><app-icon name="plus" [size]="16" /> Routine</a>
      </div>

      @if (!store.routines().length && !store.folders().length) {
        <div class="card mt empty">
          <b>No routines yet</b>
          A routine is a workout you plan once and repeat: the exercises, sets and target numbers.
          <div class="mt"><a class="btn" routerLink="/routines/new">Create your first routine</a></div>
        </div>
      }

      @for (group of groups(); track group.folder?.id ?? 0) {
        @if (group.folder; as f) {
          <div class="hrow" style="margin: 18px 0 8px">
            <button class="hrow grow bold" style="background: none; border: 0; padding: 4px 0; text-align: left" (click)="toggle(f.id)" [attr.aria-expanded]="!closed().has(f.id)">
              <app-icon [name]="closed().has(f.id) ? 'right' : 'down'" [size]="18" />
              <span class="ellipsis">{{ f.name }}</span>
              <span class="muted small">({{ group.routines.length }})</span>
            </button>
            <button class="iconbtn" (click)="folderMenu(f)" [attr.aria-label]="'Options for folder ' + f.name"><app-icon name="more" /></button>
          </div>
        } @else if (store.folders().length && group.routines.length) {
          <div class="bold" style="margin: 18px 0 8px">My routines</div>
        } @else {
          <div style="height: 12px"></div>
        }
        @if (!group.folder || !closed().has(group.folder.id)) {
          @for (r of group.routines; track r.id) {
            <div class="card" style="margin-bottom: 10px">
              <div class="hrow">
                <a class="grow" [routerLink]="['/routines', r.id]">
                  <div class="bold ellipsis" style="font-size: 16px">{{ r.title }}</div>
                  <div class="small muted" style="display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden">{{ preview(r) }}</div>
                </a>
                <button class="iconbtn" (click)="routineMenu(r, group.routines)" [attr.aria-label]="'Options for ' + r.title"><app-icon name="more" /></button>
              </div>
              <button class="btn primary block mt" (click)="start(r)">Start routine</button>
            </div>
          }
          @if (group.folder && !group.routines.length) {
            <p class="muted small" style="padding: 0 4px 8px">Empty folder. Use a routine's menu to move it here.</p>
          }
        }
      }

      <div class="section-title">More</div>
      <div class="list">
        <a class="item" routerLink="/exercises"><app-icon name="list" class="lead" /><span class="title grow">Exercise library</span><app-icon name="right" class="muted" /></a>
        <a class="item" routerLink="/plates"><app-icon name="calculator" class="lead" /><span class="title grow">Plate calculator</span><app-icon name="right" class="muted" /></a>
      </div>
    </div>
  `,
})
export class WorkoutTab implements OnInit {
  protected readonly store = inject(Store);
  private readonly active = inject(ActiveWorkout);
  private readonly api = inject(Api);
  private readonly ui = inject(Ui);
  private readonly router = inject(Router);
  protected readonly closed = signal(new Set<number>(JSON.parse(localStorage.getItem('load.closedFolders') ?? '[]')));

  protected readonly groups = computed(() => {
    const routines = this.store.routines();
    const folderIds = new Set(this.store.folders().map((f) => f.id));
    const loose = routines.filter((r) => r.folderId === null || !folderIds.has(r.folderId));
    return [
      { folder: null as Folder | null, routines: loose },
      ...this.store.folders().map((folder) => ({ folder, routines: routines.filter((r) => r.folderId === folder.id) })),
    ];
  });

  ngOnInit(): void {
    void this.store.loadRoutines();
  }

  protected preview(r: Routine): string {
    return r.exercises.map((e) => e.name).join(', ') || 'No exercises yet';
  }

  protected toggle(id: number): void {
    this.closed.update((old) => {
      const next = new Set(old);
      if (!next.delete(id)) next.add(id);
      localStorage.setItem('load.closedFolders', JSON.stringify([...next]));
      return next;
    });
  }

  /** Only one workout can be in progress. Asks before throwing the current one away. */
  private async clearCurrent(): Promise<boolean> {
    if (!this.active.running()) return true;
    const choice = await this.ui.sheet('You already have a workout in progress', [
      { key: 'resume', label: 'Resume it', icon: 'play' },
      { key: 'discard', label: 'Discard it and start a new one', icon: 'trash', danger: true },
    ]);
    if (choice === 'resume') void this.router.navigateByUrl('/active');
    return choice === 'discard';
  }

  protected async startEmpty(): Promise<void> {
    if (!(await this.clearCurrent())) return;
    this.active.startEmpty();
    void this.router.navigateByUrl('/active');
  }

  protected async start(r: Routine): Promise<void> {
    if (!(await this.clearCurrent())) return;
    this.active.startRoutine(r, true);
    void this.router.navigateByUrl('/active');
  }

  protected async newFolder(): Promise<void> {
    const name = (await this.ui.prompt('New folder', '', 'e.g. Push Pull Legs', 'Create'))?.trim();
    if (!name) return;
    await this.run(() => this.api.createFolder(name));
  }

  protected async folderMenu(f: Folder): Promise<void> {
    const choice = await this.ui.sheet(f.name, [
      { key: 'add', label: 'New routine in this folder', icon: 'plus' },
      { key: 'rename', label: 'Rename folder', icon: 'edit' },
      { key: 'up', label: 'Move up', icon: 'up' },
      { key: 'down', label: 'Move down', icon: 'down' },
      { key: 'delete', label: 'Delete folder', icon: 'trash', danger: true },
    ]);
    if (choice === 'add') {
      void this.router.navigate(['/routines/new'], { queryParams: { folder: f.id } });
    } else if (choice === 'rename') {
      const name = (await this.ui.prompt('Rename folder', f.name))?.trim();
      if (name) await this.run(() => this.api.renameFolder(f.id, name));
    } else if (choice === 'up' || choice === 'down') {
      const ids = this.store.folders().map((x) => x.id);
      const i = ids.indexOf(f.id);
      const j = choice === 'up' ? i - 1 : i + 1;
      if (j < 0 || j >= ids.length) return;
      [ids[i], ids[j]] = [ids[j], ids[i]];
      await this.saveOrder(ids, this.store.routines());
    } else if (choice === 'delete') {
      const ok = await this.ui.confirm(`Delete "${f.name}"?`, 'Its routines are kept and move out of the folder.', 'Delete', true);
      if (ok) await this.run(() => this.api.deleteFolder(f.id));
    }
  }

  protected async routineMenu(r: Routine, siblings: Routine[]): Promise<void> {
    const i = siblings.indexOf(r);
    const choice = await this.ui.sheet(r.title, [
      { key: 'edit', label: 'Edit routine', icon: 'edit' },
      { key: 'copy', label: 'Duplicate', icon: 'copy' },
      { key: 'share', label: 'Share link', icon: 'share' },
      ...(this.store.folders().length ? [{ key: 'move', label: 'Move to folder', icon: 'folder' }] : []),
      ...(i > 0 ? [{ key: 'up', label: 'Move up', icon: 'up' }] : []),
      ...(i < siblings.length - 1 ? [{ key: 'down', label: 'Move down', icon: 'down' }] : []),
      { key: 'delete', label: 'Delete routine', icon: 'trash', danger: true },
    ]);
    if (choice === 'edit') {
      void this.router.navigate(['/routines', r.id, 'edit']);
    } else if (choice === 'copy') {
      await this.run(() => this.api.copyRoutine(r.id));
    } else if (choice === 'share') {
      await this.ui.share(r.title, `/routines/${r.id}`);
    } else if (choice === 'move') {
      const target = await this.ui.sheet('Move to…', [
        { key: '0', label: 'No folder' },
        ...this.store.folders().map((f) => ({ key: String(f.id), label: f.name, icon: 'folder' })),
      ]);
      if (target === null) return;
      const folderId = Number(target) || null;
      await this.saveOrder(
        this.store.folders().map((f) => f.id),
        this.store.routines().map((x) => (x.id === r.id ? { ...x, folderId } : x)),
      );
    } else if (choice === 'up' || choice === 'down') {
      const all = [...this.store.routines()];
      const a = all.indexOf(r);
      const b = all.indexOf(siblings[choice === 'up' ? i - 1 : i + 1]);
      [all[a], all[b]] = [all[b], all[a]];
      await this.saveOrder(this.store.folders().map((f) => f.id), all);
    } else if (choice === 'delete') {
      const ok = await this.ui.confirm(`Delete "${r.title}"?`, 'Workouts you already logged with it are kept.', 'Delete', true);
      if (ok) await this.run(() => this.api.deleteRoutine(r.id));
    }
  }

  private saveOrder(folders: number[], routines: Routine[]): Promise<void> {
    return this.run(() => this.api.orderRoutines({ folders, routines: routines.map((r) => ({ id: r.id, folderId: r.folderId })) }));
  }

  private async run(action: () => Promise<unknown>): Promise<void> {
    try {
      await action();
      await this.store.loadRoutines();
    } catch (err) {
      this.ui.error(errorText(err));
    }
  }
}
