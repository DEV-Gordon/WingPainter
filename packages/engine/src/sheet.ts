import { bandOf, type PositionMap } from './map';
import { paint } from './paint';
import type { Recipe } from './recipe';

/** Rows painted at a time. Small enough to answer a cancellation soon and to keep memory low. */
const BAND = 128;
const HEADER = 18;

/** Enough of an AbortSignal to stop. */
export interface CancelSignal {
  readonly aborted: boolean;
}

export class CancelledError extends Error {
  override readonly name = 'AbortError';
  constructor() {
    super('Cancelled.');
  }
}

/** 32 bits, uncompressed, rows from bottom to top, 8 bits of alpha. */
const tgaHeader = (tga: Uint8Array, side: number) => {
  tga[2] = 2;
  tga[12] = side & 255;
  tga[13] = side >> 8;
  tga[14] = side & 255;
  tga[15] = side >> 8;
  tga[16] = 32;
  tga[17] = 8;
};

/** Paints the sheet band by band. Yields how much is done, from 0 to 1, and returns the `.tga`. */
export function* sheetBands(map: PositionMap, recipe: Recipe): Generator<number, Uint8Array<ArrayBuffer>, void> {
  const { width: side, height } = map;
  const tga = new Uint8Array(HEADER + side * height * 4);
  tgaHeader(tga, side);
  for (let y = 0; y < height; y += BAND) {
    /* One more row above and below, so that smooth edges see their neighbours. */
    const from = Math.max(0, y - 1);
    const end = Math.min(height, y + BAND);
    const band = bandOf(map, from, Math.min(height, end + 1));
    const rgba = new Uint8ClampedArray(side * band.height * 4);
    paint(band, recipe, rgba);
    for (let row = y; row < end; row++) {
      let q = HEADER + (height - 1 - row) * side * 4;
      let e = (row - from) * side * 4;
      for (let x = 0; x < side; x++, q += 4, e += 4) {
        tga[q] = rgba[e + 2];
        tga[q + 1] = rgba[e + 1];
        tga[q + 2] = rgba[e];
        tga[q + 3] = 255;
      }
    }
    yield end / height;
  }
  return tga;
}

/** The `.tga` the game reads. Throws `CancelledError` if the signal says so between two bands. */
export const exportSheet = (map: PositionMap, recipe: Recipe, onProgress?: (done: number) => void, signal?: CancelSignal): Uint8Array<ArrayBuffer> => {
  const bands = sheetBands(map, recipe);
  for (;;) {
    if (signal?.aborted) throw new CancelledError();
    const step = bands.next();
    if (step.done) return step.value;
    onProgress?.(step.value);
  }
};
