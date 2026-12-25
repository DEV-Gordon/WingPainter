import type { Part } from '../read/model';

/** Triangles that share nothing, one after another. Metres: x forward, y up, z right. */
export interface Soup {
  readonly count: number;
  /** Nine numbers each. */
  readonly corners: Float32Array;
  /** Six numbers each: across and down the sheet, in texels, inside it. */
  readonly sheet: Float32Array;
  /** Which name of `names` each one has. */
  readonly part: Uint16Array;
  readonly names: readonly string[];
}

export const SHEET = 2048;

/** The game repeats the sheet: each triangle goes back to the first copy. */
export const soupOf = (parts: readonly Part[]): Soup => {
  const count = parts.reduce((sum, { corners }) => sum + corners.length / 9, 0);
  const corners = new Float32Array(count * 9);
  const sheet = new Float32Array(count * 6);
  const part = new Uint16Array(count);
  const names = [...new Set(parts.map(({ name }) => name.toLowerCase()))].sort();
  let at = 0;
  for (const p of parts) {
    corners.set(p.corners, at * 9);
    const n = p.corners.length / 9;
    part.fill(names.indexOf(p.name.toLowerCase()), at, at + n);
    for (let t = 0; t < n; t++)
      for (let axis = 0; axis < 2; axis++) {
        const from = t * 6 + axis;
        const back = Math.floor((p.sheet[from] + p.sheet[from + 2] + p.sheet[from + 4]) / 3);
        for (let k = 0; k < 6; k += 2) sheet[(at + t) * 6 + axis + k] = (p.sheet[from + k] - back) * SHEET;
      }
    at += n;
  }
  return { count, corners, sheet, part, names };
};

export const crossOf = (c: ArrayLike<number>, o: number): [number, number, number] => {
  const ux = c[o + 3] - c[o];
  const uy = c[o + 4] - c[o + 1];
  const uz = c[o + 5] - c[o + 2];
  const vx = c[o + 6] - c[o];
  const vy = c[o + 7] - c[o + 1];
  const vz = c[o + 8] - c[o + 2];
  return [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
};

export const areaOf = (corners: ArrayLike<number>): number => {
  let sum = 0;
  for (let o = 0; o < corners.length; o += 9) sum += Math.hypot(...crossOf(corners, o)) / 2;
  return sum;
};

/** Lowest and highest corner. */
export const boxOf = (corners: ArrayLike<number>): { readonly low: [number, number, number]; readonly high: [number, number, number] } => {
  const low: [number, number, number] = [1e9, 1e9, 1e9];
  const high: [number, number, number] = [-1e9, -1e9, -1e9];
  for (let i = 0; i < corners.length; i++) {
    const c = i % 3;
    if (corners[i] < low[c]) low[c] = corners[i];
    if (corners[i] > high[c]) high[c] = corners[i];
  }
  return { low, high };
};

/** Gives the same number to points closer than a millimetre. */
const sameCorners = (corners: Float32Array): { readonly id: Int32Array; readonly count: number } => {
  const n = corners.length / 3;
  const size = 1 << Math.ceil(Math.log2(n * 2 + 16));
  const slots = new Int32Array(size).fill(-1);
  const first = new Int32Array(n);
  const id = new Int32Array(n);
  let count = 0;
  const key = (i: number, c: number) => Math.round(corners[i * 3 + c] * 1000);
  for (let i = 0; i < n; i++) {
    const x = key(i, 0);
    const y = key(i, 1);
    const z = key(i, 2);
    let slot = (Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)) & (size - 1);
    for (;;) {
      const other = slots[slot];
      if (other < 0) {
        slots[slot] = count;
        first[count] = i;
        id[i] = count++;
        break;
      }
      const j = first[other];
      if (key(j, 0) === x && key(j, 1) === y && key(j, 2) === z) {
        id[i] = other;
        break;
      }
      slot = (slot + 1) & (size - 1);
    }
  }
  return { id, count };
};

/** One normal for each corner. Faces that meet at less than 45° are smoothed together. */
export const normalsOf = (corners: Float32Array): Float32Array => {
  const n = corners.length / 3;
  const faces = n / 3;
  const face = new Float32Array(faces * 3);
  const size = new Float32Array(faces);
  for (let f = 0; f < faces; f++) {
    const cross = crossOf(corners, f * 9);
    size[f] = Math.hypot(...cross);
    for (let c = 0; c < 3; c++) face[f * 3 + c] = cross[c] / (size[f] + 1e-12);
  }
  const { id, count } = sameCorners(corners);
  const from = new Int32Array(count + 1);
  for (let i = 0; i < n; i++) from[id[i] + 1]++;
  for (let i = 0; i < count; i++) from[i + 1] += from[i];
  const next = from.slice();
  const list = new Int32Array(n);
  for (let i = 0; i < n; i++) list[next[id[i]]++] = i;
  const out = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const f = Math.floor(i / 3) * 3;
    let x = 0;
    let y = 0;
    let z = 0;
    for (let k = from[id[i]]; k < from[id[i] + 1]; k++) {
      const g = Math.floor(list[k] / 3);
      if (face[f] * face[g * 3] + face[f + 1] * face[g * 3 + 1] + face[f + 2] * face[g * 3 + 2] <= 0.7) continue;
      x += face[g * 3] * size[g];
      y += face[g * 3 + 1] * size[g];
      z += face[g * 3 + 2] * size[g];
    }
    const length = Math.hypot(x, y, z) + 1e-12;
    out[i * 3] = x / length;
    out[i * 3 + 1] = y / length;
    out[i * 3 + 2] = z / length;
  }
  return out;
};
