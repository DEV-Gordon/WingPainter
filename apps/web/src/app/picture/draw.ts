import { Vector3 } from 'three';
import type { Held3d, Shot } from '../viewer/viewer';
import { colorOf, fitting, fourViews, labelOf, wayOf, WAYS, type Choices } from './layout';
import { say } from '../language/language';

/** What takes the pictures: the view of the editor. */
export interface Camera {
  shoot(shot: Shot): ImageData | null;
  size(): Vector3 | null;
}

export interface Words {
  readonly skin: string;
  readonly aircraft: string;
}

const made = () => say('Made with WingPainter');
const FAMILY = 'B612, sans-serif';

/** The letters have to be there before they are drawn. */
export const loadLetters = ({ skin, aircraft }: Words): Promise<unknown> =>
  Promise.all([document.fonts.load(`700 40px ${FAMILY}`, skin || '0'), document.fonts.load(`400 40px ${FAMILY}`, aircraft + made())]).catch(() => {});

const isDark = (color: string): boolean => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
  return r * 0.299 + g * 0.587 + b * 0.114 < 140;
};

/** Writes with a thin edge, so that it reads over anything. */
const writer = (x: CanvasRenderingContext2D, background: string | null) => {
  const light = !background || isDark(background);
  x.lineJoin = 'round';
  return (text: string, weight: number, pixels: number, left: number, base: number, room: number, align: CanvasTextAlign = 'left') => {
    const set = (size: number) => (x.font = `${weight} ${size}px ${FAMILY}`);
    set(fitting(pixels, room, (size) => (set(size), x.measureText(text).width)));
    x.textAlign = align;
    x.fillStyle = light ? '#ffffff' : '#1d2326';
    x.strokeStyle = light ? 'rgb(29 35 38 / 70%)' : 'rgb(255 255 255 / 70%)';
    x.lineWidth = Math.max(1, pixels / 9);
    x.strokeText(text, left, base);
    x.fillText(text, left, base);
  };
};

const writeLabel = (x: CanvasRenderingContext2D, background: string | null, { skin, aircraft }: Words): void => {
  const { width, height } = x.canvas;
  const sizes = labelOf(width, height);
  const write = writer(x, background);
  const base = height - sizes.room;
  const wide = width - 2 * sizes.room;
  write(made(), 400, sizes.made, width - sizes.room, base, wide * 0.3, 'right');
  write(aircraft, 400, sizes.aircraft, sizes.room, base, wide * 0.65);
  if (skin.trim()) write(skin.trim(), 700, sizes.name, sizes.room, base - sizes.aircraft * 1.5, wide);
};

/** A new canvas with the picture. Null while there is no aircraft. `held` is for the angle that needs it. */
export const drawPicture = (camera: Camera, choices: Choices, words: Words, width: number, height: number, held: Held3d | null, around?: number): HTMLCanvasElement | null => {
  const background = colorOf(choices);
  const look = background ? { background } : {};
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [width, height];
  /* It is going to be read back, so it had better not live in the graphics card. */
  const x = canvas.getContext('2d', { willReadFrequently: true })!;
  if (background) {
    x.fillStyle = background;
    x.fillRect(0, 0, width, height);
  }
  /* The aircraft leaves room for the label, except where it has to stay where it is. */
  const asItIs = choices.angle === 'As I have it now' && held && around === undefined;
  const tall = height - (choices.label && !asItIs ? labelOf(width, height).band : 0);
  const lay = (shot: Shot, left = 0, top = 0): boolean => {
    const pixels = camera.shoot(shot);
    if (pixels) x.putImageData(pixels, left, top);
    return !!pixels;
  };
  if (around !== undefined) {
    if (!lay({ width, height: tall, around, ...look })) return null;
  } else if (asItIs) {
    if (!lay({ width, height, held, ...look })) return null;
  } else if (choices.angle === 'Four views') {
    const size = camera.size();
    if (!size) return null;
    const { metresPerPixel, cells } = fourViews(width, tall, { length: size.x, height: size.y, span: size.z });
    const write = writer(x, background);
    const { room, view: letters } = labelOf(width, height);
    for (const { view, x: left, y: top, width: w, height: h } of cells) {
      const { from, up } = WAYS[view];
      if (!lay({ width: w, height: h, from: new Vector3(...from), up: new Vector3(...up), metresPerPixel, ...look }, left, top)) return null;
      if (choices.label) write(say(view), 400, letters, left + room, top + room, w);
    }
  } else {
    const { from, up } = wayOf(choices);
    if (!lay({ width, height: tall, from: new Vector3(...from).normalize(), up: new Vector3(...up), ...look })) return null;
  }
  if (choices.label) writeLabel(x, background, words);
  return canvas;
};

/** The file. The canvas is no longer of use: its memory goes back now, and not when the browser gets to it. */
export const pngOf = (canvas: HTMLCanvasElement): Blob => {
  /* `toBlob` waits up to a second for a quiet moment that may not come. This takes a tenth of that. */
  const [, data] = canvas.toDataURL('image/png').split(',');
  canvas.width = canvas.height = 0;
  if (!data) throw new Error('The picture could not be written.');
  return new Blob([Uint8Array.from(atob(data), (letter) => letter.charCodeAt(0))], { type: 'image/png' });
};
