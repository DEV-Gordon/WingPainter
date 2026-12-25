/** What is in front in a picture, for each pixel. */
export interface Canvas {
  readonly width: number;
  readonly height: number;
  /** The largest third coordinate, or -1e9 where there is nothing. */
  readonly depth: Float32Array;
  /** Which triangle it is, or -1. */
  readonly triangle: Int32Array;
  /** Where in the triangle: the share of its second and third corners. */
  readonly second: Float32Array;
  readonly third: Float32Array;
}

/** Memory that is used again and again, for work that would otherwise leave hundreds of megabytes to collect. */
export class Room {
  readonly #kept = new Map<string, ArrayBuffer>();

  /** The same memory for the same name, with whatever was left in it. */
  bytes(name: string, size: number): ArrayBuffer {
    let kept = this.#kept.get(name);
    if (!kept || kept.byteLength < size) this.#kept.set(name, (kept = new ArrayBuffer(size)));
    return kept;
  }
}

export const canvasOf = (width: number, height: number, room = new Room()): Canvas => {
  const count = width * height;
  const floats = (name: string) => new Float32Array(room.bytes(name, count * 4), 0, count);
  return {
    width,
    height,
    depth: floats('depth').fill(-1e9),
    triangle: new Int32Array(room.bytes('triangle', count * 4), 0, count).fill(-1),
    second: floats('second'),
    third: floats('third'),
  };
};

/**
 * Draws triangles: nine numbers each, across and down in pixels, and the third one grows toward the eye. `only` says
 * which ones. A pixel belongs to the triangle that covers its centre.
 */
export const draw = (canvas: Canvas, corners: ArrayLike<number>, only?: (triangle: number) => boolean): void => {
  const { width, height, depth, triangle, second, third } = canvas;
  for (let t = 0, o = 0; o < corners.length; t++, o += 9) {
    if (only && !only(t)) continue;
    const x0 = corners[o];
    const y0 = corners[o + 1];
    const x1 = corners[o + 3];
    const y1 = corners[o + 4];
    const x2 = corners[o + 6];
    const y2 = corners[o + 7];
    const double = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
    if (Math.abs(double) < 1e-12) continue;
    const left = Math.max(0, Math.ceil(Math.min(x0, x1, x2) - 0.5));
    const right = Math.min(width - 1, Math.floor(Math.max(x0, x1, x2) - 0.5));
    const top = Math.max(0, Math.ceil(Math.min(y0, y1, y2) - 0.5));
    const bottom = Math.min(height - 1, Math.floor(Math.max(y0, y1, y2) - 0.5));
    const z = corners[o + 2];
    const dz1 = corners[o + 5] - z;
    const dz2 = corners[o + 8] - z;
    for (let y = top; y <= bottom; y++)
      for (let x = left, i = y * width + left; x <= right; x++, i++) {
        const u = ((x + 0.5 - x0) * (y2 - y0) - (x2 - x0) * (y + 0.5 - y0)) / double;
        const v = ((x1 - x0) * (y + 0.5 - y0) - (x + 0.5 - x0) * (y1 - y0)) / double;
        if (u < -1e-9 || v < -1e-9 || u + v > 1 + 1e-9) continue;
        const near = z + u * dz1 + v * dz2;
        if (near <= depth[i]) continue;
        depth[i] = near;
        triangle[i] = t;
        second[i] = u;
        third[i] = v;
      }
  }
};

/** Draws both ends at once: what is nearest to the eye and what is farthest from it. */
export const drawBoth = (corners: Float32Array, side: number, near: Float32Array, far: Float32Array): void => {
  near.fill(-1e9);
  far.fill(1e9);
  for (let o = 0; o < corners.length; o += 9) {
    const x0 = corners[o];
    const y0 = corners[o + 1];
    const x1 = corners[o + 3];
    const y1 = corners[o + 4];
    const x2 = corners[o + 6];
    const y2 = corners[o + 7];
    const left = Math.max(0, Math.ceil(Math.min(x0, x1, x2) - 0.5));
    const right = Math.min(side - 1, Math.floor(Math.max(x0, x1, x2) - 0.5));
    if (left > right) continue;
    const top = Math.max(0, Math.ceil(Math.min(y0, y1, y2) - 0.5));
    const bottom = Math.min(side - 1, Math.floor(Math.max(y0, y1, y2) - 0.5));
    if (top > bottom) continue;
    const double = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
    if (Math.abs(double) < 1e-9) continue;
    const ux = (y2 - y0) / double;
    const uy = (x0 - x2) / double;
    const vx = (y0 - y1) / double;
    const vy = (x1 - x0) / double;
    const z = corners[o + 2];
    const dz1 = corners[o + 5] - z;
    const dz2 = corners[o + 8] - z;
    for (let y = top; y <= bottom; y++) {
      let u = (left + 0.5 - x0) * ux + (y + 0.5 - y0) * uy;
      let v = (left + 0.5 - x0) * vx + (y + 0.5 - y0) * vy;
      for (let x = left, i = y * side + left; x <= right; x++, i++, u += ux, v += vx) {
        if (u < -1e-7 || v < -1e-7 || u + v > 1.0000001) continue;
        const depth = z + u * dz1 + v * dz2;
        if (depth > near[i]) near[i] = depth;
        if (depth < far[i]) far[i] = depth;
      }
    }
  }
};

/** For each pixel, the nearest one that is marked, as its index. A good approximation, in two passes. */
export const nearestOf = (marked: ArrayLike<number | boolean>, width: number, height: number, room = new Room(), name = 'nearest'): Int32Array => {
  const count = width * height;
  const nearest = new Int32Array(room.bytes(name, count * 4), 0, count).fill(-1);
  for (let i = 0; i < nearest.length; i++) if (marked[i]) nearest[i] = i;
  const distance = new Float32Array(room.bytes('distance', count * 4), 0, count).fill(1e12);
  for (let i = 0; i < nearest.length; i++) if (marked[i]) distance[i] = 0;
  const look = (i: number, x: number, y: number, from: number) => {
    const n = nearest[from];
    if (n < 0) return;
    const nx = n % width;
    const d = (nx - x) ** 2 + ((n - nx) / width - y) ** 2;
    if (d < distance[i]) {
      distance[i] = d;
      nearest[i] = n;
    }
  };
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      if (!distance[i]) continue;
      if (x) look(i, x, y, i - 1);
      if (y) {
        look(i, x, y, i - width);
        if (x) look(i, x, y, i - width - 1);
        if (x < width - 1) look(i, x, y, i - width + 1);
      }
    }
    for (let x = width - 2; x >= 0; x--) if (distance[y * width + x]) look(y * width + x, x, y, y * width + x + 1);
  }
  for (let y = height - 1; y >= 0; y--) {
    for (let x = width - 1; x >= 0; x--) {
      const i = y * width + x;
      if (!distance[i]) continue;
      if (x < width - 1) look(i, x, y, i + 1);
      if (y < height - 1) {
        look(i, x, y, i + width);
        if (x) look(i, x, y, i + width - 1);
        if (x < width - 1) look(i, x, y, i + width + 1);
      }
    }
    for (let x = 1; x < width; x++) if (distance[y * width + x]) look(y * width + x, x, y, y * width + x - 1);
  }
  return nearest;
};

/** How far a pixel is from the one that `nearestOf` gave, in pixels. */
export const distanceTo = (i: number, nearest: number, width: number): number =>
  nearest < 0 ? 1e6 : Math.hypot((i % width) - (nearest % width), Math.floor(i / width) - Math.floor(nearest / width));

/** Turns on every pixel with one that is on within a square of `reach` on each side. `grow` false turns them off instead. */
export const spread = (mask: Uint8Array, width: number, height: number, reach: number, grow = true): Uint8Array => {
  const want = grow ? 1 : 0;
  const pass = (from: Uint8Array, count: number, length: number, step: number, next: number) => {
    const to = new Uint8Array(from.length);
    for (let line = 0; line < count; line++) {
      const start = line * next;
      let last = -1e9;
      let ahead = 0;
      for (let k = 0; k < length; k++) {
        for (; ahead < length && ahead <= k + reach; ahead++) if (!!from[start + ahead * step] === !!want) last = ahead;
        /* `last` is the farthest one seen so far; the nearest behind is enough if it is within reach. */
        to[start + k * step] = last >= k - reach ? want : 1 - want;
      }
    }
    return to;
  };
  return pass(pass(mask, height, width, 1, width), width, height, width, 1);
};
