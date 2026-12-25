import { BODY, SEEN_FROM_BELOW, SURFACES, TAIL, WING, type PositionMap, type SurfaceName } from './map';
import type { SpanLine } from './platform';
import type { Lean } from './project';

export type Extent = readonly [low: readonly [number, number, number], high: readonly [number, number, number]];

/** What the shapes need to know of an aircraft: where its parts end. Extents are of the right side, with z from the middle. */
export interface Outline {
  readonly body: Extent;
  /** Where the glass of the canopy begins, or a guess. */
  readonly canopy: number;
  readonly wing: { readonly extent: Extent; /** The front edge: x by the distance from the middle. */ readonly lead: SpanLine } | null;
  readonly fin: { readonly extent: Extent; /** The front edge: x by the height. */ readonly lead: SpanLine; readonly lean: Lean } | null;
  readonly surfaces: Readonly<Partial<Record<SurfaceName, Extent>>>;
}

type Point = readonly [x: number, y: number, z: number];

const STATIONS = 30;
/** Points around each station, in metres to each side. */
const NEAR = 0.06;
/** Fewer texels than these are a mistake, not a part. */
const ENOUGH = 40;

const two = (v: number) => Math.round(v * 1000) / 1000;
const sorted = (list: readonly number[]) => Float64Array.from(list).sort();
const share = (list: Float64Array, part: number) => list[Math.round((list.length - 1) * part)];

/** The farthest value with company: three points within an inch. */
const farthest = (list: readonly number[]): number => {
  const all = sorted(list);
  for (let i = all.length - 1; i >= 2; i--) if (all[i] - all[i - 2] < 0.025) return all[i];
  return all[all.length - 1];
};

const extentOf = (points: readonly Point[]): Extent => {
  const ends = [0, 1, 2].map((c) => {
    const values = points.map((p) => p[c]);
    return [two(-farthest(values.map((v) => -v))), two(farthest(values))] as const;
  });
  return [[ends[0][0], ends[1][0], ends[2][0]], [ends[0][1], ends[1][1], ends[2][1]]];
};

/** The front edge of a part. `along` is the axis its stations go by. */
const leadOf = (points: readonly Point[], along: 1 | 2, from: number, to: number): SpanLine => {
  const found: [number, number][] = [];
  for (let i = 0; i < STATIONS; i++) {
    const at = from + ((to - from) * (i + 0.5)) / STATIONS;
    const near = points.filter((p) => Math.abs(p[along] - at) < NEAR);
    if (near.length < 5) continue;
    /* On a swept edge, the points ahead are those nearer the root: a line through the first ones of each half says how far it is here. */
    const [a, b] = [-1, 1].map((side) => near.filter((p) => (p[along] - at) * side >= 0).reduce<Point | null>((first, p) => (first && first[0] >= p[0] ? first : p), null));
    const apart = a && b ? b[along] - a[along] : 0;
    const x = a && b ? (apart > NEAR / 3 ? a[0] + ((at - a[along]) * (b[0] - a[0])) / apart : (a[0] + b[0]) / 2) : (a ?? b)![0];
    found.push([two(at), two(x)]);
  }
  /* A rail or a pylon sticks out at one station: its neighbours say where the edge is. */
  return found.map(([at, x], i) => {
    if (!i || i === found.length - 1) return [at, x] as const;
    const between = (found[i - 1][1] + found[i + 1][1]) / 2;
    return [at, x - between > 0.15 ? two(between) : x] as const;
  });
};

/** Works out the outline from the maps of all the textures of an aircraft. Any map has what it takes. */
export const outlineOf = (maps: readonly PositionMap[]): Outline | null => {
  const body: Point[] = [];
  const wing: Point[] = [];
  const wingTop: Point[] = [];
  const fin: Point[] = [];
  const surfaces: Point[][] = SURFACES.map(() => []);
  const ridge: number[] = [];
  for (const map of maps)
    for (let k = 0; k < map.count; k++) {
      if (map.fixed[k]) continue;
      const point: Point = [map.position[k * 3], map.position[k * 3 + 1], Math.abs(map.position[k * 3 + 2])];
      if (map.part[k] === BODY) {
        body.push(point);
        if (map.normalY[k] > 0.4 && point[2] < 0.15) ridge.push(point[0]);
      } else if (map.part[k] === WING) {
        wing.push(point);
        if (map.normalY[k] > 0.2 && map.below[k] !== SEEN_FROM_BELOW) wingTop.push(point);
      } else if (map.part[k] === TAIL && Math.abs(map.normalZ[k]) > 0.5) fin.push(point);
      if (map.surface[k]) surfaces[map.surface[k] - 1]?.push(point);
    }
  if (body.length < ENOUGH) return null;
  const whole = extentOf(body);
  const [[tail], [nose]] = whole;

  /* The canopy is glass, which no map has: going back from the nose, the skin along the middle stops there. */
  let canopy = nose - (nose - tail) * 0.18;
  const back = sorted(ridge).reverse();
  for (let i = 1; i < back.length && nose - back[i] < (nose - tail) * 0.45; i++)
    if (back[i - 1] - back[i] > 0.5) {
      canopy = back[i - 1];
      break;
    }

  const wings = wing.length >= ENOUGH && wingTop.length >= ENOUGH ? extentOf(wing) : null;
  const fins = fin.length >= ENOUGH ? extentOf(fin) : null;
  const leanOf = ([[, low], [, high]]: Extent): Lean => {
    const at = (part: number) => {
      const y = low + part * (high - low);
      const near = fin.filter((p) => Math.abs(p[1] - y) < 0.12 * (high - low)).map((p) => p[2]);
      return [two(y), near.length ? two(share(sorted(near), 0.5)) : 0] as const;
    };
    return [...at(0.35), ...at(0.8)];
  };
  return {
    body: whole,
    canopy: two(canopy),
    wing: wings && { extent: wings, lead: leadOf(wingTop, 2, wings[0][2], wings[1][2]) },
    fin: fins && { extent: fins, lead: leadOf(fin, 1, fins[0][1], fins[1][1]), lean: leanOf(fins) },
    surfaces: Object.fromEntries(SURFACES.flatMap((name, i) => (surfaces[i].length >= ENOUGH ? [[name, extentOf(surfaces[i])]] : []))),
  };
};
