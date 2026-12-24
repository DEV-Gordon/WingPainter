import type { PositionMap } from './map';
import type { Place } from './project';

/** A picture for a mark, already drawn: straight (not premultiplied) RGBA. */
export interface Artwork {
  readonly width: number;
  readonly height: number;
  readonly rgba: Uint8Array | Uint8ClampedArray;
  /** How many of its pixels make up the size of the place: the height of a digit for numbers, the long side for the rest. */
  readonly sizeInPixels: number;
}

interface Level {
  readonly width: number;
  readonly height: number;
  /** Premultiplied. */
  readonly rgba: Uint8ClampedArray;
}

/** An image with smaller copies, so it stays clean when many of its pixels fall on one texel. */
interface PreparedArt {
  readonly width: number;
  readonly height: number;
  readonly sizeInPixels: number;
  readonly levels: readonly Level[];
}

export const prepareArt = (art: Artwork): PreparedArt => {
  const { width, height, rgba } = art;
  if (rgba.length !== width * height * 4) throw new RangeError('The picture of a mark must be RGBA and match its size.');
  const first = new Uint8ClampedArray(rgba.length);
  for (let i = 0; i < rgba.length; i += 4) {
    const a = rgba[i + 3] / 255;
    first[i] = rgba[i] * a;
    first[i + 1] = rgba[i + 1] * a;
    first[i + 2] = rgba[i + 2] * a;
    first[i + 3] = rgba[i + 3];
  }
  let last: Level = { width, height, rgba: first };
  const levels = [last];
  while (last.width > 8 && last.height > 8) {
    const { width: W, rgba: from } = last;
    const w = W >> 1;
    const h = last.height >> 1;
    const half = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++)
        for (let c = 0; c < 4; c++) {
          const i = (y * 2 * W + x * 2) * 4 + c;
          half[(y * w + x) * 4 + c] = (from[i] + from[i + 4] + from[i + W * 4] + from[i + W * 4 + 4]) / 4;
        }
    last = { width: w, height: h, rgba: half };
    levels.push(last);
  }
  return { width, height, sizeInPixels: art.sizeInPixels, levels };
};

/** A mark in one place, ready to land on any map. */
export interface PlacedMark {
  readonly place: Place;
  readonly art: PreparedArt;
  readonly opacity: number;
}

/** The measures of a picture. */
export type ArtSize = Pick<Artwork, 'width' | 'height' | 'sizeInPixels'>;

const hit = [0, 0];

/** How far from its place, along the axis, a mark on a side still lands. Larger marks wrap further. */
export const reachOf = (size: number) => 0.38 + Math.max(0, Math.min(0.5, (size - 1.2) * 0.45));

/**
 * Which pixel of the art falls on a point, left in `hit`. A mark projects along its axis, and only lands on skin that
 * faces that way and lies within reach. On the other side it is laid out again, so it reads well. Gives 1 on its own
 * side, 2 on the other one, and 0 where it does not land.
 */
const lands = (q: Place, art: ArtSize, x: number, y: number, z: number, ny: number, nz: number): 0 | 1 | 2 => {
  const side = q.axis === 'side';
  const centred = Math.abs(q.z) < 0.3 && !side;
  const c = Math.cos((q.rotation * Math.PI) / 180);
  const t = Math.sin((q.rotation * Math.PI) / 180);
  const scale = art.sizeInPixels / q.size;
  const reach = reachOf(q.size);
  const home = q.z < 0 ? -1 : 1;
  for (let i = 0; i < (q.bothSides && !centred ? 2 : 1); i++) {
    const s = i ? -home : home;
    const z0 = s * Math.abs(q.z);
    let du: number;
    let dv: number;
    if (side) {
      if (nz * s < 0.12 || Math.abs(z - z0) > reach) continue;
      du = s * (x - q.x);
      dv = y - q.y;
    } else {
      if (Math.abs(y - q.y) > 0.8 || (q.axis === 'top' ? ny < 0.45 : ny > -0.45)) continue;
      du = (q.axis === 'top' ? 1 : -1) * (z - z0);
      dv = x - q.x;
    }
    let a = (du * c - dv * t) * scale + art.width / 2;
    const b = (-du * t - dv * c) * scale + art.height / 2;
    if (i && q.mirrored) a = art.width - a;
    if (a > -1 && b > -1 && a < art.width + 1 && b < art.height + 1) {
      hit[0] = a;
      hit[1] = b;
      return i ? 2 : 1;
    }
  }
  return 0;
};

/** Which copy of a mark covers a point of the skin: the one at its place, the one on the other side, or none. */
export const markAt = (place: Place, art: ArtSize, [x, y, z]: readonly [number, number, number], [, ny, nz]: readonly [number, number, number]): 'home' | 'copy' | null =>
  ([null, 'home', 'copy'] as const)[lands(place, art, x, y, z, ny, nz)];

/** Reads between pixels. Outside the picture there is nothing. */
const pick = (l: Level, a: number, b: number, out: Float64Array) => {
  a -= 0.5;
  b -= 0.5;
  const X = Math.floor(a);
  const Y = Math.floor(b);
  const fx = a - X;
  const fy = b - Y;
  out.fill(0);
  for (let j = 0; j < 2; j++)
    for (let i = 0; i < 2; i++) {
      const x = X + i;
      const y = Y + j;
      if (x < 0 || y < 0 || x >= l.width || y >= l.height) continue;
      const w = (i ? fx : 1 - fx) * (j ? fy : 1 - fy);
      const e = (y * l.width + x) * 4;
      for (let c = 0; c < 4; c++) out[c] += l.rgba[e + c] * w;
    }
};

/** Leaves in `out` what a mark puts on point `k`, premultiplied from 0 to 255. False if it does not reach it. */
export type MarkSampler = (k: number, x: number, y: number, z: number, out: Float64Array) => boolean;

export const markSampler = (map: PositionMap, { place, art }: PlacedMark): MarkSampler => {
  const scale = art.sizeInPixels / place.size;
  const wanted = Math.round(Math.log2(Math.max(1, scale * map.metresPerTexel)));
  const level = art.levels[Math.max(0, Math.min(art.levels.length - 1, wanted))];
  const kx = level.width / art.width;
  const ky = level.height / art.height;
  const radius = Math.hypot(art.width, art.height) / 2 / scale + 0.05;
  return (k, x, y, z, out) => {
    if (x - place.x > radius || place.x - x > radius || !lands(place, art, x, y, z, map.normalY[k], map.normalZ[k])) return false;
    pick(level, hit[0] * kx, hit[1] * ky, out);
    return true;
  };
};
