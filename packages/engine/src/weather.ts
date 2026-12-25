import { along, smoothstep } from './maths';
import type { PositionMap } from './map';
import type { Gun, Platform } from './platform';
import { makeNoise, mulberry, type Noise } from './random';

/* Weathering. Every mark starts somewhere real (a hinge, a panel joint, the gun muzzle, a nozzle) and trails back with
   the airflow. */

const TOP = 0;
const BOTTOM = 1;
const RIGHT = 2;
const LEFT = 3;
const faceOf = (ny: number, nz: number) => (ny > 0.55 ? TOP : ny < -0.55 ? BOTTOM : nz > 0 ? RIGHT : LEFT);

/** Side of the cells that say which streaks are near a point, in metres. */
const CELL = 0.12;

/** `c` is z on the top and bottom, y on the sides; `other` is the remaining coordinate. */
interface Streak {
  readonly x: number;
  readonly c: number;
  readonly other: number;
  readonly length: number;
  readonly startWidth: number;
  readonly endWidth: number;
  readonly power: number;
  readonly drift: number;
  readonly k: number;
}

interface Drip {
  readonly x: number;
  readonly y: number;
  readonly length: number;
  readonly width: number;
  readonly power: number;
  readonly k: number;
}

/** Where all the dirt of one platform and one seed starts. It fits any of its maps. */
export interface WeatherPlan {
  readonly platform: Platform;
  readonly seed: number;
  readonly joints: Float32Array | null;
  readonly noise: Noise;
  /** One list per face. */
  readonly streaks: readonly ReadonlyMap<number, readonly Streak[]>[];
  /** Right side, left side. */
  readonly drips: readonly ReadonlyMap<number, readonly Drip[]>[];
  readonly phase: number;
}

/** `joints`, from `findJoints`: five numbers per point. With them, most streaks start on real joints and rivets. */
export const planWeather = (platform: Platform, seed: number, joints: Float32Array | null): WeatherPlan => {
  const random = mulberry((seed * 104729 + 5) | 0);
  const noise = makeNoise(random);
  const streaks = [0, 1, 2, 3].map(() => new Map<number, Streak[]>());
  const drips = [0, 1].map(() => new Map<number, Drip[]>());
  const between = (a: number, b: number) => a + random() * (b - a);
  const pick = <T>(list: readonly T[]) => list[Math.floor(random() * list.length)];
  const put = <T>(cells: Map<number, T[]>, low: number, high: number, item: T) => {
    for (let c = Math.floor(low / CELL); c <= Math.floor(high / CELL); c++) {
      const list = cells.get(c);
      if (list) list.push(item);
      else cells.set(c, [item]);
    }
  };
  /* The order in which numbers are drawn is part of the result: do not reorder arguments or lines below. */
  const streak = (face: number, x: number, c: number, other: number, length: number, startWidth: number, endWidth: number, power: number) => {
    const drift = between(-0.05, 0.05) * length;
    const margin = Math.max(startWidth, endWidth) * 1.8 + Math.abs(drift);
    put(streaks[face], c - margin, c + margin, { x, c, other, length, startWidth, endWidth, power, drift, k: random() * 90 });
  };
  const drip = (side: number, x: number, y: number, length: number, width: number, power: number) =>
    put(drips[side], x - width * 2, x + width * 2, { x, y, length, width, power, k: random() * 90 });

  const { wear } = platform;
  const hinge = along(wear.hinge);
  const slat = along(wear.slat);
  for (let i = 0; i < 150; i++) {
    const s = random() < 0.5 ? -1 : 1;
    const d = between(...wear.span);
    const kind = random();
    const face = random() < 0.6 ? TOP : BOTTOM;
    if (kind < 0.45) streak(face, hinge(d), s * d, wear.wingY, between(0.12, 0.5), between(0.006, 0.016), between(0.012, 0.035), between(0.35, 0.95));
    else streak(face, slat(d), s * d, wear.wingY, between(0.2, 1.1), between(0.005, 0.012), between(0.015, 0.05), between(0.2, 0.6));
  }
  for (let i = 0; i < 90; i++) {
    const face = random() < 0.5 ? RIGHT : LEFT;
    const s = face === RIGHT ? 1 : -1;
    const b = random() < 0.55 ? wear.body : wear.pod;
    streak(face, pick(b.x) + between(-0.03, 0.03), between(...b.y), s * b.z, between(0.12, 0.8), between(0.005, 0.013), between(0.012, 0.04), between(0.3, 0.85));
  }
  /* Oil under the engine bays and hydraulic fluid behind the gear. */
  const { oil, keel } = wear;
  for (let i = 0; i < 16; i++) {
    const s = random() < 0.5 ? -1 : 1;
    streak(BOTTOM, between(oil[0], oil[1]), s * between(oil[2], oil[3]), oil[4], between(0.5, 1.9), between(0.008, 0.02), between(0.02, 0.06), between(0.8, 1.25));
  }
  for (let i = 0; i < 5; i++)
    streak(BOTTOM, between(keel[0], keel[1]), between(-keel[2], keel[2]), keel[3], between(0.4, 1.5), between(0.008, 0.016), between(0.02, 0.05), between(0.7, 1.1));
  for (let i = 0; i < 70; i++)
    drip(random() < 0.5 ? 0 : 1, between(...pick(wear.drips)), between(-0.45, 0.45), between(0.06, 0.34), between(0.004, 0.012), between(0.3, 0.8));

  if (joints) {
    const count = joints.length / 5;
    for (let i = 0; i < Math.min(420, count); i++) {
      const j = Math.floor(random() * count) * 5;
      const x = joints[j];
      const y = joints[j + 1];
      const z = joints[j + 2];
      const face = faceOf(joints[j + 3], joints[j + 4]);
      const long = random() < 0.12 ? 2.4 : 1;
      if (face === TOP || face === BOTTOM) streak(face, x, z, y, between(0.08, 0.42) * long, between(0.005, 0.012), between(0.01, 0.03), between(0.35, 1));
      else if (random() < 0.65) streak(face, x, y, z, between(0.08, 0.42) * long, between(0.005, 0.012), between(0.01, 0.028), between(0.35, 1));
      else drip(face - RIGHT, x, y, between(0.05, 0.28), between(0.004, 0.01), between(0.35, 0.9));
    }
  }
  return { platform, seed, joints, noise, streaks, drips, phase: random() * 90 };
};

/** How dirty each point of a map is, from 0 to 255. */
export interface WeatherLayer {
  readonly soot: Uint8Array;
  readonly fading: Uint8Array;
  readonly dirt: Uint8Array;
}

const bell = (v: number) => Math.exp(-v * v);

export const weatherLayer = (map: PositionMap, plan: WeatherPlan): WeatherLayer => {
  const { noise: n, streaks, drips, phase } = plan;
  const { jet: jets, gun, wear } = plan.platform;
  const guns = gun ? [gun].flat() as Gun[] : [];
  const { mud, boots } = wear;
  const soot = new Uint8Array(map.count);
  const fading = new Uint8Array(map.count);
  const dirt = new Uint8Array(map.count);

  /** Each nozzle throws a cone of gas straight back: the skin gets dirty where that cone touches it, from the lip on. */
  const exhaust = (x: number, y: number, z: number) => {
    let most = 0;
    for (const J of jets) {
      if (x >= J.x + 0.6 || x <= J.x - 4) continue;
      const back = J.x - x;
      const dy = y - J.y;
      const dz = Math.abs(z) - J.z;
      const radius = Math.hypot(dy, dz);
      const angle = Math.atan2(dy, dz);
      const side = z > 0 ? 3 : 8;
      if (back > 0.004) {
        const reach = J.r + 0.12 + 0.13 * back;
        const plume = Math.exp(-Math.pow(radius / reach, 4)) * smoothstep(-0.01, 0.05, back) * Math.exp(-back / 1.5);
        if (plume <= 0.01) continue;
        const threads = 0.95 + 0.6 * n(angle * 7 + phase, back * 0.45, side) + 0.5 * n(angle * 21, back * 0.8 + phase, side) + 0.3 * n(angle * 60, back * 1.6, side);
        most = Math.max(most, plume * Math.max(0, threads) * 1.35);
      } else if (radius < J.r + 0.2) {
        const ahead = -back;
        const threads = Math.max(0, 0.8 + 0.8 * n(angle * 9, ahead * 1.5, side) + 0.5 * n(angle * 27, ahead * 3, side));
        most = Math.max(most, radius < J.r - 0.015 ? 0.9 : Math.max(Math.exp(-ahead / 0.035) * 0.95, Math.exp(-ahead / 0.17) * 0.6 * threads));
      }
    }
    return most;
  };

  /** A dark core at the muzzle that breaks into streaks along the skin. */
  const gasOf = (gun: Gun, x: number, y: number, z: number, ny: number) => {
    if (x >= gun.x + 0.1 || x <= gun.x - 2.8 || !(gun.up === undefined || (gun.up ? ny > 0.1 : y < -0.35 && z < 0.35))) return 0;
    const back = gun.x - x;
    const r = Math.hypot(y - gun.y, z - gun.z);
    const a = z < gun.z ? -r : r;
    const w = 0.055 + Math.max(0, back) * 0.075;
    const threads = 0.6 + 0.85 * n(x * 0.8, a * 24 + phase, 20) + 0.6 * n(x * 2, a * 58, 30 + phase);
    const trail = bell(r / w) * Math.exp(-back / 1.05) * Math.max(0, threads) * 2.1;
    return smoothstep(-0.06, 0.03, back) * Math.max(trail, 1.3 * bell(r / 0.1) * Math.exp(-Math.max(0, back) / 0.32));
  };

  const gunGas = (x: number, y: number, z: number, ny: number) => {
    let most = 0;
    for (const gun of guns) most = Math.max(most, gasOf(gun, x, y, z, ny));
    return most;
  };

  /** Trails from hinges, joints and leaks. */
  const trails = (x: number, y: number, z: number, face: number) => {
    const flat = face === TOP || face === BOTTOM;
    const cross = flat ? z : y;
    let most = 0;
    for (const q of streaks[face].get(Math.floor(cross / CELL)) ?? []) {
      const t = (q.x - x) / q.length;
      if (t < -0.02 || t > 1 || Math.abs((flat ? y : z) - q.other) > (flat ? 0.9 : 0.55)) continue;
      const w = q.startWidth + (q.endWidth - q.startWidth) * t;
      const e = (cross - q.c - q.drift * t + 0.006 * n(x * 7, q.k, 1)) / w;
      if (e > 2.2 || e < -2.2) continue;
      const v = q.power * Math.pow(1 - Math.max(0, t), 1.25) * bell(e) * (0.62 + 0.75 * n(x * 9, cross * 70, q.k));
      if (v > most) most = v;
    }
    if (flat) return most;
    for (const q of drips[face - RIGHT].get(Math.floor(x / CELL)) ?? []) {
      const t = (q.y - y) / q.length;
      if (t < 0 || t > 1) continue;
      const e = (x - q.x - 0.008 * n(y * 11, q.k, 2)) / q.width;
      if (e > 2 || e < -2) continue;
      const v = q.power * (1 - t * 0.75) * bell(e);
      if (v > most) most = v;
    }
    return most;
  };

  /** One possible droplet per cell, stretched along the airflow. */
  const droplet = (x: number, z: number, c: number, chance: number, size: number) => {
    const X = Math.floor(x / c / 1.6);
    const Z = Math.floor(z / c);
    if (n.hash(X, Z, 7) / 255 > chance) return 0;
    const a = n.hash(X, Z, 19) / 255;
    const b = n.hash(X, Z, 31) / 255;
    const w = size * (0.45 + 0.75 * a);
    return smoothstep(w, w * 0.55, Math.hypot((x / c / 1.6 - X - 0.3 - 0.4 * a) * 1.15, z / c - Z - 0.3 - 0.4 * b));
  };

  /** Mud thrown by the wheels: separate specks that thin out with distance. */
  const splashes = (x: number, y: number, z: number, face: number) => {
    const az = Math.abs(z);
    if (face !== BOTTOM && !(y < mud.y && az < 1.5)) return 0;
    const nose = az < 0.55 && x < mud.nose ? smoothstep(mud.nose, mud.nose - 0.2, x) * Math.exp(-(mud.nose - x) / 0.9) : 0;
    const main = az > 0.15 && az < 1.45 && x < mud.main ? smoothstep(mud.main, mud.main - 0.15, x) * Math.exp((x - mud.main) / 1.1) * bell((az - mud.z) / 0.6) : 0;
    const q = Math.max(nose, main);
    if (q <= 0.03) return 0;
    return Math.max(droplet(x, z, 0.045, q * 0.34, 0.24), droplet(x + 0.37, z, 0.017, q * 0.42, 0.3) * 0.8) * (0.5 + 0.4 * q) + q * 0.1 * Math.max(0, n(x * 5, 0, z * 7));
  };

  /** Boot scuffs on the wing roots and by the ladder. */
  const scuffs = (x: number, z: number, face: number) => {
    const az = Math.abs(z);
    if (face !== TOP || az <= boots[0] || az >= boots[1] || x <= boots[2] || x >= boots[3]) return 0;
    return smoothstep(0.05, 0.45, n(x * 3 + phase, 0, z * 2.2)) * smoothstep(0.05, 0.4, n(x * 55, 0, z * 21)) * 0.3 * smoothstep(boots[1], boots[1] - 0.4, az);
  };

  for (let k = 0; k < map.count; k++) {
    if (map.fixed[k]) continue;
    const x = map.position[k * 3];
    const y = map.position[k * 3 + 1];
    const z = map.position[k * 3 + 2];
    const ny = map.normalY[k];
    const face = faceOf(ny, map.normalZ[k]);

    const s = Math.max(exhaust(x, y, z), gunGas(x, y, z, ny));
    let d = Math.max(trails(x, y, z, face), splashes(x, y, z, face), scuffs(x, z, face));
    /* A thin film of grain, a little heavier below and toward the tail. */
    const film = 0.055 + 0.05 * n(x * 1.6, y * 14, z * 14) + 0.06 * n(x * 38, y * 38, z * 38) + (face === BOTTOM ? 0.05 : 0) + (x < -3 ? 0.03 : 0);
    d = Math.max(0, Math.min(1, d + Math.max(0, film) * (1 - d)));

    soot[k] = 255 * Math.max(0, Math.min(1, s));
    dirt[k] = 255 * d;
    fading[k] = 255 * Math.max(0, Math.min(1, (0.3 + 0.7 * Math.max(0, ny)) * (0.72 + 0.8 * n(x * 0.8, y * 0.8, z * 0.8 + 40))));
  }
  return { soot, fading, dirt };
};
