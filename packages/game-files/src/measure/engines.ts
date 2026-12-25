import type { Part } from '../read/model';
import { boxOf } from './soup';

/** The lip of a nozzle, on its own side. */
export interface Nozzle {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** The radius of the hole. */
  readonly r: number;
  /** Whether its ring was found on the shape. If not, it is where the flame begins. */
  readonly ring: boolean;
}

const STEP = 0.02;
const AHEAD = 0.3;
const TURNS = 24;
/** Farther from the axis there is no wall of this engine. */
const WIDEST = 1.1;

/** Cuts the solid parts along the axis of a flame and keeps the last cut that is a ring. */
const ringOf = (solid: Float32Array, x: number, y: number, z: number, end: number): { readonly x: number; readonly r: number } | null => {
  const start = x + AHEAD;
  const cuts = Math.max(1, Math.ceil((start - end) / STEP) + 1);
  const wall = new Float32Array(cuts * TURNS).fill(9);
  for (let t = 0; t < solid.length; t += 9) {
    const most = Math.max(solid[t], solid[t + 3], solid[t + 6]);
    const least = Math.min(solid[t], solid[t + 3], solid[t + 6]);
    if (least > start || most < end) continue;
    const reach = (o: number) => Math.hypot(solid[t + o] - y, solid[t + o + 1] - z);
    if (Math.min(reach(1), reach(4), reach(7)) > WIDEST + 0.6) continue;
    for (let i = Math.max(0, Math.ceil((start - most) / STEP)); i <= Math.min(cuts - 1, Math.floor((start - least) / STEP)); i++) {
      const at = start - i * STEP;
      const line: number[] = [];
      for (let e = 0; e < 3; e++) {
        const a = t + e * 3;
        const b = t + ((e + 1) % 3) * 3;
        if ((solid[a] - at) * (solid[b] - at) >= 0) continue;
        const share = (at - solid[a]) / (solid[b] - solid[a]);
        line.push(solid[a + 1] + share * (solid[b + 1] - solid[a + 1]) - y, solid[a + 2] + share * (solid[b + 2] - solid[a + 2]) - z);
      }
      if (line.length < 4) continue;
      const parts = Math.max(1, Math.ceil(Math.hypot(line[2] - line[0], line[3] - line[1]) / 0.02));
      for (let j = 0; j <= parts; j++) {
        const py = line[0] + ((line[2] - line[0]) * j) / parts;
        const pz = line[1] + ((line[3] - line[1]) * j) / parts;
        const distance = Math.hypot(py, pz);
        const turn = i * TURNS + (Math.floor(((Math.atan2(py, pz) / Math.PI + 1) / 2) * TURNS) % TURNS);
        if (distance > 0.08 && distance < wall[turn]) wall[turn] = distance;
      }
    }
  }
  let ring: { x: number; r: number } | null = null;
  let gap = 0;
  for (let i = 0; i < cuts; i++) {
    const row = [...wall.subarray(i * TURNS, (i + 1) * TURNS)].filter((d) => d < WIDEST).sort((a, b) => a - b);
    if (row.length >= 20 && row[Math.floor(row.length * 0.9)] < row[Math.floor(row.length * 0.1)] * 2.2) {
      ring = { x: start - i * STEP, r: row[row.length >> 1] };
      gap = 0;
    } else if (ring && ++gap > 25) break;
  }
  return ring;
};

/** Every flame of a model has the start of its axis at its own origin. */
export const findNozzles = (flames: readonly Part[], origins: ReadonlyMap<string, readonly [number, number, number]>, solid: Float32Array): Nozzle[] => {
  const found: Nozzle[] = [];
  const names = new Set<string>();
  for (const flame of flames) {
    const origin = origins.get(flame.name);
    if (!origin || !flame.corners.length || names.has(flame.name)) continue;
    names.add(flame.name);
    const [x, y, z] = origin;
    const { low, high } = boxOf(flame.corners);
    const ring = ringOf(solid, x, y, z, Math.min(low[0], x - 0.2));
    if (ring) found.push({ x: ring.x, y, z, r: ring.r, ring: true });
    else found.push({ x: Math.min(x, high[0]), y, z, r: Math.min(0.6, Math.max(0.15, Math.min(high[1] - low[1], high[2] - low[2]) / 2)), ring: false });
  }
  /* Beside an engine with its ring, a flame without one is a rocket for take-off. */
  const rings = found.filter(({ ring }) => ring);
  return alike(rings.length ? rings : found);
};

/** Two engines that should be the same are made the same. The same one twice counts once. */
const alike = (nozzles: readonly Nozzle[]): Nozzle[] => {
  const alone = nozzles.filter((n, i) => !nozzles.slice(0, i).some((o) => Math.hypot(o.y - n.y, o.z - n.z) < 0.15));
  return alone.map((n) => {
    const other = alone.find((o) => o !== n && Math.sign(o.z) !== Math.sign(n.z) && Math.abs(o.y - n.y) < 0.15 && Math.abs(Math.abs(o.z) - Math.abs(n.z)) < 0.15);
    if (!other || Math.abs(n.z) < 0.1) return n;
    const z = (Math.abs(n.z) + Math.abs(other.z)) / 2;
    /* The last one of the two lips is the one that is not cut short by something else. */
    return { ...n, x: Math.min(n.x, other.x), y: (n.y + other.y) / 2, z: Math.sign(n.z) * z, r: (n.r + other.r) / 2 };
  });
};

export interface Muzzle {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

/** Where the flash of each gun begins. Those far from the skin belong to a pod. */
export const findMuzzles = (flashes: readonly Part[], guns: readonly Part[], distanceToSkin: (x: number, y: number, z: number) => number): Muzzle[] => {
  const seen: Muzzle[] = [];
  const add = (muzzle: Muzzle) => {
    if (distanceToSkin(muzzle.x, muzzle.y, muzzle.z) > 0.3) return;
    if (!seen.some((m) => Math.hypot(m.x - muzzle.x, m.y - muzzle.y, m.z - muzzle.z) < 0.08)) seen.push(muzzle);
  };
  for (const { corners } of flashes) {
    if (!corners.length) continue;
    const { low, high } = boxOf(corners);
    add({ x: low[0], y: (low[1] + high[1]) / 2, z: (low[2] + high[2]) / 2 });
  }
  if (seen.length) return seen;
  for (const { corners } of guns) {
    if (!corners.length) continue;
    const { low, high } = boxOf(corners);
    add({ x: high[0], y: (low[1] + high[1]) / 2, z: (low[2] + high[2]) / 2 });
  }
  return seen;
};
