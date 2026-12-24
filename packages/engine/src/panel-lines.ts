import type { PositionMap } from './map';

const SMALL = 1024;

/** How dark each joint and rivet is, and how much grime gathers around, from 0 to 255. */
export interface PanelLines {
  /** Side of the file, in pixels. */
  readonly size: number;
  /** At 1024 × 1024. */
  readonly lines: Uint8Array;
  readonly grime: Uint8Array;
  /** At the size of the file. */
  readonly fullLines: Uint8Array;
  readonly fullGrime: Uint8Array;
}

export type PanelLinesProblem = 'not a tga' | 'not 32-bit' | 'not square' | 'wrong size' | 'cut short' | 'colour sheet';

const MESSAGES: Readonly<Record<PanelLinesProblem, string>> = {
  'not a tga': 'This is not an uncompressed TGA file.',
  'not 32-bit': 'The relief file has 32 bits per pixel. This one does not.',
  'not square': 'The relief file is square. This one is not.',
  'wrong size': 'The side of the relief file is a multiple of 1024 pixels.',
  'cut short': 'The file is not complete.',
  'colour sheet': 'That is the colour file. The relief file ends in _n.tga.',
};

export class PanelLinesError extends Error {
  override readonly name = 'PanelLinesError';
  constructor(readonly problem: PanelLinesProblem) {
    super(MESSAGES[problem]);
  }
}

/** Mean of a square of (2 × radius + 1)², repeating the pixels at the rim. */
const blur = (from: Float32Array, side: number, radius: number): Float32Array => {
  const half = new Float32Array(from.length);
  const to = new Float32Array(from.length);
  const w = 1 / (2 * radius + 1);
  const last = side - 1;
  for (let y = 0; y < side; y++) {
    const o = y * side;
    let sum = 0;
    for (let x = -radius; x <= radius; x++) sum += from[o + Math.max(0, Math.min(last, x))];
    for (let x = 0; x < side; x++) {
      half[o + x] = sum * w;
      sum += from[o + Math.min(last, x + radius + 1)] - from[o + Math.max(0, x - radius)];
    }
  }
  /* All the columns at once, row by row: going down one by one is several times slower in a large file. */
  const sums = new Float64Array(side);
  for (let y = -radius; y <= radius; y++) {
    const o = Math.max(0, Math.min(last, y)) * side;
    for (let x = 0; x < side; x++) sums[x] += half[o + x];
  }
  for (let y = 0; y < side; y++) {
    const o = y * side;
    const next = Math.min(last, y + radius + 1) * side;
    const gone = Math.max(0, y - radius) * side;
    for (let x = 0; x < side; x++) {
      to[o + x] = sums[x] * w;
      sums[x] += half[next + x] - half[gone + x];
    }
  }
  return to;
};

const unit = (v: number) => Math.max(0, Math.min(1, v));

/** Reads the relief file the user's game wrote, and keeps only how dark each joint and rivet should be. */
export const readPanelLines = (tga: ArrayBuffer): PanelLines => {
  const fail = (problem: PanelLinesProblem) => new PanelLinesError(problem);
  if (tga.byteLength < 18) throw fail('not a tga');
  const h = new Uint8Array(tga, 0, 18);
  const side = h[12] | (h[13] << 8);
  const count = side * side;
  if (h[2] !== 2) throw fail('not a tga');
  if (h[16] !== 32) throw fail('not 32-bit');
  if (side !== (h[14] | (h[15] << 8))) throw fail('not square');
  if (side < SMALL || side % SMALL) throw fail('wrong size');
  if (tga.byteLength < 18 + h[0] + count * 4) throw fail('cut short');

  const pixels = new Uint8Array(tga, 18 + h[0], count * 4);
  const fromTop = (h[17] & 32) !== 0;
  const at = (x: number, y: number, channel: number) => pixels[((fromTop ? y : side - 1 - y) * side + x) * 4 + channel];
  const smooth = new Float32Array(count);
  let sum = 0;
  let squares = 0;
  for (let y = 0; y < side; y++)
    for (let x = 0; x < side; x++) {
      const v = at(x, y, 2);
      smooth[y * side + x] = v;
      sum += v;
      squares += v * v;
    }
  /* In a relief file, red says how smooth the metal is. In a colour file it hardly changes. */
  if (squares / count - (sum / count) ** 2 < 9) throw fail('colour sheet');

  const near = blur(smooth, side, 6);
  const wide = blur(near, side, 30);
  const f = side / SMALL;
  const out = {
    size: side,
    lines: new Uint8Array(SMALL * SMALL),
    grime: new Uint8Array(SMALL * SMALL),
    fullLines: new Uint8Array(count),
    fullGrime: new Uint8Array(count),
  };
  for (let Y = 0; Y < SMALL; Y++)
    for (let X = 0; X < SMALL; X++) {
      let lineSum = 0;
      let grimeSum = 0;
      for (let j = 0; j < f; j++)
        for (let i = 0; i < f; i++) {
          const x = Math.max(1, Math.min(side - 2, X * f + i));
          const y = Math.max(1, Math.min(side - 2, Y * f + j));
          const q = y * side + x;
          const across = at(x + 1, y, 3) - at(x - 1, y, 3);
          const down = at(x, y + 1, 1) - at(x, y - 1, 1);
          const relief = Math.sqrt(across * across + down * down) * 4;
          const line = unit(unit((near[q] - smooth[q] - 5) / 38) * 0.62 + unit((relief - 10) / 70) * 0.3);
          const grime = unit((wide[q] - near[q]) / 45);
          out.fullLines[q] = line * 255;
          out.fullGrime[q] = grime * 255;
          lineSum += line;
          grimeSum += grime;
        }
      out.lines[Y * SMALL + X] = 255 * unit(lineSum / f / f);
      out.grime[Y * SMALL + X] = 255 * unit(grimeSum / f / f);
    }
  return out;
};

/** Pixel of the 1024 × 1024 lines under a texel. */
const smallPixel = (map: PositionMap, texel: number) =>
  Math.floor((Math.floor(texel / map.width) + map.firstRow) * (SMALL / map.width)) * SMALL + Math.floor((texel % map.width) * (SMALL / map.width));

/** The lines that fit a map best, and how to find the pixel under a texel. Null when the map has none. */
export const linesFor = (map: PositionMap, panel: PanelLines | null) => {
  if (!panel || !map.hasPanelLines) return null;
  const exact = panel.size === map.width;
  return {
    lines: exact ? panel.fullLines : panel.lines,
    grime: exact ? panel.fullGrime : panel.grime,
    pixel: exact ? (texel: number) => texel + map.firstRow * map.width : (texel: number) => smallPixel(map, texel),
  };
};

/** Points of the sheet that sit on a strong joint: x, y, z, normal y, normal z of each. Streaks start there. */
export const findJoints = (map: PositionMap, panel: PanelLines): Float32Array => {
  const out: number[] = [];
  if (map.hasPanelLines)
    for (let k = 0; k < map.count; k += 3) {
      if (map.fixed[k] || panel.lines[smallPixel(map, map.texel[k])] <= 120) continue;
      out.push(map.position[k * 3], map.position[k * 3 + 1], map.position[k * 3 + 2], map.normalY[k], map.normalZ[k]);
    }
  return Float32Array.from(out);
};
