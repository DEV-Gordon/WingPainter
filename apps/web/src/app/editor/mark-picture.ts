import { ChangeDetectionStrategy, Component, effect, type ElementRef, inject, input, viewChild } from '@angular/core';
import type { Mark } from '@wingpainter/engine';
import { SkinArt } from '../engine/art';

const SIDE = 72;
const ROOM = 66;

/** How bright a colour looks, from 0 to 255. */
const brightness = (hex: string) => [0.3, 0.59, 0.11].reduce((sum, weight, i) => sum + weight * parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16), 0);

/** A small picture of an image or a text, as it goes on the aircraft. */
@Component({
  selector: 'wp-mark-picture',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<canvas #canvas width="${SIDE}" height="${SIDE}" aria-hidden="true"></canvas>`,
  styles: ':host { display: block; overflow: hidden; } canvas { display: block; width: 100%; height: 100%; object-fit: contain; }',
})
export class MarkPicture {
  readonly #art = inject(SkinArt);
  readonly mark = input.required<Mark>();
  protected readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');

  constructor() {
    effect((onCleanup) => {
      const mark = this.mark();
      let old = false;
      onCleanup(() => (old = true));
      this.#art.draw(mark).then(
        (drawn) => {
          if (!old) this.#show(mark, drawn?.canvas ?? null);
        },
        (error: unknown) => console.warn('No picture.', error),
      );
    });
  }

  #show(mark: Mark, art: HTMLCanvasElement | null): void {
    const x = this.canvas().nativeElement.getContext('2d')!;
    x.clearRect(0, 0, SIDE, SIDE);
    if (!art) return;
    if (mark.text) {
      x.fillStyle = brightness(mark.text.ink) > 120 ? '#5a6367' : '#cdd2d3';
      x.fillRect(0, 0, SIDE, SIDE);
    }
    const scale = ROOM / Math.max(art.width, art.height);
    x.drawImage(art, (SIDE - art.width * scale) / 2, (SIDE - art.height * scale) / 2, art.width * scale, art.height * scale);
  }
}
