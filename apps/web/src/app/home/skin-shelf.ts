import { inject, Injectable, signal } from '@angular/core';
import { LONGEST } from '../projects/names';
import { imagesOf, ProjectStore, type SavedSkin } from '../projects/project-store';
import { copyName } from './words';

/** The skins that are in this browser, and what can be done with them without opening them. */
@Injectable()
export class SkinShelf {
  readonly #store = inject(ProjectStore);
  readonly #skins = signal<readonly SavedSkin[]>([]);
  readonly #isRead = signal(false);
  /** The newest first. */
  readonly skins = this.#skins.asReadonly();
  /** Whether it is known which ones there are. */
  readonly isRead = this.#isRead.asReadonly();

  constructor() {
    void this.read();
  }

  async read(): Promise<void> {
    try {
      this.#skins.set(await this.#store.list());
    } catch (error) {
      /* Storage is blocked: there is nothing to continue. */
      console.warn('Saved skins cannot be read.', error);
    }
    this.#isRead.set(true);
  }

  async rename(id: string, name: string): Promise<void> {
    await this.#store.rename(id, name.trim().slice(0, LONGEST));
    await this.read();
  }

  /** Gives the id of the copy. */
  async duplicate({ id, name }: SavedSkin): Promise<string | null> {
    const copy = await this.#store.duplicate(id, copyName(name, this.#skins().map((skin) => skin.name)));
    await this.read();
    return copy;
  }

  async remove(id: string): Promise<void> {
    await this.#store.remove(id);
    await this.read();
  }

  /** Downloads its project file, and gives the name of the file. */
  async saveFile(id: string): Promise<string> {
    const [project, { packProject }, { saveFile }, { folderName }] = await Promise.all([this.#store.load(id), import('../projects/project-zip'), import('../download/save'), import('../download/skin-files')]);
    if (!project) throw new Error('The skin is gone.');
    const images = new Map<string, Uint8Array<ArrayBuffer>>();
    for (const image of new Set(imagesOf(project))) {
      const blob = await this.#store.loadImage(image);
      if (blob) images.set(image, new Uint8Array(await blob.arrayBuffer()));
    }
    const name = `${folderName(project.name) || 'My_skin'}.wingpainter`;
    saveFile(new Blob([packProject(project, images)], { type: 'application/octet-stream' }), name);
    return name;
  }
}
