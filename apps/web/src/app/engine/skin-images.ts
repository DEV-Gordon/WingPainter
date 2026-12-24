import { DestroyRef, inject, Injectable } from '@angular/core';
import { ProjectStore } from '../projects/project-store';
import { shrink } from './shrink';

/** The user's images. They are read, reduced and kept in this browser. */
@Injectable()
export class SkinImages {
  readonly #store = inject(ProjectStore);
  readonly #pictures = new Map<string, Promise<ImageBitmap | null>>();

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      for (const picture of this.#pictures.values()) void picture.then((bitmap) => bitmap?.close(), () => {});
    });
  }

  /** Gives the id of the image. Fails if the file is not one. */
  async add(file: Blob): Promise<string> {
    const blob = await shrink(file);
    const id = crypto.randomUUID();
    this.#pictures.set(id, createImageBitmap(blob));
    try {
      await this.#store.saveImage(id, blob);
    } catch (error) {
      /* It still paints while the page is open, and the header says that nothing is saved. */
      console.warn('Image not saved.', error);
    }
    return id;
  }

  /** Null if this browser no longer has it. */
  picture(id: string): Promise<ImageBitmap | null> {
    let picture = this.#pictures.get(id);
    if (!picture) {
      picture = this.#load(id);
      this.#pictures.set(id, picture);
    }
    return picture;
  }

  async #load(id: string): Promise<ImageBitmap | null> {
    try {
      const blob = await this.#store.loadImage(id);
      if (blob) return await createImageBitmap(blob);
      console.warn(`The image ${id} is not in this browser.`);
    } catch (error) {
      console.warn(`The image ${id} could not be read.`, error);
    }
    return null;
  }
}
