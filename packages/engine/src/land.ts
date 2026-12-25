import type { PositionMap } from './map';
import type { Axis } from './platform';

/* Finds the skin where something has to be laid, from the maps of all the textures of an aircraft. */

/** Metres: x forward, y up, z right. */
export type SkinPoint = readonly [x: number, y: number, z: number];

/** Where something should go on the skin. */
export interface Wish {
  readonly axis: Axis;
  /** A negative z is the left side. */
  readonly at: SkinPoint;
  readonly width: number;
  readonly height: number;
  /** A place with room, towards which it moves if there is no skin where it should go. */
  readonly toward?: SkinPoint;
  /** Its depth stays if the skin is within reach. Otherwise it is always that of the skin. */
  readonly loose?: boolean;
}

/** Skin this close to a point, seen along the axis, is under it. */
const UNDER = 0.08;
/** What is laid on the skin reaches this deep, and somewhat more. */
const REACH = 0.3;
/** Marks laid from above or below reach further: see `lands` in `marks.ts`. */
const FROM_ABOVE = 0.7;
const CELL = 0.1;
const STEPS = 24;

/** The skin that faces one way: along, across and how far out. Both sides count as one: a sheet they share has only one of them. */
interface Face {
  readonly u: Float32Array;
  readonly v: Float32Array;
  readonly out: Float32Array;
  readonly wide: number;
  readonly half: number;
  /** Where the points of each cell begin, and the points by cell. */
  readonly from: Int32Array;
  readonly points: Int32Array;
}

/** Texels farther apart than this many times their usual size are not next to each other on the aircraft. */
const STRETCHED = 12;
/** Between two points of the skin there is never more than this. */
const FINE = 0.06;

const faceOf = (maps: readonly PositionMap[], axis: Axis): Face => {
  const found: number[] = [];
  let half = 1;
  for (const { width, height, metresPerTexel, count, texel, pointAt, fixed, position, normalY, normalZ } of maps) {
    const faces = (k: number) => {
      if (k < 0 || fixed[k]) return false;
      if (axis !== 'side') return (axis === 'top' ? normalY[k] : -normalY[k]) >= 0.5;
      const z = position[k * 3 + 2];
      /* Near the middle, as on a fin, both of its faces are seen from a side. */
      return (Math.abs(z) < REACH ? Math.abs(normalZ[k]) : Math.sign(z) * normalZ[k]) >= 0.3;
    };
    const across = (k: number) => (axis === 'side' ? position[k * 3 + 1] : Math.abs(position[k * 3 + 2]));
    const outward = (k: number) => (axis === 'side' ? Math.abs(position[k * 3 + 2]) : axis === 'top' ? position[k * 3 + 1] : -position[k * 3 + 1]);
    for (let k = 0; k < count; k++) {
      if (!faces(k)) continue;
      const [u, v, out] = [position[k * 3], across(k), outward(k)];
      half = Math.max(half, Math.abs(u), Math.abs(v));
      found.push(u, v, out);
      /* Where the sheet is stretched, its texels are far apart: what is between them is skin too. */
      const i = texel[k];
      if (i % width === width - 1 || i >= width * (height - 1)) continue;
      const [r, d, e] = [pointAt[i + 1], pointAt[i + width], pointAt[i + width + 1]];
      if (!faces(r) || !faces(d) || !faces(e)) continue;
      const [ru, rv, du, dv] = [position[r * 3] - u, across(r) - v, position[d * 3] - u, across(d) - v];
      const [wide, tall] = [Math.hypot(ru, rv), Math.hypot(du, dv)];
      if (Math.max(wide, tall) > STRETCHED * metresPerTexel) continue;
      const [nx, ny] = [Math.ceil(wide / FINE), Math.ceil(tall / FINE)];
      for (let y = 0; y < Math.max(1, ny); y++)
        for (let x = 0; x < Math.max(1, nx); x++) {
          const [s, t] = [x / (nx || 1), y / (ny || 1)];
          if (s || t) found.push(u + ru * s + du * t, v + rv * s + dv * t, out + (outward(r) - out) * s + (outward(d) - out) * t);
        }
    }
  }
  const count = found.length / 3;
  const [u, v, out] = [0, 1, 2].map((c) => Float32Array.from({ length: count }, (_, i) => found[i * 3 + c]));
  half += CELL;
  const wide = Math.ceil((2 * half) / CELL) + 1;
  const cellOf = (i: number) => Math.floor((v[i] + half) / CELL) * wide + Math.floor((u[i] + half) / CELL);
  const from = new Int32Array(wide * wide + 1);
  for (let i = 0; i < count; i++) from[cellOf(i) + 1]++;
  for (let c = 0; c < wide * wide; c++) from[c + 1] += from[c];
  const next = from.slice();
  const points = new Int32Array(count);
  for (let i = 0; i < count; i++) points[next[cellOf(i)]++] = i;
  return { u, v, out, wide, half, from, points };
};

/** How far out the skin under a point is: of several, the closest to `near`, and then the outermost within reach of it. */
const skinUnder = ({ u, v, out, wide, half, from, points }: Face, a: number, b: number, near: number, outermost = true): number | null => {
  const [c0, c1, r0, r1] = [a - UNDER, a + UNDER, b - UNDER, b + UNDER].map((x) => Math.max(0, Math.min(wide - 1, Math.floor((x + half) / CELL))));
  const here: number[] = [];
  for (let r = r0; r <= r1; r++)
    for (let i = from[r * wide + c0]; i < from[r * wide + c1 + 1]; i++) if (Math.hypot(u[points[i]] - a, v[points[i]] - b) <= UNDER) here.push(out[points[i]]);
  if (!here.length) return null;
  const best = here.reduce((x, y) => (Math.abs(y - near) < Math.abs(x - near) ? y : x));
  return outermost ? here.reduce((x, y) => (y > x && y - best < REACH ? y : x), best) : best;
};

const landOne = (face: Face, { axis, at, width, height, toward, loose }: Wish): SkinPoint | null => {
  const side = axis === 'side';
  const flat = ([x, y, z]: SkinPoint) => (side ? [x, y, Math.abs(z)] : [x, Math.abs(z), axis === 'top' ? y : -y]) as [number, number, number];
  const home = at[2] < 0 ? -1 : 1;
  const place = (a: number, b: number, out: number): SkinPoint => (side ? [a, b, home * Math.max(0.001, out)] : [a, axis === 'top' ? out : -out, home * b]);
  const [a, b, near] = flat(at);
  if (loose && Math.abs((skinUnder(face, a, b, near, false) ?? Infinity) - near) < (side ? REACH : FROM_ABOVE)) return at;
  const here = skinUnder(face, a, b, near);
  if (here !== null) return place(a, b, here);

  if (toward) {
    const [ta, tb, tout] = flat(toward);
    /* On a side it is as wide as it is long. From above, its width goes across the aircraft. */
    const [da, db] = side ? [width * 0.35, height * 0.35] : [height * 0.35, width * 0.35];
    let first: SkinPoint | null = null;
    for (let i = 1; i <= STEPS; i++) {
      const t = i / STEPS;
      const [x, y] = [a + (ta - a) * t, b + (tb - b) * t];
      const out = skinUnder(face, x, y, near + (tout - near) * t);
      if (out === null) continue;
      first ??= place(x, y, out);
      const fits = [[-da, -db], [da, -db], [-da, db], [da, db]].every(([dx, dy]) => {
        const corner = skinUnder(face, x + dx, y + dy, out);
        return corner !== null && Math.abs(corner - out) < REACH;
      });
      if (fits) return place(x, y, out);
    }
    if (first) return first;
  }

  let [closest, least] = [-1, Infinity];
  for (const i of face.points) {
    const far = Math.hypot(face.u[i] - a, face.v[i] - b) + 0.3 * Math.abs(face.out[i] - near);
    if (far < least) [closest, least] = [i, far];
  }
  return closest < 0 ? null : place(face.u[closest], face.v[closest], skinUnder(face, face.u[closest], face.v[closest], face.out[closest]) ?? face.out[closest]);
};

/** Lays things on the skin, each one as near as there is skin that faces its way. Null if there is none. */
export const landerOf = (maps: readonly PositionMap[]): ((wish: Wish) => SkinPoint | null) => {
  const faces = new Map<Axis, Face>();
  return (wish) => {
    let face = faces.get(wish.axis);
    if (!face) faces.set(wish.axis, (face = faceOf(maps, wish.axis)));
    return landOne(face, wish);
  };
};
