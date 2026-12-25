import { boxOf, crossOf, type Soup } from './soup';
import { drawBoth } from './raster';

/** Points over the skin, and what each one sees of the sky. */
export interface Samples {
  readonly count: number;
  readonly point: Float32Array;
  readonly normal: Float32Array;
  /** The triangle each one is on. They go in order. */
  readonly triangle: Int32Array;
  /** The first point of each triangle; one more at the end. */
  readonly first: Int32Array;
  /** 1 for the points spread evenly over the skin, 0 for the ones added so that no triangle is left without. */
  readonly even: Uint8Array;
}

/** Points every `step` metres, at least one on each triangle. */
export const samplesOf = ({ count: triangles, corners }: Pick<Soup, 'count' | 'corners'>, step: number): Samples => {
  const first = new Int32Array(triangles + 1);
  const even = new Uint8Array(triangles);
  let carry = 0.5;
  for (let t = 0; t < triangles; t++) {
    carry += Math.hypot(...crossOf(corners, t * 9)) / 2 / (step * step);
    const whole = Math.floor(carry);
    carry -= whole;
    even[t] = whole ? 1 : 0;
    first[t + 1] = first[t] + Math.max(1, whole);
  }
  const count = first[triangles];
  const point = new Float32Array(count * 3);
  const normal = new Float32Array(count * 3);
  const triangle = new Int32Array(count);
  const isEven = new Uint8Array(count);
  for (let t = 0; t < triangles; t++) {
    const o = t * 9;
    const cross = crossOf(corners, o);
    const length = Math.hypot(...cross) + 1e-12;
    const several = first[t + 1] - first[t] > 1;
    for (let k = first[t]; k < first[t + 1]; k++) {
      /* A sequence that fills the triangle without gaps or heaps. */
      let u = several ? (k * 0.7548776662466927) % 1 : 1 / 3;
      let v = several ? (k * 0.5698402909980532) % 1 : 1 / 3;
      if (u + v > 1) {
        u = 1 - u;
        v = 1 - v;
      }
      for (let c = 0; c < 3; c++) {
        point[k * 3 + c] = corners[o + c] * (1 - u - v) + corners[o + 3 + c] * u + corners[o + 6 + c] * v;
        normal[k * 3 + c] = cross[c] / length;
      }
      triangle[k] = t;
      isEven[k] = even[t];
    }
  }
  return { count, point, normal, triangle, first, even: isEven };
};

const DIRECTIONS = 64;
const SIDE = 900;
/** Numbers for each point: all of its sky, what it sees, and how much of that is ahead, behind, above and below. */
const PER_POINT = 6;

/** Looks at the aircraft from each of the `DIRECTIONS`, and from the opposite ones. */
export const lookAround = (solid: Float32Array, points: Float32Array, normals: Float32Array, onProgress: (done: number) => void): Float32Array<ArrayBuffer> => {
  const count = points.length / 3;
  const out = new Float32Array(count * PER_POINT);
  const { low, high } = boxOf(solid);
  const middle = low.map((v, c) => (v + high[c]) / 2);
  const scale = SIDE / (Math.hypot(high[0] - low[0], high[1] - low[1], high[2] - low[2]) + 0.2);
  const turned = new Float32Array(solid.length);
  const near = new Float32Array(SIDE * SIDE);
  const far = new Float32Array(SIDE * SIDE);
  const slack = 0.03;
  for (let i = 0; i < DIRECTIONS; i++) {
    onProgress(i / DIRECTIONS);
    /* Half a sphere of directions, spread evenly. */
    const dx = 1 - (i + 0.5) / DIRECTIONS;
    const turn = Math.PI * (1 + Math.sqrt(5)) * (i + 0.5);
    const ring = Math.sqrt(1 - dx * dx);
    const dy = ring * Math.cos(turn);
    const dz = ring * Math.sin(turn);
    const flat = Math.hypot(dx, dz);
    const [rx, ry, rz] = Math.abs(dy) < 0.95 ? [dz / flat, 0, -dx / flat] : [-dy / Math.hypot(dx, dy), dx / Math.hypot(dx, dy), 0];
    const bx = ry * dz - rz * dy;
    const by = rz * dx - rx * dz;
    const bz = rx * dy - ry * dx;
    for (let t = 0; t < solid.length; t += 3) {
      const x = solid[t] - middle[0];
      const y = solid[t + 1] - middle[1];
      const z = solid[t + 2] - middle[2];
      turned[t] = (x * rx + y * ry + z * rz) * scale + SIDE / 2;
      turned[t + 1] = (x * bx + y * by + z * bz) * scale + SIDE / 2;
      turned[t + 2] = x * dx + y * dy + z * dz;
    }
    drawBoth(turned, SIDE, near, far);
    for (let k = 0, e = 0, o = 0; k < count; k++, e += 3, o += PER_POINT) {
      const facing = normals[e] * dx + normals[e + 1] * dy + normals[e + 2] * dz;
      const much = Math.abs(facing);
      if (much < 0.04) continue;
      out[o] += much;
      const x = points[e] + normals[e] * slack - middle[0];
      const y = points[e + 1] + normals[e + 1] * slack - middle[1];
      const z = points[e + 2] + normals[e + 2] * slack - middle[2];
      const column = Math.min(SIDE - 1, Math.max(0, Math.floor((x * rx + y * ry + z * rz) * scale + SIDE / 2)));
      const row = Math.min(SIDE - 1, Math.max(0, Math.floor((x * bx + y * by + z * bz) * scale + SIDE / 2)));
      const depth = x * dx + y * dy + z * dz;
      const allowed = slack + 1.2 / scale / Math.max(much, 0.15);
      const pixel = row * SIDE + column;
      const way = facing > 0 ? 1 : -1;
      if (way > 0 ? near[pixel] >= depth + allowed : far[pixel] <= depth - allowed) continue;
      out[o + 1] += much;
      if (way * dx > 0.45) out[o + 2] += much;
      if (way * dx < -0.45) out[o + 3] += much;
      if (way * dy > 0.3) out[o + 4] += much;
      if (way * dy < -0.3) out[o + 5] += much;
    }
  }
  return out;
};

/** What each point sees: `open` of its whole sky, and the rest as a share of what it sees. */
export interface Sky {
  readonly open: Float32Array;
  readonly ahead: Float32Array;
  readonly behind: Float32Array;
  readonly above: Float32Array;
  readonly below: Float32Array;
}

export const skyOf = (looked: Float32Array): Sky => {
  const count = looked.length / PER_POINT;
  const take = (n: number, over: number) => Float32Array.from({ length: count }, (_, k) => looked[k * PER_POINT + n] / Math.max(looked[k * PER_POINT + over], 1e-6));
  return { open: take(1, 0), ahead: take(2, 1), behind: take(3, 1), above: take(4, 1), below: take(5, 1) };
};
