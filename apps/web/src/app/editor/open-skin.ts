import { inject, Injectable, signal } from '@angular/core';
import type { Platform, Project } from '@wingpainter/engine';
import type { Edit } from '../projects/edits';
import { newProject } from '../projects/new-project';
import { imagesOf, ProjectStore } from '../projects/project-store';

/** How long after the last change the skin is saved. */
const SAVE_AFTER = 400;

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

  #unsaved: Project | null = null;
  #saving = 0;
  /** Every image this skin has had while open. */
  readonly #images = new Set<string>();

  edit(change: Edit): void {
    const before = this.#project();
    const after = before && change(before);
    if (!after || after === before) return;
    this.#unsaved = after;
    this.#project.set(after);
    this.#note(after);
    clearTimeout(this.#saving);
    this.#saving = window.setTimeout(() => void this.save(), SAVE_AFTER);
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
    this.selected.set('camouflage');
  }

  #note(project: Project): void {
    for (const image of imagesOf(project)) this.#images.add(image);
  }

  async close(): Promise<void> {
    await this.save();
    /* Nobody can come back to the images that were taken off. If the skin was not saved, the saved one may use them. */
    if (!this.#unsaved) await this.#store.dropImages([...this.#images]).catch((error: unknown) => console.warn('Images not erased.', error));
    this.#images.clear();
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
