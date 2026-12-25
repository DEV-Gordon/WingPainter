import { WING } from '@wingpainter/engine';
import { canvasOf, distanceTo, draw, nearestOf, Room } from './raster';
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

/** What a window over the sheet shows. */
interface Look {
  readonly used: Uint8Array;
  readonly known: Uint8Array;
  readonly down: Uint8Array;
}

type Put = (texel: number, x: number, y: number, z: number, ny: number, nz: number, area: number, surface: number, shade: number) => void;

/** Draws the triangles of a texture on some rows of its sheet, and gives what there is on each texel. */
const look = (skin: Skin, texture: number, side: number, firstRow: number, rows: number, room: Room, put: Put): Look => {
  const texels = side * rows;
  const canvas = canvasOf(side, rows, room);
  const flat = new Float32Array(skin.corners.length);
  const larger = side / SHEET;
  for (let t = 0; t < skin.texture.length; t++)
    for (let k = 0; k < 3; k++) {
      flat[t * 9 + k * 3] = skin.sheet[t * 6 + k * 2] * larger;
      flat[t * 9 + k * 3 + 1] = skin.sheet[t * 6 + k * 2 + 1] * larger - firstRow;
      flat[t * 9 + k * 3 + 2] = skin.rank[t];
    }
  draw(canvas, flat, (t) => skin.texture[t] === texture && skin.rank[t] > 0);
  const { triangle, second, third } = canvas;
  const used = new Uint8Array(texels);
  const known = new Uint8Array(texels);
  const down = new Uint8Array(texels);
  const { corners, normals } = skin;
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
    put(i, x, y, z, ny, nz, area, skin.surfaceOf(t), shade);
  }
  return { used, known, down };
};

const nibble = (v: number) => Math.max(0, Math.min(15, Math.round((v + 1) * 7.5)));
/** A place from -range to range, in as many steps as `last`. */
const step = (value: number, range: number, last: number) => Math.max(0, Math.min(last, Math.round(((value + range) / (2 * range)) * last)));

export const drawSheet = (skin: Skin, texture: number, range: number): SheetMap => {
  const texels = SHEET * SHEET;
  const rgba = new Uint8ClampedArray(texels * 12);
  const low = texels * 4;
  const aux = texels * 8;
  const { used, known, down } = look(skin, texture, SHEET, 0, SHEET, new Room(), (i, x, y, z, ny, nz, area, surface, shade) => {
    const at = i * 4;
    [x, y, z].forEach((value, c) => {
      const whole = step(value, range, 4095);
      rgba[at + c] = whole >> 4;
      rgba[low + at + c] = (whole & 15) << 4;
    });
    rgba[low + at + 2] |= area;
    rgba[low + at + 1] |= surface;
    if (shade) rgba[at] = 255;
    rgba[aux + at] = (shade || 1) * 200;
    rgba[aux + at + 1] = nibble(ny) * 16 + nibble(nz);
  });
  const below = majority(down, SHEET, SHEET);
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

/** Some rows of a large sheet, as `decodeStrip` reads them: with one more above and below, where there are. */
export interface Strip {
  /** Of the picture: three tiles of `width` × `height / 3`. */
  readonly rgba: Uint8ClampedArray<ArrayBuffer>;
  readonly width: number;
  readonly height: number;
}

/** Rows around a strip that are drawn too, so that the paint reaches past the edges of each piece. */
const AROUND = 64;

/** The large sheet of a texture, `rows` at a time: a whole one does not fit in memory. */
export function* drawStrips(skin: Skin, texture: number, range: number, side: number, rows: number): Generator<Strip, void, void> {
  const margin = (MARGIN * side) / SHEET;
  const room = new Room();
  for (let start = 0; start < side; start += rows) {
    const from = Math.max(0, start - 1);
    const to = Math.min(side, start + rows + 1);
    const top = Math.max(0, from - AROUND);
    const bottom = Math.min(side, to + AROUND);
    const skipped = (from - top) * side;
    const texels = (to - from) * side;
    const size = (bottom - top) * side * 4;
    const [high, low, aux] = ['high', 'low', 'aux'].map((name) => new Uint8ClampedArray(room.bytes(name, size), 0, size));
    const { used, known, down } = look(skin, texture, side, top, bottom - top, room, (i, x, y, z, ny, nz, area, surface, shade) => {
      const at = i * 4;
      [x, y, z].forEach((value, c) => {
        const whole = step(value, range, 65535);
        high[at + c] = whole >> 8;
        low[at + c] = whole & 255;
      });
      aux[at] = (shade || 1) * 200;
      aux[at + 1] = nibble(ny) * 16 + nibble(nz);
      aux[at + 2] = area | (surface << 2) | (shade ? 128 : 0);
    });
    const below = majority(down, side, bottom - top);
    const nearest = nearestOf(used, side, bottom - top, room);
    const closest = nearestOf(known, side, bottom - top, room, 'closest');
    const rgba = new Uint8ClampedArray(texels * 12);
    [high, low, aux].forEach((tile, n) => {
      const start = n * texels * 4;
      for (let i = 0; i < texels; i++) {
        const mine = skipped + i;
        const at = nearest[mine] * 4;
        /* So far from the skin that it never shows: black, and without paint. */
        if (at < 0) rgba[start + i * 4 + 2] = n === 2 ? 128 : 0;
        else for (let c = 0; c < 3; c++) rgba[start + i * 4 + c] = tile[at + c];
        if (n === 2) rgba[start + i * 4 + 2] |= distanceTo(mine, closest[mine], side) > margin ? 64 : below[mine] ? 32 : 0;
        rgba[start + i * 4 + 3] = 255;
      }
    });
    yield { rgba, width: side, height: (to - from) * 3 };
  }
}

/** Each texel takes what most of the 5 × 5 around it have, so there are no loose specks. */
const majority = (mask: Uint8Array, width: number, height: number): Uint8Array => {
  const rows = new Uint8Array(mask.length);
  const out = new Uint8Array(mask.length);
  for (let y = 0; y < height; y++)
    for (let x = 0, sum = mask[y * width] + mask[y * width + 1]; x < width; x++) {
      if (x + 2 < width) sum += mask[y * width + x + 2];
      if (x > 2) sum -= mask[y * width + x - 3];
      rows[y * width + x] = sum;
    }
  const sums = new Uint8Array(width);
  for (let y = -2; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (y + 2 < height) sums[x] += rows[(y + 2) * width + x];
      if (y > 2) sums[x] -= rows[(y - 3) * width + x];
      if (y >= 0) out[y * width + x] = sums[x] > 12 ? 1 : 0;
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
