import { bandOf, type PositionMap } from './map';
import { paint, paintStrokes } from './paint';
import type { Recipe } from './recipe';

/** Rows painted at a time. Small enough to answer a cancellation soon and to keep memory low. */
const BAND = 32;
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

interface Band {
  readonly map: PositionMap;
  /** Rows of the sheet it is in charge of. */
  readonly start: number;
  readonly end: number;
  /** Rows of `map` before `start`. */
  readonly margin: number;
}

/** Kept with the map, so that the next picture only redoes what changed. */
const bandsFor = new WeakMap<PositionMap, readonly Band[]>();

const bandsOf = (map: PositionMap): readonly Band[] => {
  let bands = bandsFor.get(map);
  if (!bands) {
    bands = Array.from({ length: Math.ceil(map.height / BAND) }, (_, i) => {
      const start = i * BAND;
      const end = Math.min(map.height, start + BAND);
      /* One more row above and below, so that smooth edges see their neighbours. */
      const from = Math.max(0, start - 1);
      return { map: bandOf(map, from, Math.min(map.height, end + 1)), start, end, margin: start - from };
    });
    bandsFor.set(map, bands);
  }
  return bands;
};

/** Like `paint`, band by band. Yields how much is done, from 0 to 1. */
export function* paintBands(map: PositionMap, recipe: Recipe, picture: Uint8ClampedArray): Generator<number, void, void> {
  const row = map.width * 4;
  yield* paintStrokes(map, recipe);
  for (const band of bandsOf(map)) {
    const rgba = new Uint8ClampedArray(row * band.map.height);
    paint(band.map, recipe, rgba);
    picture.set(rgba.subarray(band.margin * row, (band.margin + band.end - band.start) * row), band.start * row);
    yield band.end / map.height;
  }
}

/** A black `.tga` of the game, square. */
export const emptySheet = (side: number): Uint8Array<ArrayBuffer> => {
  const tga = new Uint8Array(HEADER + side * side * 4);
  tgaHeader(tga, side);
  return tga;
};

/** Rows of a picture as the file has them: from bottom to top, blue first, without alpha. */
const fileRows = (rgba: Uint8ClampedArray, side: number): Uint8Array<ArrayBuffer> => {
  const rows = new Uint8Array(rgba.length);
  const height = rgba.length / 4 / side;
  for (let y = 0; y < height; y++) {
    let q = (height - 1 - y) * side * 4;
    let e = y * side * 4;
    for (let x = 0; x < side; x++, q += 4, e += 4) {
      rows[q] = rgba[e + 2];
      rows[q + 1] = rgba[e + 1];
      rows[q + 2] = rgba[e];
      rows[q + 3] = 255;
    }
  }
  return rows;
};

/** Puts what `stripBands` gives in its place of a file. */
export const placeRows = (tga: Uint8Array, side: number, firstRow: number, rows: Uint8Array): void => tga.set(rows, HEADER + side * 4 * (side - firstRow) - rows.length);

/** Paints a strip of a large map: `rows` of the sheet, from `firstRow`. Its map may have more around. Yields how much is done and returns the rows of the file. */
export function* stripBands(map: PositionMap, recipe: Recipe, firstRow: number, rows: number): Generator<number, Uint8Array<ArrayBuffer>, void> {
  const { width: side, height } = map;
  const rgba = new Uint8ClampedArray(side * height * 4);
  yield* paintBands(map, recipe, rgba);
  const from = (firstRow - map.firstRow) * side * 4;
  return fileRows(rgba.subarray(from, from + rows * side * 4), side);
}

/** Paints the sheet band by band. Yields how much is done, from 0 to 1, and returns the `.tga`. */
export function* sheetBands(map: PositionMap, recipe: Recipe): Generator<number, Uint8Array<ArrayBuffer>, void> {
  const { width: side, height } = map;
  const rgba = new Uint8ClampedArray(side * height * 4);
  yield* paintBands(map, recipe, rgba);
  const tga = emptySheet(side);
  tga.set(fileRows(rgba, side), HEADER);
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
