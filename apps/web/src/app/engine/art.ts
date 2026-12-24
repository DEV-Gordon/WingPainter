import { inject, Injectable, signal } from '@angular/core';
import type { ArtSize, Mark, NumbersLayer, Project } from '@wingpainter/engine';
import { drawImage } from './image-art';
import { drawLettering, loadFont } from './lettering';
import { drawSample } from './samples';
import { SkinImages } from './skin-images';

/** What gets drawn on the aircraft from a picture: the numbers, or an item. */
export type Drawable = NumbersLayer | Mark;

export interface Drawn {
  readonly canvas: HTMLCanvasElement;
  /** Pixels in the size of its place: the height of a digit in numbers, the long side in the rest. */
  readonly sizeInPixels: number;
}

const isNumbers = (mark: Drawable): mark is NumbersLayer => 'kind' in mark;

export const drawnIn = (project: Project): Drawable[] => project.layers.flatMap((layer): readonly Drawable[] => (layer.kind === 'numbers' ? [layer] : layer.kind === 'marks' ? layer.items : []));

/** Changes only when the picture has to be drawn again. */
export const contentOf = (mark: Drawable): string => JSON.stringify(isNumbers(mark) ? [mark.text, mark.font, mark.ink, mark.edge, mark.outline] : [mark.image, mark.text]);

/** Draws the numbers, images and texts of the open skin, each one once. */
@Injectable()
export class SkinArt {
  readonly #images = inject(SkinImages);
  readonly #drawn = new Map<string, { readonly content: string; readonly art: Promise<Drawn | null> }>();
  readonly #sizes = signal<ReadonlyMap<string, ArtSize>>(new Map());
  /** Measures of the last picture of each mark, by id. */
  readonly sizes = this.#sizes.asReadonly();

  readonly draw = (mark: Drawable): Promise<Drawn | null> => {
    const content = contentOf(mark);
    const had = this.#drawn.get(mark.id);
    if (had?.content === content) return had.art;
    const entry = { content, art: this.#make(mark) };
    this.#drawn.set(mark.id, entry);
    void entry.art.then(
      (drawn) => {
        if (!drawn || this.#drawn.get(mark.id) !== entry) return;
        const { canvas, sizeInPixels } = drawn;
        this.#sizes.update((sizes) => new Map(sizes).set(mark.id, { width: canvas.width, height: canvas.height, sizeInPixels }));
      },
      () => this.#drawn.delete(mark.id),
    );
    return entry.art;
  };

  async #make(mark: Drawable): Promise<Drawn | null> {
    if (isNumbers(mark)) {
      await this.#font(mark.font, mark.text);
      const { canvas, digit } = drawLettering(mark.text, mark);
      return { canvas, sizeInPixels: digit };
    }
    let canvas: HTMLCanvasElement;
    if (mark.text) {
      await this.#font(mark.text.font, mark.text.value);
      ({ canvas } = drawLettering(mark.text.value, mark.text));
    } else if (mark.image) {
      const [kind, id] = mark.image.source.split(':');
      const picture = kind === 'sample' ? drawSample(id) : await this.#images.picture(id);
      if (!picture) return null;
      canvas = drawImage(picture, mark.image);
    } else return null;
    return { canvas, sizeInPixels: Math.max(canvas.width, canvas.height) };
  }

  async #font(font: string, text: string): Promise<void> {
    try {
      await loadFont(font, text);
    } catch (error) {
      /* Another font is better than nothing. */
      console.warn(`The font ${font} could not be loaded.`, error);
    }
  }
}
