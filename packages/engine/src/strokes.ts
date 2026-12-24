import { rgb, type Rgb } from './maths';
import { inArea, type PositionMap } from './map';
import type { FillStroke, PaintLayer, PathStroke, Stroke } from './project';
import { makeNoise, mulberry } from './random';
import { TIPS } from './tips';

/* Free painting. A stroke is a tool, a colour and a path of points on the skin. It keeps its shape at any resolution
   and crosses from one part to the next. */

/** Side of the cells that say which strokes are near a point, in metres. */
const CELL = 0.25;
const cellOf = (x: number, y: number, z: number) => ((Math.floor(x / CELL) + 128) << 16) | ((Math.floor(y / CELL) + 128) << 8) | (Math.floor(z / CELL) + 128);

const sprayGrain = makeNoise(mulberry(99));

/** A brush does not reach through a thin wing: it skips skin that faces this far away from it. */
const FACES_AWAY = -0.15;

/** Numbers per segment: start, end, normal y, normal z. */
const SEGMENT = 8;

/** The path of a stroke as segments. On both sides, each one has its twin across the aircraft. */
const segmentsOf = ({ path: p, bothSides }: PathStroke): number[] => {
  const out: number[] = [];
  for (let i = 0; i < p.length; i += 6) {
    const starts = p[i + 5];
    const lone = starts && (i + 6 >= p.length || p[i + 11]);
    if (starts && !lone) continue;
    const j = starts || i === 0 ? i : i - 6;
    out.push(p[j], p[j + 1], p[j + 2], p[i], p[i + 1], p[i + 2], p[i + 3], p[i + 4]);
    if (bothSides) out.push(p[j], p[j + 1], -p[j + 2], p[i], p[i + 1], -p[i + 2], p[i + 3], -p[i + 4]);
  }
  return out;
};

/** How far to one side of the segment the last measured point lies. */
let across = 0;

/** Distance from a point to segment `e`. Leaves `across` ready. */
const distanceTo = (S: Float32Array, e: number, x: number, y: number, z: number) => {
  const bx = S[e + 3] - S[e];
  const by = S[e + 4] - S[e + 1];
  const bz = S[e + 5] - S[e + 2];
  const l = bx * bx + by * by + bz * bz;
  const t = l ? Math.max(0, Math.min(1, ((x - S[e]) * bx + (y - S[e + 1]) * by + (z - S[e + 2]) * bz) / l)) : 0;
  const ex = x - S[e] - t * bx;
  const ey = y - S[e + 1] - t * by;
  const ez = z - S[e + 2] - t * bz;
  const ny = S[e + 6];
  const nz = S[e + 7];
  across = l > 1e-9 ? ((by * nz - bz * ny) * ex - bx * nz * ey + bx * ny * ez) / Math.sqrt(l) : Math.abs(ny) > Math.abs(nz) ? ez : ey;
  return Math.hypot(ex, ey, ez);
};

const easeRim = (e: number) => {
  const q = Math.min(1, e / 0.14);
  return q * q * (3 - 2 * q);
};

/** How much a stroke covers a point at distance `d` from its path. `v` runs across the stroke, `w` across the airflow. */
const coverAt = (q: PathStroke, step: number, d: number, x: number, y: number, z: number, v: number, w: number) => {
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

/** Strokes in a row, ready to ask which ones are near a point. */
interface StrokeRun {
  readonly strokes: readonly (PathStroke | FillStroke)[];
  readonly colors: readonly Rgb[];
  readonly segments: Float32Array;
  /** Stroke of each segment. */
  readonly owner: readonly number[];
  readonly cells: ReadonlyMap<number, readonly number[]>;
  readonly fills: readonly number[];
}

interface MergedLayer {
  readonly group: PaintPlan;
  readonly strength: number;
}

export type PaintPlan = readonly (StrokeRun | MergedLayer)[];

const indexRun = (strokes: readonly (PathStroke | FillStroke)[]): StrokeRun => {
  const segments: number[] = [];
  const owner: number[] = [];
  const cells = new Map<number, number[]>();
  const fills: number[] = [];
  strokes.forEach((q, n) => {
    if (q.tool === 'fill') {
      fills.push(n);
      return;
    }
    const g = segmentsOf(q);
    for (let e = 0; e < g.length; e += SEGMENT) {
      const id = owner.length;
      owner.push(n);
      for (let i = 0; i < SEGMENT; i++) segments.push(g[e + i]);
      const low = (i: number) => Math.floor((Math.min(g[e + i], g[e + i + 3]) - q.radius) / CELL);
      const high = (i: number) => Math.floor((Math.max(g[e + i], g[e + i + 3]) + q.radius) / CELL);
      for (let x = low(0); x <= high(0); x++)
        for (let y = low(1); y <= high(1); y++)
          for (let z = low(2); z <= high(2); z++) {
            const cell = cellOf((x + 0.5) * CELL, (y + 0.5) * CELL, (z + 0.5) * CELL);
            const list = cells.get(cell);
            if (list) list.push(id);
            else cells.set(cell, [id]);
          }
    }
  });
  return { strokes, colors: strokes.map((q) => (q.color ? rgb(q.color) : [0, 0, 0])), segments: Float32Array.from(segments), owner, cells, fills };
};

/** Splits a list where a merged layer sits, and indexes each run once. */
export const planStrokes = (strokes: readonly Stroke[]): PaintPlan => {
  const plan: (StrokeRun | MergedLayer)[] = [];
  let run: (PathStroke | FillStroke)[] = [];
  const flush = () => {
    if (run.length) plan.push(indexRun(run));
    run = [];
  };
  for (const q of strokes) {
    if (q.tool === 'group') {
      flush();
      plan.push({ group: planStrokes(q.strokes), strength: q.strength });
    } else run.push(q);
  }
  flush();
  return plan;
};

/**
 * What the strokes of a layer leave on each point of a map: red, green, blue and coverage, the colour already multiplied
 * by the coverage. Kept in steps of 1/256 of a level and rounded after every stroke, so adding strokes one by one gives
 * exactly the same as painting them all at once.
 */
export type StrokeBuffer = Uint16Array<ArrayBuffer>;
export const LEVEL = 256;
const FULL = 255 * LEVEL;
export const emptyStrokes = (map: PositionMap): StrokeBuffer => new Uint16Array(map.count * 4);
const round = (v: number) => (v + 0.5) | 0;

const addGroup = (map: PositionMap, g: MergedLayer, buffer: StrokeBuffer) => {
  const layer = rasterStrokes(map, g.group, emptyStrokes(map));
  for (let i = 0; i < layer.length; i += 4) {
    if (!layer[i + 3]) continue;
    const f = 1 - (layer[i + 3] / FULL) * g.strength;
    for (let c = 0; c < 4; c++) buffer[i + c] = round(buffer[i + c] * f + layer[i + c] * g.strength);
  }
};

const addRun = (map: PositionMap, run: StrokeRun, buffer: StrokeBuffer) => {
  const { strokes, colors, segments, owner, cells, fills } = run;
  let R = 0;
  let G = 0;
  let B = 0;
  let A = 0;
  const lay = (n: number, v: number) => {
    const w = 1 - v;
    const adds = strokes[n].tool === 'eraser' ? 0 : v * LEVEL;
    const c = colors[n];
    R = round(R * w + c[0] * adds);
    G = round(G * w + c[1] * adds);
    B = round(B * w + c[2] * adds);
    A = round(A * w + 255 * adds);
  };
  for (let k = 0; k < map.count; k++) {
    if (map.fixed[k]) continue;
    const x = map.position[k * 3];
    const y = map.position[k * 3 + 1];
    const z = map.position[k * 3 + 2];
    const near = cells.get(cellOf(x, y, z));
    if (!near && !fills.length) continue;
    const i = k * 4;
    R = buffer[i];
    G = buffer[i + 1];
    B = buffer[i + 2];
    A = buffer[i + 3];

    /* Fills and paths take turns, in the order they were made. */
    let f = 0;
    const fillUpTo = (n: number) => {
      for (; f < fills.length && fills[f] < n; f++) {
        const fill = strokes[fills[f]] as FillStroke;
        if (inArea(fill.area, map.part[k])) lay(fills[f], fill.strength);
      }
    };
    if (near) {
      const ny = map.normalY[k];
      const nz = map.normalZ[k];
      const w = Math.abs(ny) > Math.abs(nz) ? z : y;
      /* The coverage of a stroke is the largest of its segments, so it never darkens itself. */
      let now = -1;
      let most = 0;
      for (const id of near) {
        const n = owner[id];
        if (n !== now) {
          if (now >= 0 && most) lay(now, most * strokes[now].strength);
          fillUpTo(n);
          now = n;
          most = 0;
        }
        const e = id * SEGMENT;
        if (ny * segments[e + 6] + nz * segments[e + 7] < FACES_AWAY) continue;
        const q = strokes[n] as PathStroke;
        const d = distanceTo(segments, e, x, y, z);
        if (d >= q.radius) continue;
        const v = coverAt(q, map.metresPerTexel, d, x, y, z, across, w);
        if (v > most) most = v;
      }
      if (now >= 0 && most) lay(now, most * strokes[now].strength);
    }
    fillUpTo(Infinity);
    buffer[i] = R;
    buffer[i + 1] = G;
    buffer[i + 2] = B;
    buffer[i + 3] = A;
  }
};

/** Adds the strokes to `buffer`, on top of what it has. */
export const rasterStrokes = (map: PositionMap, plan: PaintPlan, buffer: StrokeBuffer): StrokeBuffer => {
  for (const g of plan) {
    if ('group' in g) addGroup(map, g, buffer);
    else addRun(map, g, buffer);
  }
  return buffer;
};

/** Merges a paint layer into the one below it. The result looks the same as the two of them. */
export const mergePaint = (below: PaintLayer, above: PaintLayer): PaintLayer => {
  const strength = (layer: PaintLayer) => (layer.opacity ?? 100) / 100;
  const kept: readonly Stroke[] = strength(below) === 1 ? below.strokes : [{ tool: 'group', strength: strength(below), strokes: below.strokes }];
  return { ...below, opacity: 100, strokes: [...kept, { tool: 'group', strength: strength(above), strokes: above.strokes }] };
};
