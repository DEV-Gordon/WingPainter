import { DestroyRef, inject, Injectable, signal } from '@angular/core';
import type { Platform, Project } from '@wingpainter/engine';
import type { Edit } from '../projects/edits';
import { Gestures } from '../projects/gestures';
import { History } from '../projects/history';
import { newProject } from '../projects/new-project';
import { imagesOf, ProjectStore, wornBy } from '../projects/project-store';

/** How long after the last change the skin is saved. */
const SAVE_AFTER = 400;
/** Nor longer than this after the first one that was not saved: a long drag would lose more. */
const SAVE_BEFORE = 800;

/** The skin in the editor. Every change goes through `edit`, and saves itself. One per editor page. */
@Injectable()
export class OpenSkin {
  readonly #store = inject(ProjectStore);
  readonly #project = signal<Project | null>(null);
  readonly project = this.#project.asReadonly();
  readonly platform = signal<Platform | null>(null);
  /** Id of the layer whose settings show. */
  readonly selected = signal('camouflage');
  readonly note = signal<'' | 'saved' | 'not saved'>('');

  readonly #history = new History<Project>();
  readonly #gestures: Gestures;
  readonly #canUndo = signal(false);
  readonly #canRedo = signal(false);
  readonly canUndo = this.#canUndo.asReadonly();
  readonly canRedo = this.#canRedo.asReadonly();

  #unsaved: Project | null = null;
  #saving = 0;
  /** When the oldest change that is not saved was made. */
  #since = 0;
  /** Every image this skin has had while open. */
  readonly #images = new Set<string>();
  /** Every skin it has started from while open. */
  readonly #worn = new Set<string>();

  constructor() {
    const stop = new AbortController();
    inject(DestroyRef).onDestroy(() => stop.abort());
    this.#gestures = new Gestures(stop.signal);
    /* The page may never run again after this. */
    document.addEventListener('visibilitychange', () => void (document.hidden && this.save()), { signal: stop.signal });
    window.addEventListener('pagehide', () => void this.save(), { signal: stop.signal });
  }

  /** Makes a change. The changes of one gesture are one step of the history, unless this one goes `alone`. */
  edit(change: Edit, alone = false): void {
    const before = this.#project();
    const after = before && change(before);
    if (!after || after === before) return;
    this.#history.record(before, alone ? null : this.#gestures.current, this.#gestures.held);
    this.#show(after);
  }

  undo(): void {
    const now = this.#project();
    const before = now && this.#history.undo(now);
    if (before) this.#show(before);
  }

  redo(): void {
    const now = this.#project();
    const after = now && this.#history.redo(now);
    if (after) this.#show(after);
  }

  /** Swaps the whole skin for another one, which takes its place in the browser too. Undo brings the last one back. */
  replace(project: Project): void {
    this.edit(({ id }) => ({ ...project, id }), true);
    this.selected.set('camouflage');
  }

  startOver(): void {
    const platform = this.platform();
    if (platform) this.replace(newProject(platform));
  }

  #show(project: Project): void {
    this.#project.set(project);
    this.#note(project);
    this.#count();
    if (!project.layers.some((layer) => layer.id === this.selected())) this.selected.set('camouflage');
    const now = Date.now();
    if (!this.#unsaved) this.#since = now;
    this.#unsaved = project;
    clearTimeout(this.#saving);
    this.#saving = window.setTimeout(() => void this.save(), Math.max(0, Math.min(SAVE_AFTER, this.#since + SAVE_BEFORE - now)));
  }

  #count(): void {
    this.#canUndo.set(this.#history.canUndo);
    this.#canRedo.set(this.#history.canRedo);
  }

  async save(): Promise<void> {
    clearTimeout(this.#saving);
    const project = this.#unsaved;
    if (!project) return;
    this.#unsaved = null;
    try {
      await this.#store.save(project);
      this.note.set('saved');
    } catch (error) {
      console.warn('Not saved.', error);
      this.#unsaved ??= project;
      this.note.set('not saved');
    }
  }

  open(project: Project): void {
    this.#project.set(project);
    this.#note(project);
    this.#history.clear();
    this.#count();
    this.selected.set('camouflage');
  }

  #note(project: Project): void {
    for (const image of imagesOf(project)) this.#images.add(image);
    for (const worn of wornBy(project)) this.#worn.add(worn);
  }

  async close(): Promise<void> {
    await this.save();
    /* Nobody can come back to the images that were taken off. If the skin was not saved, the saved one may use them. */
    if (!this.#unsaved)
      await Promise.all([this.#store.dropImages([...this.#images]), this.#store.dropWorn([...this.#worn])]).catch((error: unknown) => console.warn('Images not erased.', error));
    this.#images.clear();
    this.#worn.clear();
    this.#project.set(null);
    this.platform.set(null);
    this.note.set('');
  }

  /** The last skin of a platform, or a new one. */
  async lastOf(platform: Platform): Promise<Project> {
    try {
      const last = (await this.#store.list()).find((skin) => skin.platform === platform.id);
      const project = last && (await this.#store.load(last.id));
      if (project) return project;
    } catch (error) {
      console.warn('Saved skins cannot be read.', error);
    }
    return newProject(platform);
  }
}
