import { rgb, type Rgb } from './maths';
import { inArea, type PositionMap } from './map';
import { LAID, layAlong, readerOf } from './own-brushes';
import type { PaintLayer, PathStroke, ShapeStroke, Stroke } from './project';
import { makeNoise, mulberry } from './random';
import { placeShape, type PlacedShape } from './shapes';
import { TIPS } from './tips';

/* Free painting. A stroke is a tool, a colour and a path of points on the skin. It keeps its shape at any resolution
   and crosses from one part to the next. */

/** A stroke without its path. */
export type Brush = Omit<PathStroke, 'path' | 'pressure'>;

/** Sides of the cells where points are looked for, in metres: small ones for thin brushes. */
const FINE = 1 / 16;
const COARSE = 1 / 4;
const THIN = 1 / 8;
/** For cells whose numbers go from -512 to 511: 32 m each way with the small ones. */
const keyOf = (i: number, j: number, l: number) => ((i + 512) << 20) | ((j + 512) << 10) | (l + 512);

type Cells = ReadonlyMap<number, Int32Array>;
const cellsFor = new WeakMap<PositionMap, Map<number, Cells>>();

/** The points of a map in each cell, without those that are never painted. Kept with the map. */
const cellsOf = (map: PositionMap, side: number): Cells => {
  let sizes = cellsFor.get(map);
  if (!sizes) cellsFor.set(map, (sizes = new Map()));
  const kept = sizes.get(side);
  if (kept) return kept;
  const { count, fixed, position } = map;
  const slotOf = new Int32Array(count).fill(-1);
  const slots = new Map<number, number>();
  const found: number[] = [];
  let last = -1;
  let slot = -1;
  for (let k = 0; k < count; k++) {
    if (fixed[k]) continue;
    const key = keyOf(Math.floor(position[k * 3] / side), Math.floor(position[k * 3 + 1] / side), Math.floor(position[k * 3 + 2] / side));
    /* Neighbours on the sheet are neighbours in space: most of the time it is the cell of the one before. */
    if (key !== last) {
      last = key;
      slot = slots.get(key) ?? -1;
      if (slot < 0) {
        slots.set(key, (slot = found.length));
        found.push(0);
      }
    }
    slotOf[k] = slot;
    found[slot]++;
  }
  const points = new Int32Array(count);
  const next = new Int32Array(found.length);
  for (let i = 1; i < found.length; i++) next[i] = next[i - 1] + found[i - 1];
  const starts = next.slice();
  for (let k = 0; k < count; k++) if (slotOf[k] >= 0) points[next[slotOf[k]]++] = k;
  const cells = new Map([...slots].map(([key, i]) => [key, points.subarray(starts[i], next[i])]));
  sizes.set(side, cells);
  return cells;
};

/** Runs through the points that may be inside a shape. */
const eachIn = (map: PositionMap, { boxes }: PlacedShape, visit: (k: number) => void): void => {
  /* The coarse cells: a shape is seldom as thin as a brush. */
  for (const [key, points] of cellsOf(map, COARSE)) {
    const cell = [(key >>> 20) - 512, ((key >> 10) & 1023) - 512, (key & 1023) - 512];
    if (boxes.some(([low, high]) => cell.every((c, i) => c * COARSE <= high[i] && (c + 1) * COARSE >= low[i]))) for (let i = 0; i < points.length; i++) visit(points[i]);
  }
};

/** The points a shape paints, and what it leaves on each: red, green, blue and coverage, multiplied by its strength. */
interface Stamp {
  readonly points: readonly number[];
  readonly paint: readonly number[];
}

const stampOf = (map: PositionMap, shape: ShapeStroke): Stamp => {
  if (shape.hidden) return { points: [], paint: [] };
  const placed = placeShape(map, shape);
  const { position } = map;
  const out = new Float64Array(4);
  const points: number[] = [];
  const paint: number[] = [];
  eachIn(map, placed, (k) => {
    if (!placed.sample(k, position[k * 3], position[k * 3 + 1], position[k * 3 + 2], out)) return;
    points.push(k);
    for (let c = 0; c < 4; c++) paint.push(out[c] * shape.strength);
  });
  return { points, paint };
};

/** Lays entry `n` of a stamp on the colour of its point. */
const press = (wet: Wet, { paint }: Stamp, n: number) => {
  const v = paint[n * 4 + 3];
  for (let c = 0; c < 4; c++) wet[c] = round(wet[c] * (1 - v) + paint[n * 4 + c] * (c === 3 ? FULL : LEVEL));
};

/** The last shape of a list that paints a point of the map. */
export const shapeOver = (map: PositionMap, strokes: readonly Stroke[], k: number): ShapeStroke | null => {
  const out = new Float64Array(4);
  return strokes.findLast((s): s is ShapeStroke => s.tool === 'shape' && !s.hidden && placeShape(map, s).sample(k, map.position[k * 3], map.position[k * 3 + 1], map.position[k * 3 + 2], out)) ?? null;
};

const sprayGrain = makeNoise(mulberry(99));

/** A brush does not reach through a thin wing: it skips skin that faces this far away from it. */
const FACES_AWAY = -0.15;

/** Numbers per segment: start, end, normal y, normal z, pressure at the start and at the end. */
const SEGMENT = 10;

/** The path of a stroke as segments. On both sides, each one has its twin across the aircraft. */
const segmentsOf = ({ path: p, pressure = [], bothSides }: PathStroke): number[] => {
  const out: number[] = [];
  for (let i = 0; i < p.length; i += 6) {
    const starts = p[i + 5];
    const lone = starts && (i + 6 >= p.length || p[i + 11]);
    if (starts && !lone) continue;
    const j = starts || i === 0 ? i : i - 6;
    const from = pressure[j / 6] ?? 1;
    const to = pressure[i / 6] ?? 1;
    out.push(p[j], p[j + 1], p[j + 2], p[i], p[i + 1], p[i + 2], p[i + 3], p[i + 4], from, to);
    if (bothSides) out.push(p[j], p[j + 1], -p[j + 2], p[i], p[i + 1], -p[i + 2], p[i + 3], -p[i + 4], from, to);
  }
  return out;
};

/** How far to one side of the segment the last measured point lies, and the pressure next to it. */
let across = 0;
let pressed = 1;

/** Distance from a point to segment `e`, or `reach` if it is farther. Leaves `across` and `pressed` ready. */
const distanceTo = (S: Float32Array, e: number, x: number, y: number, z: number, reach: number) => {
  const bx = S[e + 3] - S[e];
  const by = S[e + 4] - S[e + 1];
  const bz = S[e + 5] - S[e + 2];
  const l = bx * bx + by * by + bz * bz;
  const t = l ? Math.max(0, Math.min(1, ((x - S[e]) * bx + (y - S[e + 1]) * by + (z - S[e + 2]) * bz) / l)) : 0;
  const ex = x - S[e] - t * bx;
  const ey = y - S[e + 1] - t * by;
  const ez = z - S[e + 2] - t * bz;
  const far = ex * ex + ey * ey + ez * ez;
  if (far >= reach * reach) return reach;
  const ny = S[e + 6];
  const nz = S[e + 7];
  pressed = S[e + 8] + (S[e + 9] - S[e + 8]) * t;
  across = l > 1e-9 ? ((by * nz - bz * ny) * ex - bx * nz * ey + bx * ny * ez) / Math.sqrt(l) : Math.abs(ny) > Math.abs(nz) ? ez : ey;
  return Math.sqrt(far);
};

const easeRim = (e: number) => {
  const q = Math.min(1, e / 0.14);
  return q * q * (3 - 2 * q);
};

/** How much a stroke covers a point at distance `d` from its path. `v` runs across the stroke, `w` across the airflow. */
const coverAt = (q: Brush, step: number, d: number, x: number, y: number, z: number, v: number, w: number) => {
  const r = q.radius;
  if (q.tool === 'airbrush') {
    const f = 1 - d / r;
    const grain = sprayGrain.hash(Math.floor(x * 110), Math.floor(y * 110), Math.floor(z * 110)) / 255;
    return Math.min(1, f * f * (3 - 2 * f) * (0.75 + 0.5 * grain));
  }
  if (q.tip) {
    const e = 1 - d / r;
    return TIPS[q.tip](x, y, z, e, v, w, r, q.tipSeed ?? 0) * easeRim(e);
  }
  const f = Math.min(1, (r - d) / Math.max(r * q.softness, Math.min(step, r)));
  return f * f * (3 - 2 * f);
};

/**
 * What the strokes of a layer leave on each point of a map: red, green, blue and coverage, the colour already multiplied
 * by the coverage. Kept in steps of 1/256 of a level and rounded after every stroke, so adding strokes one by one gives
 * exactly the same as painting them all at once.
 */
export type StrokeBuffer = Uint16Array<ArrayBuffer>;
export const LEVEL = 256;
const FULL = 255 * LEVEL;
const emptyStrokes = (map: PositionMap): StrokeBuffer => new Uint16Array(map.count * 4);
const round = (v: number) => (v + 0.5) | 0;

/** Red, green, blue and coverage of the point being painted. */
type Wet = [number, number, number, number];

const lay = (wet: Wet, color: Rgb | null, v: number) => {
  const w = 1 - v;
  const adds = color ? v * LEVEL : 0;
  wet[0] = round(wet[0] * w + (color ? color[0] * adds : 0));
  wet[1] = round(wet[1] * w + (color ? color[1] * adds : 0));
  wet[2] = round(wet[2] * w + (color ? color[2] * adds : 0));
  wet[3] = round(wet[3] * w + 255 * adds);
};

/** An eraser has none. */
const inkOf = ({ tool, color }: Brush): Rgb | null => (tool === 'eraser' ? null : rgb(color ?? '#000000'));

/** How much one stroke covers each point of a map, from 0 to 1: the most of its segments, so it never darkens itself. */
class Coverage {
  readonly at: Float64Array;
  #changed: number[] = [];
  /** 1 on the points in `#changed`. */
  readonly #marked: Uint8Array;

  constructor(private readonly map: PositionMap) {
    this.at = new Float64Array(map.count);
    this.#marked = new Uint8Array(map.count);
  }

  /** The points that changed since the last time this was asked. */
  take(): readonly number[] {
    const changed = this.#changed;
    for (const k of changed) this.#marked[k] = 0;
    this.#changed = [];
    return changed;
  }

  #cover(k: number, v: number): void {
    this.at[k] = v;
    if (this.#marked[k]) return;
    this.#marked[k] = 1;
    this.#changed.push(k);
  }

  /** The drawings of an own tip, from the one that comes after point `from` of the path. */
  #lay(stroke: PathStroke, from: number): void {
    const { map, at } = this;
    const { position, normalY, normalZ, metresPerTexel } = map;
    const r = stroke.radius;
    const read = readerOf(stroke.own!.brush, metresPerTexel / (2 * r));
    if (!read) return;
    const { laid, after } = layAlong(stroke);
    const reach = r * Math.SQRT2;
    const side = r <= THIN ? FINE : COARSE;
    const cells = cellsOf(map, side);
    for (let n = Math.max(0, after.findIndex((point) => point >= from)); n < after.length; n++) {
      if (after[n] < from) return;
      const e = n * LAID;
      const [cx, cy, cz, ny, nz, felt] = [laid[e], laid[e + 1], laid[e + 2], laid[e + 9], laid[e + 10], laid[e + 11]];
      const last = [cx, cy, cz].map((v) => Math.floor((v + reach) / side));
      for (let i = Math.floor((cx - reach) / side); i <= last[0]; i++)
        for (let j = Math.floor((cy - reach) / side); j <= last[1]; j++)
          for (let l = Math.floor((cz - reach) / side); l <= last[2]; l++)
            for (const k of cells.get(keyOf(i, j, l)) ?? []) {
              if (at[k] >= 1 || normalY[k] * ny + normalZ[k] * nz < FACES_AWAY) continue;
              const x = position[k * 3] - cx;
              const y = position[k * 3 + 1] - cy;
              const z = position[k * 3 + 2] - cz;
              const u = (x * laid[e + 3] + y * laid[e + 4] + z * laid[e + 5]) / r;
              const v = (x * laid[e + 6] + y * laid[e + 7] + z * laid[e + 8]) / r;
              if (Math.abs(u) >= 1 || Math.abs(v) >= 1 || Math.abs(y * ny + z * nz) > r) continue;
              const covers = read((u + 1) / 2, (1 - v) / 2) * felt;
              if (covers > at[k]) this.#cover(k, covers);
            }
    }
  }

  /** With an own tip, `from` skips what comes before that point of the path, which is already here. */
  add(stroke: PathStroke, from = 0): void {
    if (stroke.own) return this.#lay(stroke, from);
    const { map, at } = this;
    const { position, normalY, normalZ, metresPerTexel } = map;
    const r = stroke.radius;
    const side = r <= THIN ? FINE : COARSE;
    const cells = cellsOf(map, side);
    const segments = Float32Array.from(segmentsOf(stroke));
    const box = new Int32Array(6);
    let near: Int32Array[] = [];
    for (let e = 0; e < segments.length; e += SEGMENT) {
      let moved = !e;
      for (let i = 0; i < 3; i++) {
        const low = Math.floor((Math.min(segments[e + i], segments[e + i + 3]) - r) / side);
        const high = Math.floor((Math.max(segments[e + i], segments[e + i + 3]) + r) / side);
        moved ||= box[i] !== low || box[i + 3] !== high;
        box[i] = low;
        box[i + 3] = high;
      }
      if (moved) {
        near = [];
        for (let x = box[0]; x <= box[3]; x++)
          for (let y = box[1]; y <= box[4]; y++)
            for (let z = box[2]; z <= box[5]; z++) {
              const points = cells.get(keyOf(x, y, z));
              if (points) near.push(points);
            }
      }
      for (const points of near)
        for (let i = 0; i < points.length; i++) {
          const k = points[i];
          const was = at[k];
          if (was >= 1) continue;
          const ny = normalY[k];
          const nz = normalZ[k];
          if (ny * segments[e + 6] + nz * segments[e + 7] < FACES_AWAY) continue;
          const x = position[k * 3];
          const y = position[k * 3 + 1];
          const z = position[k * 3 + 2];
          const d = distanceTo(segments, e, x, y, z, r);
          if (d >= r) continue;
          const v = coverAt(stroke, metresPerTexel, d, x, y, z, across, Math.abs(ny) > Math.abs(nz) ? z : y) * pressed;
          if (v <= was) continue;
          this.#cover(k, v);
        }
    }
  }
}

/** How much a stroke covers a point of the plane y = 0, seen from above. For small pictures. */
export const coverFromAbove = (stroke: PathStroke, step: number): ((x: number, z: number) => number) => {
  const segments = Float32Array.from(segmentsOf(stroke));
  return (x, z) => {
    let most = 0;
    for (let e = 0; e < segments.length; e += SEGMENT) {
      const d = distanceTo(segments, e, x, 0, z, stroke.radius);
      if (d < stroke.radius) most = Math.max(most, coverAt(stroke, step, d, x, 0, z, across, z) * pressed);
    }
    return most;
  };
};

/** What a stroke covered up. */
interface Covered {
  readonly points: Int32Array;
  readonly was: Uint16Array;
}

/** As many as the steps of the history, while they fit. */
const MOST_COVERED = 60;
const MOST_BYTES = 48 * 2 ** 20;

/** What there is below and above the shape that is being changed. It is painted alone, over and over. */
interface Pivot {
  readonly index: number;
  readonly before: readonly Stroke[];
  readonly after: readonly Stroke[];
  readonly below: StrokeBuffer;
  /** What the strokes above do to any colour: how much of it they let through, and what they add. */
  readonly through: Float32Array;
  readonly adds: Float32Array;
  points: readonly number[];
}

/** The shape that is the only difference between two lists, by its place. Or -1. */
const changedShape = (a: readonly Stroke[], b: readonly Stroke[]): number => {
  if (a.length !== b.length) return -1;
  const n = a.findIndex((stroke, i) => stroke !== b[i]);
  if (n < 0) return -1;
  const [was, is] = [a[n], b[n]];
  if (was.tool !== 'shape' || is.tool !== 'shape' || was.id !== is.id) return -1;
  for (let i = n + 1; i < a.length; i++) if (a[i] !== b[i]) return -1;
  return n;
};

/** The strokes of a layer on one map. It follows the list of the layer, and only does what is new or was taken back. */
export class PaintedStrokes {
  readonly buffer: StrokeBuffer;
  #strokes: readonly Stroke[] = [];
  /** Of the last strokes, to take them back. */
  #covered: Covered[] = [];
  #bytes = 0;
  #coverage: Coverage | null = null;
  #pivot: Pivot | null = null;

  constructor(private readonly map: PositionMap) {
    this.buffer = emptyStrokes(map);
  }

  /**
   * Like `follow`, but if a shape is all that changed, only what it covers is painted again, however much there is over
   * it. The result may be off by a fraction of a level: for what shows while it is dragged. Gives the points that
   * changed, or null if it had to be `follow`.
   */
  followShape(strokes: readonly Stroke[]): Int32Array | null {
    const n = changedShape(this.#strokes, strokes);
    if (n < 0) {
      this.follow(strokes);
      return null;
    }
    const { map, buffer } = this;
    const pivot = this.#pivotAt(n);
    const stamp = stampOf(map, strokes[n] as ShapeStroke);
    const wet: Wet = [0, 0, 0, 0];
    const show = (k: number) => {
      for (let c = 0; c < 4; c++) buffer[k * 4 + c] = Math.min(FULL, round(wet[c] * pivot.through[k] + pivot.adds[k * 4 + c]));
    };
    const read = (k: number) => {
      for (let c = 0; c < 4; c++) wet[c] = pivot.below[k * 4 + c];
    };
    for (const k of pivot.points) {
      read(k);
      show(k);
    }
    stamp.points.forEach((k, i) => {
      read(k);
      press(wet, stamp, i);
      show(k);
    });
    const changed = Int32Array.from(new Set([...pivot.points, ...stamp.points]));
    pivot.points = stamp.points;
    this.#strokes = strokes;
    /* What was covered up is no longer what is there. */
    this.#covered = [];
    this.#bytes = 0;
    return changed;
  }

  #pivotAt(index: number): Pivot {
    const now = this.#strokes;
    const kept = this.#pivot;
    const same = (a: readonly Stroke[], from: number) => a.every((stroke, i) => stroke === now[from + i]);
    if (kept?.index === index && kept.before.length + kept.after.length === now.length - 1 && same(kept.before, 0) && same(kept.after, index + 1)) return kept;
    const { map } = this;
    const before = now.slice(0, index);
    const after = now.slice(index + 1);
    const below = new PaintedStrokes(map);
    below.follow(before);
    const through = new Float32Array(map.count).fill(1);
    const adds = new Float32Array(map.count * 4);
    let coverage: Coverage | null = null;
    for (const stroke of after) {
      const lay = (k: number, v: number, add: (c: number) => number) => {
        through[k] *= 1 - v;
        for (let c = 0; c < 4; c++) adds[k * 4 + c] = adds[k * 4 + c] * (1 - v) + add(c);
      };
      if (stroke.tool === 'shape') {
        const { points, paint } = stampOf(map, stroke);
        points.forEach((k, i) => lay(k, paint[i * 4 + 3], (c) => paint[i * 4 + c] * (c === 3 ? FULL : LEVEL)));
      } else if (stroke.tool === 'group') {
        const layer = new PaintedStrokes(map);
        layer.follow(stroke.strokes);
        for (let k = 0; k < map.count; k++) if (layer.buffer[k * 4 + 3]) lay(k, (layer.buffer[k * 4 + 3] / FULL) * stroke.strength, (c) => layer.buffer[k * 4 + c] * stroke.strength);
      } else {
        const ink = stroke.tool === 'fill' ? rgb(stroke.color) : inkOf(stroke);
        const add = (v: number) => (c: number) => (ink ? (c === 3 ? 255 : ink[c]) * v * LEVEL : 0);
        if (stroke.tool === 'fill') {
          for (const k of pointsWhere(map, (k) => !map.fixed[k] && inArea(stroke.area, map.part[k]))) lay(k, stroke.strength, add(stroke.strength));
          continue;
        }
        coverage ??= new Coverage(map);
        coverage.add(stroke);
        for (const k of coverage.take()) {
          const v = coverage.at[k] * stroke.strength;
          coverage.at[k] = 0;
          lay(k, v, add(v));
        }
      }
    }
    return (this.#pivot = { index, before, after, below: below.buffer, through, adds, points: stampOf(map, now[index] as ShapeStroke).points });
  }

  /** How many strokes of a list are already here, if nothing has to be painted again to get to it. */
  sharedWith(strokes: readonly Stroke[]): number {
    const now = this.#strokes;
    if (now === strokes) return now.length;
    const most = Math.min(now.length, strokes.length);
    let same = 0;
    while (same < most && now[same] === strokes[same]) same++;
    return now.length - same <= this.#covered.length ? same : 0;
  }

  follow(strokes: readonly Stroke[]): void {
    if (strokes === this.#strokes) return;
    /* As large as the picture, and only good while a shape is being changed. */
    this.#pivot = null;
    const same = this.sharedWith(strokes);
    if (this.#strokes.length - same <= this.#covered.length) for (let n = this.#strokes.length; n > same; n--) this.#takeBack();
    else {
      this.buffer.fill(0);
      this.#covered = [];
      this.#bytes = 0;
    }
    for (let n = same; n < strokes.length; n++) this.#add(strokes[n], strokes.length - n <= MOST_COVERED);
    this.#coverage = null;
    this.#strokes = strokes;
  }

  #takeBack(): void {
    const { points, was } = this.#covered.pop()!;
    this.#bytes -= points.byteLength + was.byteLength;
    for (let i = 0; i < points.length; i++) for (let c = 0; c < 4; c++) this.buffer[points[i] * 4 + c] = was[i * 4 + c];
  }

  #add(stroke: Stroke, remember: boolean): void {
    const { map, buffer } = this;
    if (stroke.tool === 'group') {
      const layer = new PaintedStrokes(map);
      layer.follow(stroke.strokes);
      const points = pointsWhere(map, (k) => layer.buffer[k * 4 + 3] > 0);
      if (remember) this.#remember(points);
      for (const k of points) {
        const i = k * 4;
        const f = 1 - (layer.buffer[i + 3] / FULL) * stroke.strength;
        for (let c = 0; c < 4; c++) buffer[i + c] = round(buffer[i + c] * f + layer.buffer[i + c] * stroke.strength);
      }
      return;
    }
    if (stroke.tool === 'shape') {
      const stamp = stampOf(map, stroke);
      if (remember) this.#remember(stamp.points);
      const wet: Wet = [0, 0, 0, 0];
      stamp.points.forEach((k, n) => {
        for (let c = 0; c < 4; c++) wet[c] = buffer[k * 4 + c];
        press(wet, stamp, n);
        for (let c = 0; c < 4; c++) buffer[k * 4 + c] = wet[c];
      });
      return;
    }
    let points: readonly number[];
    let color: Rgb | null;
    let at: Float64Array | null = null;
    if (stroke.tool === 'fill') {
      points = pointsWhere(map, (k) => !map.fixed[k] && inArea(stroke.area, map.part[k]));
      color = rgb(stroke.color);
    } else {
      this.#coverage ??= new Coverage(map);
      this.#coverage.add(stroke);
      points = this.#coverage.take();
      color = inkOf(stroke);
      at = this.#coverage.at;
    }
    if (remember) this.#remember(points);
    const wet: Wet = [0, 0, 0, 0];
    for (const k of points) {
      const i = k * 4;
      for (let c = 0; c < 4; c++) wet[c] = buffer[i + c];
      lay(wet, color, (at ? at[k] : 1) * stroke.strength);
      for (let c = 0; c < 4; c++) buffer[i + c] = wet[c];
      if (at) at[k] = 0;
    }
  }

  #remember(points: readonly number[]): void {
    const was = new Uint16Array(points.length * 4);
    for (let i = 0; i < points.length; i++) for (let c = 0; c < 4; c++) was[i * 4 + c] = this.buffer[points[i] * 4 + c];
    this.#covered.push({ points: Int32Array.from(points), was });
    this.#bytes += points.length * 12;
    while (this.#covered.length > MOST_COVERED || (this.#bytes > MOST_BYTES && this.#covered.length > 1)) this.#bytes -= this.#covered.shift()!.points.length * 12;
  }
}

const pointsWhere = (map: PositionMap, test: (k: number) => boolean): number[] => {
  const points: number[] = [];
  for (let k = 0; k < map.count; k++) if (test(k)) points.push(k);
  return points;
};

/**
 * A stroke that is still being drawn, on one map. It leaves the same picture as the stroke once it is in its layer, but
 * each time only looks at what is new in its path.
 */
export class LiveStroke {
  readonly #ink: Rgb | null;
  readonly #coverage: Coverage;
  #path: readonly number[] = [];
  #pressure: readonly number[] = [];
  /** Every point it covers. */
  #touched = new Set<number>();
  readonly #wet: Wet = [0, 0, 0, 0];

  constructor(
    map: PositionMap,
    /** Id of the layer it will go to. */
    readonly layer: string,
    private readonly brush: Brush,
  ) {
    this.#ink = inkOf(brush);
    this.#coverage = new Coverage(map);
  }

  /** Takes the whole path so far, with its pressure, longer than before or another one. Gives the points that changed. */
  follow(path: readonly number[], pressure: readonly number[] = []): Int32Array {
    const was = this.#path;
    const felt = this.#pressure;
    this.#path = path;
    this.#pressure = pressure;
    /* The first point that is new, or where the pen presses harder than before. */
    let from = 0;
    while (from < was.length / 6 && (pressure[from] ?? 1) === (felt[from] ?? 1)) from++;
    const lighter = felt.some((v, i) => (pressure[i] ?? 1) < v);
    const goesOn = !lighter && path.length >= was.length && was.every((v, i) => v === path[i]);
    const added = path.slice(was.length);
    /* A line of one point is a dot. When it grows, the dot goes away. */
    const dotGrows = was.at(-1) === 1 && added[5] === 0;
    let erased: ReadonlySet<number> | null = null;
    if (goesOn && !dotGrows) {
      if (this.brush.own) this.#coverage.add({ ...this.brush, path, pressure }, from);
      else if (from * 6 < path.length) {
        if (from && !path[from * 6 + 5]) from--;
        const piece = path.slice(from * 6);
        piece[5] = 1;
        this.#coverage.add({ ...this.brush, path: piece, pressure: pressure.slice(from) });
      }
    } else {
      erased = this.#touched;
      for (const k of erased) this.#coverage.at[k] = 0;
      this.#touched = new Set();
      this.#coverage.add({ ...this.brush, path, pressure });
    }
    const changed = this.#coverage.take();
    for (const k of changed) this.#touched.add(k);
    return Int32Array.from(erased ? new Set([...erased, ...changed]) : changed);
  }

  /** The point `k` of the layer, with this stroke on top. */
  over(buffer: StrokeBuffer, k: number): Readonly<Wet> {
    const wet = this.#wet;
    for (let c = 0; c < 4; c++) wet[c] = buffer[k * 4 + c];
    const v = this.#coverage.at[k];
    if (v) lay(wet, this.#ink, v * this.brush.strength);
    return wet;
  }
}

/** Merges a paint layer into the one below it. The result looks the same as the two of them. */
export const mergePaint = (below: PaintLayer, above: PaintLayer): PaintLayer => {
  const strength = (layer: PaintLayer) => (layer.opacity ?? 100) / 100;
  const kept: readonly Stroke[] = strength(below) === 1 ? below.strokes : [{ tool: 'group', strength: strength(below), strokes: below.strokes }];
  return { ...below, opacity: 100, strokes: [...kept, { tool: 'group', strength: strength(above), strokes: above.strokes }] };
};
