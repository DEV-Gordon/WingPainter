import { BODY, TAIL, WING, type Axis, type Gun, type Jet, type Platform, type Zone } from '@wingpainter/engine';
import { pixelAt, areaOfName, type SideView } from './areas';
import type { Muzzle, Nozzle } from './engines';
import type { Opening } from './openings';
import { distanceTo, nearestOf } from './raster';

/** Everything that was found on an aircraft, to work out what the editor needs. */
export interface Findings {
  /** Points spread evenly over the visible skin: x, y, z. */
  readonly points: Float32Array;
  readonly normals: Float32Array;
  readonly areas: Uint8Array;
  /** 1 where a point has no paint, or sees little sky. */
  readonly covered: Uint8Array;
  /** Where left and right wear the same texels. */
  readonly shared: Uint8Array;
  readonly intakes: readonly Opening[];
  readonly nozzles: readonly Nozzle[];
  readonly muzzles: readonly Muzzle[];
  /** Corners of the parts whose name fits. */
  readonly partsLike: (name: RegExp) => Float32Array;
  readonly glass: Float32Array;
  readonly right: SideView;
  /** The name of the part of each triangle of the side view. */
  readonly nameOf: (triangle: number) => string;
  /** The farthest any corner is from the middle, on any axis. */
  readonly span: number;
  /** Metres that one texel of the sheet covers. */
  readonly texel: number;
}

export type Measures = Pick<Platform, 'range' | 'step' | 'edge' | 'zones' | 'shared' | 'shift' | 'jet' | 'gun' | 'wear'> & {
  /** What had to be assumed, one line each. */
  readonly doubts: readonly string[];
};

const RANGES = [10, 12, 15, 20, 30, 45];
const two = (v: number) => Math.round(v * 100) / 100;
/** The value that a share of the list is under. */
const share = (list: readonly number[], part: number): number => {
  const sorted = [...list].sort((a, b) => a - b);
  const at = (sorted.length - 1) * part;
  const low = Math.floor(at);
  return sorted.length ? sorted[low] + (sorted[Math.min(sorted.length - 1, low + 1)] - sorted[low]) * (at - low) : 0;
};
const middle = (list: readonly number[]) => share(list, 0.5);
const least = (list: readonly number[]) => list.reduce((a, b) => Math.min(a, b), Infinity);
const most = (list: readonly number[]) => list.reduce((a, b) => Math.max(a, b), -Infinity);

type Point = readonly [x: number, y: number, z: number, ny: number, shared: number];

export const draftOf = (found: Findings): Measures => {
  const doubts: string[] = [];
  const groups: Point[][] = [[], [], []];
  for (let k = 0; k < found.areas.length; k++)
    if (!found.covered[k]) groups[found.areas[k]].push([found.points[k * 3], found.points[k * 3 + 1], found.points[k * 3 + 2], found.normals[k * 3 + 1], found.shared[k]]);
  const skin = groups.flat();
  const body = groups[BODY];
  const tail = groups[TAIL];
  const wing = groups[WING].length > 50 ? groups[WING] : skin.filter((p) => Math.abs(p[2]) > 0.35 * found.span);
  const x0 = least(body.map((p) => p[0]));
  const x1 = most(body.map((p) => p[0]));
  const length = x1 - x0;

  /* Cuts of the body: how wide it is, its belly, and a sharp line along the side if it has one. */
  const cuts: { x: number; low: number; high: number; wide: number; line: number; sharp: boolean }[] = [];
  for (let x = x0 + 0.15 * length; x < x1 - 0.08 * length; x += 0.25) {
    const cut = body.filter((p) => Math.abs(p[0] - x) < 0.06);
    if (cut.length < 25) continue;
    const widest = cut.reduce((a, b) => (Math.abs(b[2]) > Math.abs(a[2]) ? b : a));
    const around = cut.filter((p) => Math.abs(p[1] - widest[1]) < 0.12);
    const up = around.filter((p) => p[1] > widest[1] + 0.02).map((p) => p[3]);
    const down = around.filter((p) => p[1] < widest[1] - 0.02).map((p) => p[3]);
    cuts.push({
      x,
      low: least(cut.map((p) => p[1])),
      high: most(cut.map((p) => p[1])),
      wide: Math.abs(widest[2]),
      line: widest[1],
      sharp: up.length > 2 && down.length > 2 && middle(up) > 0.35 && middle(down) < -0.12,
    });
  }
  const front = cuts.filter((c) => c.x > x0 + 0.45 * length);
  const bottom = middle(cuts.map((c) => c.low));
  const top = middle(front.map((c) => c.high));
  const half = share(cuts.map((c) => c.wide), 0.8);
  const sharp = front.filter((c) => c.sharp);
  const line = sharp.length > 0.6 * front.length ? middle(sharp.map((c) => c.line)) : bottom + 0.27 * (top - bottom);

  /* The wing: where it starts, its edges and its hinges. */
  const out = wing.map((p) => Math.abs(p[2]));
  const root = share(out, 0.01);
  const tip = most(out);
  const stations = Array.from({ length: 6 }, (_, i) => root + 0.15 * (tip - root) + (i / 5) * 0.77 * (tip - root));
  const along = (list: readonly (readonly [number, number])[], pick: (xs: readonly number[]) => number, wide: number) =>
    stations.flatMap((z) => {
      const xs = list.filter(([, at]) => Math.abs(at - z) < wide).map(([x]) => x);
      return xs.length ? [[two(z), two(pick(xs))] as const] : [];
    });
  const flat = wing.map((p) => [p[0], Math.abs(p[2])] as const);
  const lead = along(flat, (xs) => share(xs, 0.995), 0.12);
  const trail = along(flat, (xs) => share(xs, 0.005), 0.12);
  const cornersOf = (name: RegExp) => {
    const c = found.partsLike(name);
    return Array.from({ length: c.length / 3 }, (_, i) => [c[i * 3], Math.abs(c[i * 3 + 2])] as const);
  };
  const chords = (part: number) => lead.flatMap(([z, a]) => trail.filter(([other]) => other === z).map(([, b]) => [z, two(part < 0.5 ? b + part * (a - b) : a - (1 - part) * (a - b))] as const));
  const orChords = (list: readonly (readonly [number, number])[], part: number) => (list.length > 1 ? list : [...chords(part), ...(chords(part).length > 1 ? [] : [[two(root), 0] as const, [two(tip), 0] as const])]);
  const hinge = orChords(along(cornersOf(/^(flap|aileron|flaperon|elevon)/), most, 0.2), 0.25);
  const slat = orChords(along(cornersOf(/^slat/), least, 0.2), 0.85);
  const wingY = middle(wing.map((p) => p[1]));

  /* Engines and guns. */
  const jet = found.nozzles.filter((n) => n.z > -0.1).map(({ x, y, z, r }): Jet => ({ x: two(x + 0.03), y: two(y), z: Math.abs(z) < 0.1 ? 0 : two(z), r: two(r + 0.06) }));
  const gun = found.muzzles.map(({ x, y, z }): Gun => ({ x: two(x), y: two(y), z: two(z) }));

  /* Places for marks, on the right side. The canopy is the longest run of glass along the middle, up high. */
  const { right } = found;
  const canopy = longestRun(found.glass, (bottom + top) / 2 - 0.1);
  const [back, ahead] = canopy ?? [x1 - 0.28 * length, x1 - 0.12 * length];
  const lip = found.intakes.length ? most(found.intakes.map(({ high }) => high[0])) : (x0 + x1) / 2;
  const clear = clearSkin(found);
  const zones: Record<string, Zone> = {};
  const place = (name: string, from: number, to: number, want: number) => {
    const spot = bestSpot(right, clear, from, to, want);
    if (spot) zones[name] = ['side', two(spot.x), two(spot.y), two(spot.z), two(Math.min(spot.size, want)), two(Math.min(spot.size * 1.2, want * 1.3))];
    else {
      zones[name] = ['side', two((from + to) / 2), two(line + 0.2), two(0.9 * half), 0.3, 0.36];
      doubts.push(`There is little room for a number on the ${name.toLowerCase()}. Look at it before you download.`);
    }
  };
  place('Nose', back - 0.2, Math.min(x1 - 0.8, ahead + 0.8), 0.45);
  place('Intake', Math.min(lip, back) - 2.4, Math.min(lip - 0.4, back + 0.5), 0.5);
  place('Rear fuselage', x0 + 0.08 * length, x0 + 0.3 * length, 0.45);
  const fin = finSpot(right);
  zones['Tail'] = fin ? ['side', two(fin.x), two(fin.y), two(fin.z > 0.3 ? fin.z : 0), two(0.21 * fin.tall), two(0.36 * fin.tall)] : ['side', two(x0 + 0.1 * length), two(top + 0.5), 0, 0.3, 0.4];
  const at = root + 0.52 * (tip - root);
  const chord = wing.filter((p) => Math.abs(Math.abs(p[2]) - at) < 0.1);
  const [behind, before] = [least(chord.map((p) => p[0])), most(chord.map((p) => p[0]))];
  for (const [name, axis, y] of [['Wing tops', 'top', most(chord.map((p) => p[1]))], ['Under wings', 'bottom', least(chord.map((p) => p[1]))]] as const)
    zones[name] = [axis, two((behind + before) / 2), two(y), two(at), two(Math.min(0.8, 0.28 * (before - behind))), two(Math.min(1.25, 0.4 * (before - behind)))];
  if (!found.intakes.length) doubts.push('The air intake could not be found, so its inside may be painted. Look at it before you download.');

  /* Wear. */
  const wheels = cornersOfAll(found.partsLike(/^wheel/));
  const noseWheel = wheels.filter((p) => Math.abs(p[2]) < 0.35);
  const mainWheels = wheels.filter((p) => Math.abs(p[2]) >= 0.35);
  const mean = (list: readonly number[], or: number) => (list.length ? list.reduce((a, b) => a + b, 0) / list.length : or);
  const noseX = mean(noseWheel.map((p) => p[0]), x1 - 0.3 * length);
  const mainX = mean(mainWheels.map((p) => p[0]), (x0 + x1) / 2);
  const slim = cuts.length ? cuts.reduce((a, b) => (Math.abs(b.x - ahead) < Math.abs(a.x - ahead) ? b : a)).wide : half;
  const rear = jet.length ? least(jet.map(({ x }) => x)) : x0;
  const tailX = tail.length ? least(tail.map((p) => p[0])) : x0;
  const range = RANGES.find((r) => r > found.span + 0.1);
  if (!range) throw new Error('The aircraft is larger than a map can hold.');
  const high = (part: number) => two(bottom + part * (top - bottom));
  return {
    doubts,
    range,
    step: { texture: Math.round(found.texel * 20000) / 10000, sheet: Math.round(found.texel * 10000) / 10000, hero: 0.01, view: 0.02 },
    edge: { low: Math.round((line - 0.384) * 1000) / 1000, span: 0.012, half: two(half + 0.12), curve: [two((x0 + x1) / 2), 1.5, 1.3, two(length / 2)] },
    zones,
    shared: Object.keys(zones).filter((name) => isShared(skin, zones[name])),
    shift: { Nose: [0, 0], tailNumber: fin ? two(0.14 * fin.tall) : 0, tailImage: 0 },
    jet,
    gun,
    wear: {
      span: [two(root + 0.1), two(tip - 0.15)],
      hinge,
      slat,
      wingY: two(wingY),
      body: { x: [0.1, 0.17, 0.25, 0.32].map((a) => two(x1 - length * a)), y: [high(0.2), high(0.7)], z: two(0.8 * slim) },
      pod: { x: [0.1, 0.27, 0.44, 0.6, 0.78].map((a) => two(lip - a * (lip - x0))), y: [high(0.15), high(0.55)], z: two(0.85 * half) },
      oil: [two(rear + 0.5), two(rear + 0.27 * length), 0.2, two(0.6 * half), two(bottom)],
      keel: [two(rear + 1), two(noseX - 1), 0.25, two(bottom)],
      drips: [[two(tailX), two(tailX + 0.3 * length)], [two(back), two(x1 - 0.1 * length)]],
      mud: { y: two(line), nose: two(noseX - 1), main: two(mainX - 1), z: two(Math.min(1.25, mean(mainWheels.map((p) => Math.abs(p[2])), 1))) },
      boots: [two(0.55 * half), two(half), two(back - 3), two(back + 0.3)],
    },
  };
};

const cornersOfAll = (corners: Float32Array) => Array.from({ length: corners.length / 3 }, (_, i) => [corners[i * 3], corners[i * 3 + 1], corners[i * 3 + 2]] as const);

/** From where to where, along x. */
const longestRun = (glass: Float32Array, above: number): readonly [number, number] | null => {
  const panes: { from: number; to: number; wide: number }[] = [];
  for (let o = 0; o < glass.length; o += 9) {
    const xs = [glass[o], glass[o + 3], glass[o + 6]];
    const zs = [glass[o + 2], glass[o + 5], glass[o + 8]];
    if (Math.min(glass[o + 1], glass[o + 4], glass[o + 7]) <= above || Math.max(...zs.map(Math.abs)) >= 0.9) continue;
    panes.push({ from: Math.min(...xs), to: Math.max(...xs), wide: Math.max(...zs.map(Math.abs)) });
  }
  panes.sort((a, b) => a.from - b.from);
  const runs: { from: number; to: number; wide: number }[] = [];
  for (const pane of panes) {
    const run = runs.at(-1);
    if (run && pane.from <= run.to + 0.3) {
      run.to = Math.max(run.to, pane.to);
      run.wide = Math.max(run.wide, pane.wide);
    } else runs.push({ ...pane });
  }
  const size = (run: { from: number; to: number; wide: number }) => (run.to - run.from) * run.wide;
  const best = runs.reduce((a, b) => (size(b) > size(a) ? b : a), { from: 0, to: 0, wide: 0 });
  return best.to > best.from ? [best.from, best.to] : null;
};

/** Pixels of the side view where a mark would lie flat, on the body and away from steps. */
const clearSkin = ({ right, nameOf }: Findings): Uint8Array => {
  const { width, height, outer, facing, fin } = right;
  const clear = new Uint8Array(width * height);
  const isBody = new Map<string, boolean>();
  const depth = (i: number) => (outer.triangle[i] < 0 ? -9 : outer.depth[i]);
  for (let y = 1; y < height - 1; y++)
    for (let x = 1; x < width - 1; x++) {
      const i = y * width + x;
      if (outer.triangle[i] < 0 || facing[i] <= 0.72 || fin[i]) continue;
      const name = nameOf(outer.triangle[i]);
      if (!isBody.has(name)) isBody.set(name, areaOfName(name) === BODY && !name.startsWith('nozzle'));
      if (!isBody.get(name)) continue;
      const step = depth(i - 1) + depth(i + 1) + depth(i - width) + depth(i + width) - 4 * depth(i);
      if (Math.abs(step) <= 0.06) clear[i] = 1;
    }
  return clear;
};

/** The clearest place between two stations: as far as possible from anything that is not flat skin. */
const bestSpot = (view: SideView, clear: Uint8Array, from: number, to: number, want: number) => {
  const { width, height, scale, low, outer } = view;
  const [a, b] = [from, to].map((x) => Math.min(width - 1, Math.max(0, Math.floor((x - low[0]) * scale))));
  if (b - a < 5) return null;
  const nearest = nearestOf(clear.map((v) => 1 - v), width, height);
  const room = (i: number) => distanceTo(i, nearest[i], width) / scale;
  let widest = 0;
  for (let y = 0; y < height; y++) for (let x = a; x < b; x++) widest = Math.max(widest, room(y * width + x));
  const enough = Math.min(widest, want * 0.62);
  if (enough < 0.09) return null;
  const good: [number, number][] = [];
  for (let y = 0; y < height; y++) for (let x = a; x < b; x++) if (room(y * width + x) >= enough * 0.98) good.push([x, y]);
  const level = good[good.length >> 1][1];
  const cost = ([x, y]: readonly [number, number]) => Math.abs(x - (a + b) / 2) + Math.abs(y - level);
  const [x, y] = good.reduce((p, q) => (cost(q) < cost(p) ? q : p));
  const i = y * width + x;
  return { x: x / scale + low[0], y: y / scale + low[1], z: outer.depth[i], size: Math.min(want, 1.6 * room(i)) };
};

const finSpot = (view: SideView) => {
  const { fin, width, height, scale, low, outer } = view;
  const rows = Array.from({ length: height }, (_, y) => fin.subarray(y * width, (y + 1) * width));
  const lowest = rows.findIndex((row) => row.includes(1));
  if (lowest < 0) return null;
  const highest = rows.findLastIndex((row) => row.includes(1));
  const y = Math.floor(lowest + 0.55 * (highest - lowest));
  const row = rows[y];
  if (!row.includes(1)) return null;
  const x = (row.indexOf(1) + row.lastIndexOf(1)) / 2;
  const px = x / scale + low[0];
  const py = y / scale + low[1];
  return { x: px, y: py, z: outer.depth[pixelAt(view, px, py)], tall: (highest - lowest) / scale };
};

/** Whether much of the skin around a place is worn by both sides. */
const isShared = (skin: readonly Point[], [axis, x, y, z, size]: Zone): boolean => {
  const side = (axis satisfies Axis) === 'side';
  const near = skin.filter((p) => Math.abs(p[0] - x) < 0.7 * size && Math.abs(p[1] - y) < (side ? 0.5 * size : 0.3) && Math.abs(Math.abs(p[2]) - z) < (side ? 0.4 : 0.5 * size));
  return near.length > 10 && near.filter((p) => p[4]).length > 0.2 * near.length;
};
