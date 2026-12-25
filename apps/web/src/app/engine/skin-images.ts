import { DestroyRef, inject, Injectable, signal } from '@angular/core';
import { ProjectFileError } from '../projects/project-file-error';
import type { Images } from '../projects/project-zip';
import { ProjectStore } from '../projects/project-store';
import { shrink } from './shrink';
import { say } from '../language/language';

interface Picture {
  readonly blob: Blob;
  readonly bitmap: ImageBitmap;
}

const pictureOf = async (blob: Blob): Promise<Picture> => ({ blob, bitmap: await createImageBitmap(blob) });
const bytesOf = async (blob: Blob) => new Uint8Array(await blob.arrayBuffer());
const same = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((byte, i) => byte === b[i]);

/** The user's images. They are read, reduced and kept in this browser. */
@Injectable()
export class SkinImages {
  readonly #store = inject(ProjectStore);
  readonly #pictures = new Map<string, Promise<Picture | null>>();
  readonly #lost = signal(false);
  /** The browser refused to keep one: it lasts while the page is open. */
  readonly lost = this.#lost.asReadonly();

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      for (const picture of this.#pictures.values()) void picture.then((found) => found?.bitmap.close(), () => {});
    });
  }

  /** Gives the id of the image. Fails if the file is not one. */
  async add(file: Blob): Promise<string> {
    const id = crypto.randomUUID();
    await this.#keep(id, await pictureOf(await shrink(file)));
    return id;
  }

  /** Null if this browser no longer has it. */
  async picture(id: string): Promise<ImageBitmap | null> {
    return (await this.#find(id))?.bitmap ?? null;
  }

  /** The files of some images, for a project file. Those that are gone are left out. */
  async files(ids: readonly string[]): Promise<Images> {
    const files = new Map<string, Uint8Array<ArrayBuffer>>();
    for (const id of new Set(ids)) {
      const found = await this.#find(id);
      if (found) files.set(id, await bytesOf(found.blob));
    }
    return files;
  }

  /** Takes in the images of a project file, and gives the id of each one here. All of them, or none. */
  async adopt(images: Images): Promise<ReadonlyMap<string, string>> {
    const read = await Promise.all(
      [...images].map(async ([id, png]) => {
        const picture = await pictureOf(new Blob([png], { type: 'image/png' })).catch((cause: unknown) => {
          throw new ProjectFileError(say('An image of this project is damaged, so it was not opened.'), { cause });
        });
        return { id, png, picture };
      }),
    );
    const ids = new Map<string, string>();
    for (const { id, png, picture } of read) {
      const mine = await this.#find(id);
      if (mine && same(await bytesOf(mine.blob), png)) {
        picture.bitmap.close();
        ids.set(id, id);
        continue;
      }
      /* The image of another skin may have this name. It stays as it is. */
      const free = mine ? crypto.randomUUID() : id;
      await this.#keep(free, picture);
      ids.set(id, free);
    }
    return ids;
  }

  async #keep(id: string, picture: Picture): Promise<void> {
    this.#pictures.set(id, Promise.resolve(picture));
    try {
      await this.#store.saveImage(id, picture.blob);
    } catch (error) {
      console.warn('Image not saved.', error);
      this.#lost.set(true);
    }
  }

  #find(id: string): Promise<Picture | null> {
    let picture = this.#pictures.get(id);
    if (!picture) {
      picture = this.#load(id);
      this.#pictures.set(id, picture);
    }
    return picture;
  }

  async #load(id: string): Promise<Picture | null> {
    try {
      const blob = await this.#store.loadImage(id);
      if (blob) return await pictureOf(blob);
    } catch (error) {
      console.warn(`The image ${id} could not be read.`, error);
    }
    return null;
  }
}
