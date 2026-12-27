import { computed, DestroyRef, inject, Injectable, linkedSignal, signal } from '@angular/core';
import type { Platform, Project } from '@wingpainter/engine';
import { NEW } from './address';
import { dropLayer, mainLayer, onlyWith, type Edit } from '../projects/edits';
import { Gestures } from '../projects/gestures';
import { History } from '../projects/history';
import { freeName, isAutomatic, isTaken, nameAfter } from '../projects/names';
import { addLayer, newProject, type SingleKind } from '../projects/new-project';
import { askToKeep } from '../projects/last-copy';
import { imagesOf, ProjectStore, wornBy } from '../projects/project-store';

/** A new skin is kept from its first change on, and one from outside at once. */
export type Origin = 'new' | 'kept' | 'from outside';

/** How long after the last change the skin is saved. */
const SAVE_AFTER = 400;
/** Nor longer than this after the first one that was not saved: a long drag would lose more. */
const SAVE_BEFORE = 800;

const only = (id: string): Edit => (project) => onlyWith(project, id);

/** The skin in the editor. Every change goes through `edit`, and saves itself. One per editor page. */
@Injectable()
export class OpenSkin {
  readonly #store = inject(ProjectStore);
  readonly #project = signal<Project | null>(null);
  readonly project = this.#project.asReadonly();
  readonly platform = signal<Platform | null>(null);
  /** Id of the layer whose settings show. */
  readonly selected = signal('base');
  /** Only the layer whose settings show is on the aircraft. It is a way to look: the skin does not change. */
  readonly alone = linkedSignal({ source: this.selected, computation: () => false });
  /** The aircraft shows how it is without that layer, for as long as somebody holds it. The skin does not change either. */
  readonly without = linkedSignal({ source: this.selected, computation: () => false });
  /** Not everything is on the aircraft. */
  readonly partial = computed(() => this.alone() || this.without());
  /** The same skin always gives the same one, so that the painter knows what it has. */
  readonly #looks = new WeakMap<Project, { readonly layer: string; readonly project: Project }>();
  readonly note = signal<'' | 'saved' | 'not saved'>('');

  /** It is in this browser, or was going to be. A new one that nobody changed is not. */
  readonly #kept = signal(false);
  readonly kept = this.#kept.asReadonly();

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
  /** The names of the other skins, which this one does not take by itself. */
  #others: readonly string[] = [];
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
    const changed = before && change(before);
    if (!changed || changed === before) return;
    const platform = this.platform();
    const after = platform ? nameAfter(before, changed, platform, this.#others) : changed;
    this.#history.record(before, alone ? null : this.#gestures.current, this.#gestures.held);
    this.#show(after);
  }

  /** A project as it has to be on the aircraft. */
  seen(project: Project): Project {
    if (!this.partial()) return project;
    const layer = `${this.without() ? 'without' : 'only'} ${this.selected()}`;
    const had = this.#looks.get(project);
    if (had?.layer === layer) return had.project;
    const look = { layer, project: (this.without() ? dropLayer : only)(this.selected())(project) };
    this.#looks.set(project, look);
    return look.project;
  }

  showAll(): void {
    this.alone.set(false);
    this.without.set(false);
  }

  /** Adds a layer that the skin has once, and shows its settings. */
  add(kind: SingleKind): void {
    const platform = this.platform();
    if (!platform) return;
    this.alone.set(false);
    this.edit(addLayer(platform, kind), true);
    this.selected.set(kind);
  }

  /** The one right below takes its place. */
  remove(id: string): void {
    const layers = this.#project()?.layers ?? [];
    const next = layers[layers.findIndex((l) => l.id === id) + 1];
    if (!next) return;
    const chosen = this.selected();
    this.alone.set(false);
    this.edit(dropLayer(id), true);
    this.selected.set(chosen === id ? next.id : chosen);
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

  /** An empty name is nobody's choice: it gets one again. It is no step of the history. */
  nameAgain(): void {
    const [project, platform] = [this.#project(), this.platform()];
    if (project && platform && !project.name.trim()) this.#show({ ...project, name: freeName(project, platform, this.#others) });
  }

  /** The skin with a name, and one that no other skin has unless the user wrote it. */
  #withName(project: Project, platform: Platform): Project {
    const { name } = project;
    return name.trim() && !(isAutomatic(project, platform) && isTaken(name, this.#others)) ? project : { ...project, name: freeName(project, platform, this.#others) };
  }

  async #readNames(but: string): Promise<void> {
    try {
      this.#others = (await this.#store.list()).filter(({ id }) => id !== but).map(({ name }) => name);
    } catch (error) {
      console.warn('Saved skins cannot be read.', error);
    }
  }

  /** Leaves this skin as it is and goes on with another one of the same aircraft. */
  async swap(next: Project, comes: Origin): Promise<void> {
    /* A change can arrive while the one before is being saved. */
    do await this.save();
    while (this.#unsaved && this.note() === 'saved');
    await this.#readNames(next.id);
    const platform = this.platform();
    const project = platform && comes !== 'kept' ? this.#withName(next, platform) : next;
    if (this.#unsaved) {
      /* It cannot be kept, so it would be lost: the other one takes its place, and Undo brings it back. */
      this.edit(({ id }) => ({ ...project, id }), true);
      this.selected.set(mainLayer(project));
      return;
    }
    const [images, worn] = [[...this.#images], [...this.#worn]];
    this.#images.clear();
    this.#worn.clear();
    this.open(project, comes !== 'new');
    if (comes === 'from outside') {
      this.#unsaved = project;
      await this.save();
    }
    /* The other one may use the same images: it has to be there first. */
    if (!this.#unsaved) await this.#drop(images, worn);
  }

  #show(project: Project): void {
    this.#project.set(project);
    this.#kept.set(true);
    this.#note(project);
    this.#count();
    if (!project.layers.some((layer) => layer.id === this.selected())) this.selected.set(mainLayer(project));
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
      void askToKeep();
    } catch (error) {
      console.warn('Not saved.', error);
      this.#unsaved ??= project;
      this.note.set('not saved');
    }
  }

  open(project: Project, kept = true): void {
    this.#project.set(project);
    this.#kept.set(kept);
    this.note.set('');
    this.#note(project);
    this.#history.clear();
    this.#count();
    this.selected.set(mainLayer(project));
    this.showAll();
  }

  #note(project: Project): void {
    for (const image of imagesOf(project)) this.#images.add(image);
    for (const worn of wornBy(project)) this.#worn.add(worn);
  }

  async #drop(images: readonly string[], worn: readonly string[]): Promise<void> {
    await Promise.all([this.#store.dropImages(images), this.#store.dropWorn(worn)]).catch((error: unknown) => console.warn('Images not erased.', error));
  }

  async close(): Promise<void> {
    await this.save();
    /* Nobody can come back to the images that were taken off. If the skin was not saved, the saved one may use them. */
    if (!this.#unsaved) await this.#drop([...this.#images], [...this.#worn]);
    this.#images.clear();
    this.#worn.clear();
    this.#project.set(null);
    this.platform.set(null);
    this.note.set('');
  }

  /** The skin with that id, or the newest one of the platform. A new one if there is none, or if that is what is `wanted`. */
  async find(platform: Platform, wanted: string | undefined, variant?: string): Promise<{ readonly project: Project; readonly isNew: boolean }> {
    try {
      if (wanted !== NEW) {
        let project = wanted ? await this.#store.load(wanted) : null;
        if (project?.platform !== platform.id) {
          const last = (await this.#store.list()).find((skin) => skin.platform === platform.id);
          project = last ? await this.#store.load(last.id) : null;
        }
        if (project) {
          await this.#readNames(project.id);
          return { project, isNew: false };
        }
      }
    } catch (error) {
      console.warn('Saved skins cannot be read.', error);
    }
    const project = newProject(platform, variant);
    await this.#readNames(project.id);
    return { project: this.#withName(project, platform), isNew: true };
  }
}
