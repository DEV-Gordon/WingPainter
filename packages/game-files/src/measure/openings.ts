import { dot, indicesOf, Near } from './near';
import type { Samples, Sky } from './sky';

/** A wide hole that is only seen from one end: an intake, or a tail pipe. */
export interface Opening {
  readonly low: readonly [number, number, number];
  readonly high: readonly [number, number, number];
  /** Its narrow side. */
  readonly width: number;
}

export interface Openings {
  readonly list: readonly Opening[];
  /** 1 for the points inside one. */
  readonly inside: Uint8Array;
}

export interface Limits {
  /** Share of what a point sees that has to be on that side. */
  readonly way: number;
  /** Narrower ones are vents and gaps. */
  readonly width: number;
}

/** Fewer points than these are not a hole. */
const LEAST = 40;

/**
 * The holes whose inside looks one `way`. `free` says which points count, `step` how far apart they are, and `keep` drops
 * the holes that are something else.
 */
export const findOpenings = (samples: Samples, sky: Sky, way: Float32Array, free: Uint8Array, limits: Limits, step: number, keep: (opening: Opening) => boolean = () => true): Openings => {
  const { count, point, normal } = samples;
  const cellSize = step * 1.25;
  /** How far apart two points of the same wall may be. */
  const reach = step * 2.5;
  const inside = new Uint8Array(count);
  /* What a point sees alone is noisy: the ones around it that face the same way count too. */
  const cells = new Map<number, number[]>();
  const keyOf = (k: number) => {
    let key = 0;
    for (let c = 0; c < 3; c++) key = key * 4096 + Math.round(point[k * 3 + c] / cellSize) + 2048;
    for (let c = 0; c < 3; c++) key = key * 3 + Math.round(normal[k * 3 + c]) + 1;
    return key;
  };
  for (let k = 0; k < count; k++) {
    if (!free[k]) continue;
    const key = keyOf(k);
    const cell = cells.get(key);
    if (cell) cell.push(k);
    else cells.set(key, [k]);
  }
  const open = new Float32Array(count);
  const side = new Float32Array(count);
  for (const cell of cells.values()) {
    let sum = 0;
    let sided = 0;
    let weight = 0;
    for (const k of cell) {
      const w = Math.min(1, sky.open[k] * 50);
      sum += sky.open[k];
      sided += way[k] * w;
      weight += w;
    }
    for (const k of cell) {
      open[k] = sum / cell.length;
      side[k] = weight > 0.02 ? sided / weight : 0;
    }
  }
  const isSeed = (k: number) => free[k] === 1 && sky.open[k] >= 0.004 && open[k] < 0.3 && side[k] > limits.way;
  const isHidden = (k: number) => free[k] === 1 && sky.open[k] < 0.004;

  /* Join the seeds that touch. */
  const seeds = indicesOf(count, isSeed);
  const near = new Near(point, seeds, reach);
  const done = new Uint8Array(count);
  const list: Opening[] = [];
  for (const start of seeds) {
    if (done[start]) continue;
    done[start] = 1;
    const group = [start];
    for (let i = 0; i < group.length; i++) {
      const k = group[i];
      near.each(point[k * 3], point[k * 3 + 1], point[k * 3 + 2], reach, (other) => {
        if (done[other] || dot(normal, k, normal, other) < 0.3) return;
        done[other] = 1;
        group.push(other);
      });
    }
    if (group.length < LEAST) continue;
    const opening = measure(point, group);
    if (opening.width < limits.width || !keep(opening)) continue;
    list.push(opening);
    for (const k of group) inside[k] = 1;
  }
  if (!list.length) return { list, inside };

  /* Follow the wall inward, where nothing is seen from outside any more. */
  const hidden = new Near(point, indicesOf(count, isHidden), reach);
  const front = [...indicesOf(count, (k) => inside[k] === 1)];
  for (let i = 0; i < front.length; i++) {
    const k = front[i];
    hidden.each(point[k * 3], point[k * 3 + 1], point[k * 3 + 2], reach, (other) => {
      if (inside[other] || dot(normal, k, normal, other) < 0.6) return;
      inside[other] = 1;
      front.push(other);
    });
  }
  /* Blades and struts: on the inner side of that wall. */
  const lining = indicesOf(count, (k) => inside[k] === 1);
  const wall = new Near(point, lining, 0.2);
  const { low, high } = boxAround(point, lining);
  const isClose = (k: number) => [0, 1, 2].every((c) => point[k * 3 + c] > low[c] - 0.45 && point[k * 3 + c] < high[c] + 0.45);
  const isBetween = (k: number) => {
    const w = wall.closest(point[k * 3], point[k * 3 + 1], point[k * 3 + 2], 0.45);
    if (w < 0) return false;
    let across = 0;
    let square = 0;
    for (let c = 0; c < 3; c++) {
      const d = point[k * 3 + c] - point[w * 3 + c];
      across += d * normal[w * 3 + c];
      square += d * d;
    }
    return across > 0.8 * Math.sqrt(square);
  };
  const blades = indicesOf(count, (k) => !inside[k] && (isSeed(k) || isHidden(k)) && isClose(k) && isBetween(k));
  /* Splitters that reach the lip: they look at the opening and have its wall all around. */
  const sparse = new Near(point, lining.filter((_, i) => i % 4 === 0), 0.45);
  const isAround = (k: number) => {
    if (!list.some(({ low, high }) => [0, 1, 2].every((c) => point[k * 3 + c] > low[c] - 0.05 && point[k * 3 + c] < high[c] + 0.05))) return false;
    let turns = 0;
    sparse.each(point[k * 3], point[k * 3 + 1], point[k * 3 + 2], 0.9, (w) => {
      const dy = point[w * 3 + 1] - point[k * 3 + 1];
      const dz = point[w * 3 + 2] - point[k * 3 + 2];
      if (Math.abs(point[w * 3] - point[k * 3]) < 0.3 && Math.hypot(dy, dz) > 0.08) turns |= 1 << (Math.floor((Math.atan2(dy, dz) / Math.PI + 1) * 4) & 7);
    });
    let all = 0;
    for (let i = 0; i < 8; i++) all += (turns >> i) & 1;
    return all >= 7;
  };
  const splitters = indicesOf(count, (k) => !inside[k] && free[k] === 1 && sky.open[k] >= 0.004 && open[k] < 0.75 && side[k] > 0.7 && isAround(k));
  for (const k of [...blades, ...splitters]) inside[k] = 1;
  return { list, inside };
};

const boxAround = (point: Float32Array, group: ArrayLike<number>) => {
  const low: [number, number, number] = [1e9, 1e9, 1e9];
  const high: [number, number, number] = [-1e9, -1e9, -1e9];
  for (let i = 0; i < group.length; i++)
    for (let c = 0; c < 3; c++) {
      low[c] = Math.min(low[c], point[group[i] * 3 + c]);
      high[c] = Math.max(high[c], point[group[i] * 3 + c]);
    }
  return { low, high };
};

const measure = (point: Float32Array, group: readonly number[]): Opening => {
  const { low, high } = boxAround(point, group);
  const mean = [0, 0, 0];
  for (const k of group) for (let c = 0; c < 3; c++) mean[c] += point[k * 3 + c] / group.length;
  let yy = 0;
  let zz = 0;
  let yz = 0;
  for (const k of group) {
    const y = point[k * 3 + 1] - mean[1];
    const z = point[k * 3 + 2] - mean[2];
    yy += (y * y) / group.length;
    zz += (z * z) / group.length;
    yz += (y * z) / group.length;
  }
  return { low, high, width: 3.4 * Math.sqrt(Math.max(0, (yy + zz) / 2 - Math.hypot((yy - zz) / 2, yz))) };
};
