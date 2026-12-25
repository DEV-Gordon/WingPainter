import { computed, inject, Injectable, signal } from '@angular/core';
import { ownBrush, type OwnBrush } from '@wingpainter/engine';
import { shrink } from '../engine/shrink';
import { coverFrom } from '../projects/brush-image';
import { LONGEST } from '../projects/names';
import { brushesIn } from '../projects/paint-edits';
import { ProjectStore } from '../projects/project-store';
import { OpenSkin } from './open-skin';
import { say } from '../language/language';

/** The tips that the user made from images. */
@Injectable()
export class OwnTips {
  readonly #store = inject(ProjectStore);
  readonly #skin = inject(OpenSkin);
  readonly #mine = signal<readonly OwnBrush[]>([]);
  readonly #reading = signal(false);
  readonly #problem = signal('');
  readonly reading = this.#reading.asReadonly();
  readonly problem = this.#problem.asReadonly();

  /** Those of this browser, and then the others that the open skin uses. */
  readonly all = computed((): readonly OwnBrush[] => {
    const mine = this.#mine();
    const project = this.#skin.project();
    return [...mine, ...(project ? brushesIn(project) : []).filter(({ id }) => mine.every((brush) => brush.id !== id))];
  });

  constructor() {
    this.#store.listBrushes().then(
      (kept) => this.#mine.update((now) => [...kept.filter(({ id }) => now.every((brush) => brush.id !== id)), ...now]),
      (error: unknown) => console.warn('The tips cannot be read.', error),
    );
  }

  isMine = (id: string): boolean => this.#mine().some((brush) => brush.id === id);

  /** Makes a tip from an image. If it cannot be, says why and gives null. */
  async add(file: File): Promise<OwnBrush | null> {
    this.#problem.set('');
    this.#reading.set(true);
    try {
      const cover = await this.#read(file);
      if (!cover) {
        this.#problem.set(say('{} has a single tone, so it would leave no mark. Use a dark drawing on a light background, or one with transparency.', file.name));
        return null;
      }
      const brush = ownBrush(file.name.replace(/\.[^.]*$/, '').slice(0, LONGEST) || 'My tip', cover);
      const same = this.all().find(({ id }) => id === brush.id);
      if (same && this.isMine(same.id)) return same;
      this.#mine.update((mine) => [...mine, brush]);
      await this.#store.saveBrush(brush).catch((error: unknown) => {
        console.warn('Tip not kept.', error);
        this.#problem.set(say('This browser could not keep the tip. It works until you close the page, and stays in the skins that use it.'));
      });
      return brush;
    } catch (error) {
      console.warn(`${file.name} was not read.`, error);
      this.#problem.set(say('{} is not an image that this browser can read. Use a PNG or a JPG.', file.name));
      return null;
    } finally {
      this.#reading.set(false);
    }
  }

  async remove(id: string): Promise<void> {
    this.#problem.set('');
    try {
      await this.#store.dropBrush(id);
      this.#mine.update((mine) => mine.filter((brush) => brush.id !== id));
    } catch (error) {
      console.warn('Tip not deleted.', error);
      this.#problem.set(say('The tip could not be deleted. Try again.'));
    }
  }

  async #read(file: File): Promise<Uint8Array | null> {
    const picture = await createImageBitmap(await shrink(file));
    try {
      const canvas = new OffscreenCanvas(picture.width, picture.height);
      const context = canvas.getContext('2d')!;
      context.drawImage(picture, 0, 0);
      return coverFrom(context.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height);
    } finally {
      picture.close();
    }
  }
}
