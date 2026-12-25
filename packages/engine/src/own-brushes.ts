import type { OwnBrush, PathStroke } from './project';
import { mulberry } from './random';

/* Tips that the user makes from an image. A project says what each one covers, and its strokes only name them. */

/** Levels of coverage on each side of the drawing of a tip. */
export const BRUSH_SIDE = 128;
const DIGITS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
/** Letters in the drawing of a tip. */
export const COVER_LENGTH = Math.ceil((BRUSH_SIDE * BRUSH_SIDE) / 3) * 4;

/** Base 64, which JSON holds as it is. */
const written = (bytes: Uint8Array): string => {
  let text = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const v = (bytes[i] << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0);
    text += DIGITS[v >> 18] + DIGITS[(v >> 12) & 63] + (i + 1 < bytes.length ? DIGITS[(v >> 6) & 63] : '=') + (i + 2 < bytes.length ? DIGITS[v & 63] : '=');
  }
  return text;
};

/** What each point of the drawing covers, from 0 to 255, row by row from the top. Null if the text is not one. */
export const coverOf = (text: string): Uint8Array | null => {
  if (text.length !== COVER_LENGTH) return null;
  const bytes = new Uint8Array(BRUSH_SIDE * BRUSH_SIDE);
  const end = text.indexOf('=');
  if (end >= 0 && end < COVER_LENGTH - 2) return null;
  for (let i = 0, at = 0; i < text.length; i += 4) {
    let v = 0;
    for (let n = 0; n < 4; n++) {
      const digit = text[i + n] === '=' ? 0 : DIGITS.indexOf(text[i + n]);
      if (digit < 0) return null;
      v = (v << 6) | digit;
    }
    for (let shift = 16; shift >= 0 && at < bytes.length; shift -= 8) bytes[at++] = (v >> shift) & 255;
  }
  return bytes;
};

/** The name of a drawing comes from what is in it, so two that are the same are one. */
export const brushId = (cover: string): string => {
  const [a, b] = [0x811c9dc5, 0x01000193].map((start) => {
    let hash = start;
    for (let i = 0; i < cover.length; i++) hash = Math.imul(hash ^ cover.charCodeAt(i), 0x01000193);
    return (hash >>> 0).toString(16).padStart(8, '0');
  });
  return a + b;
};

/** A tip from what each point covers, row by row from the top. */
export const ownBrush = (name: string, bytes: Uint8Array): OwnBrush => {
  const cover = written(bytes);
  return { id: brushId(cover), name, cover };
};

/** A drawing and its copies, each one half the one before. */
interface Drawing {
  readonly levels: readonly Float32Array[];
}

const drawings = new Map<string, Drawing>();

/** From now on, the strokes that name these tips have their drawing. */
export const learnBrushes = (brushes: readonly OwnBrush[] = []): void => {
  for (const { id, cover } of brushes) {
    if (drawings.has(id)) continue;
    const bytes = coverOf(cover);
    if (!bytes) continue;
    const levels = [Float32Array.from(bytes, (v) => v / 255)];
    for (let side = BRUSH_SIDE / 2; side >= 4; side /= 2) {
      const from = levels.at(-1)!;
      const half = new Float32Array(side * side);
      for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) half[y * side + x] = (from[y * 4 * side + x * 2] + from[y * 4 * side + x * 2 + 1] + from[(y * 2 + 1) * 2 * side + x * 2] + from[(y * 2 + 1) * 2 * side + x * 2 + 1]) / 4;
      levels.push(half);
    }
    drawings.set(id, { levels });
  }
};

/** Reads a drawing at `u`, `v`, from 0 to 1 from its top left corner. `step` is what a texel takes of it. */
export const readerOf = (id: string, step: number): ((u: number, v: number) => number) | null => {
  const drawing = drawings.get(id);
  if (!drawing) return null;
  const level = Math.max(0, Math.min(drawing.levels.length - 1, Math.round(Math.log2(step * BRUSH_SIDE))));
  const side = BRUSH_SIDE >> level;
  const from = drawing.levels[level];
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= side || y >= side ? 0 : from[y * side + x]);
  return (u, v) => {
    const x = u * side - 0.5;
    const y = v * side - 0.5;
    const [left, top] = [Math.floor(x), Math.floor(y)];
    const [fx, fy] = [x - left, y - top];
    return (at(left, top) * (1 - fx) + at(left + 1, top) * fx) * (1 - fy) + (at(left, top + 1) * (1 - fx) + at(left + 1, top + 1) * fx) * fy;
  };
};

/** Numbers per drawing laid: its middle, which way its right side and its top go, normal y, normal z and pressure. */
export const LAID = 12;
/** The skin that faces along the aircraft, as a nozzle does, is painted as if it were on top. */
const FLAT = 0.05;

/** In metres. Nothing on the sheet is smaller. */
const CLOSEST = 0.004;

/** Where a stroke lays its drawing, and the point of the path that each one comes after. On both sides, each has its twin. */
export const layAlong = ({ path: p, pressure = [], bothSides, radius, own, tipSeed = 0 }: PathStroke): { readonly laid: Float32Array; readonly after: readonly number[] } => {
  const out: number[] = [];
  const after: number[] = [];
  if (!own) return { laid: new Float32Array(), after };
  const apart = Math.max(own.spacing * 2 * radius, CLOSEST);
  let count = 0;

  const lay = (point: number, at: readonly number[], along: readonly number[], ny: number, nz: number, felt: number) => {
    const long = Math.hypot(ny, nz);
    const [y, z] = long > FLAT ? [ny / long, nz / long] : [1, 0];
    /* On a path, towards the tail or the nose; upright, so that it reads from outside. */
    let right = [z < 0 ? -1 : 1, 0, 0];
    if (own.turn !== 'Upright') {
      const off = along[1] * y + along[2] * z;
      const flat = [along[0], along[1] - off * y, along[2] - off * z];
      const size = Math.hypot(...flat);
      right = size > 1e-6 ? flat.map((v) => v / size) : [1, 0, 0];
    }
    if (own.turn === 'Random') {
      const angle = mulberry(tipSeed * 7919 + count * 104729 + 1)() * 2 * Math.PI;
      const across = crossed(y, z, right);
      right = right.map((v, i) => v * Math.cos(angle) + across[i] * Math.sin(angle));
    }
    count++;
    const up = crossed(y, z, right);
    out.push(...at, ...right, ...up, y, z, felt);
    after.push(point);
    if (!bothSides) return;
    after.push(point);
    if (own.turn === 'Upright') {
      const other = [-z < 0 ? -1 : 1, 0, 0];
      out.push(at[0], at[1], -at[2], ...other, ...crossed(y, -z, other), y, -z, felt);
    } else out.push(at[0], at[1], -at[2], right[0], right[1], -right[2], up[0], up[1], -up[2], y, -z, felt);
  };

  /** How far along the line the next one goes. */
  let next = 0;
  for (let i = 0; i < p.length; i += 6) {
    const starts = i === 0 || p[i + 5];
    if (starts) {
      next = 0;
      if (i + 6 >= p.length || p[i + 11]) lay(i / 6, [p[i], p[i + 1], p[i + 2]], [1, 0, 0], p[i + 3], p[i + 4], pressure[i / 6] ?? 1);
      continue;
    }
    const along = [p[i] - p[i - 6], p[i + 1] - p[i - 5], p[i + 2] - p[i - 4]];
    const long = Math.hypot(...along);
    const [from, to] = [pressure[i / 6 - 1] ?? 1, pressure[i / 6] ?? 1];
    for (; next <= long; next += apart) {
      const t = long ? next / long : 0;
      const mix = (n: number) => p[i - 6 + n] + (p[i + n] - p[i - 6 + n]) * t;
      lay(i / 6, [mix(0), mix(1), mix(2)], along, mix(3), mix(4), from + (to - from) * t);
    }
    next -= long;
  }
  return { laid: Float32Array.from(out), after };
};

/** The normal (0, y, z) by a direction. */
const crossed = (y: number, z: number, [a, b, c]: readonly number[]): number[] => [y * c - z * b, z * a, -y * a];

/** The drawing of a tip, in white on nothing. RGBA. */
export const brushSwatch = ({ cover }: OwnBrush, width: number, height: number): Uint8ClampedArray<ArrayBuffer> => {
  const rgba = new Uint8ClampedArray(width * height * 4);
  const bytes = coverOf(cover);
  if (!bytes) return rgba;
  const side = Math.min(width, height);
  for (let y = 0; y < side; y++)
    for (let x = 0; x < side; x++) {
      const i = ((y + ((height - side) >> 1)) * width + x + ((width - side) >> 1)) * 4;
      rgba.set([221, 225, 224, bytes[Math.floor((y / side) * BRUSH_SIDE) * BRUSH_SIDE + Math.floor((x / side) * BRUSH_SIDE)]], i);
    }
  return rgba;
};
