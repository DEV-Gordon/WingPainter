import { WING } from '@wingpainter/engine';
import { canvasOf, distanceTo, draw, nearestOf } from './raster';
import { SHEET } from './soup';

/** What is known of each triangle, and of the points on it, to draw the maps. */
export interface Skin {
  readonly corners: Float32Array;
  readonly normals: Float32Array;
  readonly sheet: Float32Array;
  /** Which texture each triangle wears. */
  readonly texture: Uint8Array;
  /** The larger is drawn over the smaller where two triangles share a texel. Those with 0 are left out. */
  readonly rank: Uint8Array;
  readonly seen: Uint8Array;
  /** How light it is drawn where it has no paint; 0 if it has. */
  readonly shadeAt: (triangle: number, x: number, y: number, z: number) => number;
  /** The control surface of a triangle, as the map counts them: 0 for none. */
  readonly surfaceOf: (triangle: number) => number;
  readonly areaAt: (triangle: number, x: number, y: number, z: number, nz: number) => number;
  /** Whether nothing hides a point from right below. */
  readonly isBottom: (x: number, y: number, z: number) => boolean;
  /** Whether a triangle of the wing looks down more than up. */
  readonly looksDown: Uint8Array;
}

/** The three tiles of a position map, as `decodeMap` reads them, and which texels show something. */
export interface SheetMap {
  readonly rgba: Uint8ClampedArray<ArrayBuffer>;
  readonly used: Uint8Array;
}

/** Texels around the visible skin that are still sure. */
const MARGIN = 4;

export const drawSheet = (skin: Skin, texture: number, range: number): SheetMap => {
  const texels = SHEET * SHEET;
  const canvas = canvasOf(SHEET, SHEET);
  const flat = new Float32Array(skin.corners.length);
  for (let t = 0; t < skin.texture.length; t++)
    for (let k = 0; k < 3; k++) {
      flat[t * 9 + k * 3] = skin.sheet[t * 6 + k * 2];
      flat[t * 9 + k * 3 + 1] = skin.sheet[t * 6 + k * 2 + 1];
      flat[t * 9 + k * 3 + 2] = skin.rank[t];
    }
  draw(canvas, flat, (t) => skin.texture[t] === texture && skin.rank[t] > 0);
  const { triangle, second, third } = canvas;
  const used = new Uint8Array(texels);
  const known = new Uint8Array(texels);
  const down = new Uint8Array(texels);
  const rgba = new Uint8ClampedArray(texels * 12);
  const { corners, normals } = skin;
  const low = texels * 4;
  const aux = texels * 8;
  const nibble = (v: number) => Math.max(0, Math.min(15, Math.round((v + 1) * 7.5)));
  for (let i = 0; i < texels; i++) {
    const t = triangle[i];
    if (t < 0) continue;
    used[i] = 1;
    known[i] = skin.seen[t];
    const o = t * 9;
    const u = second[i];
    const v = third[i];
    const w = 1 - u - v;
    const x = corners[o] * w + corners[o + 3] * u + corners[o + 6] * v;
    const y = corners[o + 1] * w + corners[o + 4] * u + corners[o + 7] * v;
    const z = corners[o + 2] * w + corners[o + 5] * u + corners[o + 8] * v;
    let nx = normals[o] * w + normals[o + 3] * u + normals[o + 6] * v;
    let ny = normals[o + 1] * w + normals[o + 4] * u + normals[o + 7] * v;
    let nz = normals[o + 2] * w + normals[o + 5] * u + normals[o + 8] * v;
    const length = Math.hypot(nx, ny, nz) + 1e-9;
    nx /= length;
    ny /= length;
    nz /= length;
    const area = skin.areaAt(t, x, y, z, nz);
    const shade = skin.shadeAt(t, x, y, z);
    if ((ny < -0.6 && skin.isBottom(x, y, z)) || (area === WING && ny < 0.3 && Math.abs(nx) < 0.6 && skin.looksDown[t])) down[i] = 1;
    const at = i * 4;
    [x, y, z].forEach((value, c) => {
      const whole = Math.max(0, Math.min(4095, Math.round(((value + range) / (2 * range)) * 4095)));
      rgba[at + c] = whole >> 4;
      rgba[low + at + c] = (whole & 15) << 4;
    });
    rgba[low + at + 2] |= area;
    rgba[low + at + 1] |= skin.surfaceOf(t);
    if (shade) rgba[at] = 255;
    rgba[aux + at] = (shade || 1) * 200;
    rgba[aux + at + 1] = nibble(ny) * 16 + nibble(nz);
  }
  const below = majority(down);
  const nearest = nearestOf(used, SHEET, SHEET);
  const closest = nearestOf(known, SHEET, SHEET);
  for (let i = 0; i < texels; i++) {
    const at = i * 4;
    const from = nearest[i] * 4;
    if (!used[i] && from >= 0)
      for (const tile of [0, low, aux]) for (let c = 0; c < 3; c++) rgba[tile + at + c] = rgba[tile + from + c] & (tile === low && c === 0 ? 0xf0 : 0xff);
    if (distanceTo(i, closest[i], SHEET) > MARGIN) rgba[low + at] |= 4;
    else if (below[i]) rgba[low + at] |= 8;
    rgba[aux + at + 2] = 255;
    rgba[at + 3] = rgba[low + at + 3] = rgba[aux + at + 3] = 255;
  }
  return { rgba, used };
};

/** Each texel takes what most of the 5 × 5 around it have, so there are no loose specks. */
const majority = (mask: Uint8Array): Uint8Array => {
  const rows = new Uint8Array(mask.length);
  const out = new Uint8Array(mask.length);
  for (let y = 0; y < SHEET; y++)
    for (let x = 0, sum = mask[y * SHEET] + mask[y * SHEET + 1]; x < SHEET; x++) {
      if (x + 2 < SHEET) sum += mask[y * SHEET + x + 2];
      if (x > 2) sum -= mask[y * SHEET + x - 3];
      rows[y * SHEET + x] = sum;
    }
  const sums = new Uint8Array(SHEET);
  for (let y = -2; y < SHEET; y++) {
    for (let x = 0; x < SHEET; x++) {
      if (y + 2 < SHEET) sums[x] += rows[(y + 2) * SHEET + x];
      if (y > 2) sums[x] -= rows[(y - 3) * SHEET + x];
      if (y >= 0) out[y * SHEET + x] = sums[x] > 12 ? 1 : 0;
    }
  }
  return out;
};

/** The same map with half the texels, which the editor paints while a control moves. */
export const halfOf = ({ rgba }: SheetMap): Uint8ClampedArray<ArrayBuffer> => {
  const half = SHEET / 2;
  const from = new Uint32Array(rgba.buffer);
  const to = new Uint32Array(half * half * 3);
  for (let tile = 0; tile < 3; tile++)
    for (let y = 0; y < half; y++) for (let x = 0; x < half; x++) to[(tile * half + y) * half + x] = from[(tile * SHEET + y * 2 + 1) * SHEET + x * 2 + 1];
  return new Uint8ClampedArray(to.buffer);
};

/** Side of the picture of the outlines. */
export const OUTLINES = 1024;

/** White lines around the pieces of the sheet, on nothing. */
export const outlinesOf = ({ used }: SheetMap): Uint8ClampedArray<ArrayBuffer> => {
  const lines = new Uint8ClampedArray(OUTLINES * OUTLINES * 4).fill(255);
  for (let y = 0; y < OUTLINES; y++)
    for (let x = 0; x < OUTLINES; x++) {
      let sum = 0;
      for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
        const i = (y * 2 + dy) * SHEET + x * 2 + dx;
        const on = used[i];
        if (on !== (used[i + 1] ?? on) || on !== (used[i + SHEET] ?? on)) sum++;
      }
      lines[(y * OUTLINES + x) * 4 + 3] = Math.min(4, sum * 2) * 32;
    }
  return lines;
};
