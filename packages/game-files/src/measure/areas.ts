import { BODY, SURFACES, TAIL, WING, type SurfaceName } from '@wingpainter/engine';
import { dot, indicesOf, Near } from './near';
import { canvasOf, draw, spread, type Canvas } from './raster';
import type { Samples } from './sky';
import { crossOf, type Soup } from './soup';

const WINGS = /^(wing|flap|slat|aileron|flaperon|elevon|spoiler|pylon)/;
const TAILS = /^(rudder|elevator|stab)/;
export const areaOfName = (name: string) => (WINGS.test(name) ? WING : TAILS.test(name) ? TAIL : BODY);
const STEERING: readonly (readonly [RegExp, SurfaceName])[] = [
  [/^rudder/, 'Rudder'],
  [/^elevator/, 'Elevators'],
  /* Without elevators of its own, the whole tail plane moves. */
  [/^stab/, 'Elevators'],
  /* The game calls the spoilers `aileron_interceptor`. */
  [/^(aileron(?!_interceptor)|flaperon|elevon)/, 'Ailerons'],
  [/^(wing_)?flap/, 'Flaps'],
];

/** The control surface that each part is, as a map counts them: 0 for none. */
export const surfacesOfParts = (names: readonly string[]): Uint8Array => {
  const hasElevators = names.some((name) => name.startsWith('elevator'));
  return Uint8Array.from(names, (name) => {
    const surface = STEERING.find(([fits]) => fits.test(name))?.[1];
    return !surface || (hasElevators && name.startsWith('stab')) ? 0 : SURFACES.indexOf(surface) + 1;
  });
};

/** Parts that set the area of the doors and small pieces around them. */
const isOwner = (name: string) => areaOfName(name) !== BODY || /^(fuse|tail)/.test(name);

/** The aircraft seen from one side: the outer face of what comes first, and its inner face. */
export interface SideView {
  /** 1 for the right side, -1 for the left. */
  readonly sign: 1 | -1;
  readonly scale: number;
  readonly low: readonly [number, number];
  readonly width: number;
  readonly height: number;
  readonly outer: Canvas;
  readonly inner: Canvas;
  /** How much each pixel faces the eye. */
  readonly facing: Float32Array;
  /** 1 on the fins. */
  fin: Uint8Array;
}

export const sideView = (corners: Float32Array, sign: 1 | -1, low: readonly number[], high: readonly number[], scale: number): SideView => {
  const width = Math.floor((high[0] - low[0]) * scale) + 3;
  const height = Math.floor((high[1] - low[1]) * scale) + 3;
  const seen = new Float32Array(corners.length);
  for (let i = 0; i < corners.length; i += 3) {
    seen[i] = (corners[i] - low[0]) * scale;
    seen[i + 1] = (corners[i + 1] - low[1]) * scale;
    seen[i + 2] = corners[i + 2] * sign;
  }
  const faces = new Float32Array(corners.length / 9);
  for (let t = 0; t < faces.length; t++) {
    const cross = crossOf(corners, t * 9);
    faces[t] = (cross[2] * sign) / (Math.hypot(...cross) + 1e-12);
  }
  const outer = canvasOf(width, height);
  const inner = canvasOf(width, height);
  draw(outer, seen);
  draw(inner, seen, (t) => faces[t] < -0.3);
  const facing = Float32Array.from(outer.triangle, (t) => (t < 0 ? 0 : faces[t]));
  return { sign, scale, low: [low[0], low[1]], width, height, outer, inner, facing, fin: new Uint8Array(width * height) };
};

/** The pixel of a point, from its x and its y. */
export const pixelAt = ({ low, scale, width, height }: SideView, x: number, y: number): number =>
  Math.min(height - 1, Math.max(0, Math.floor((y - low[1]) * scale))) * width + Math.min(width - 1, Math.max(0, Math.floor((x - low[0]) * scale)));

/** Thin, upright skin that touches the rudder. */
export const findFin = (view: SideView, rudder: Float32Array): void => {
  const { width, height, outer, inner, facing, scale, low, sign } = view;
  const canvas = canvasOf(width, height);
  const seen = new Float32Array(rudder.length);
  for (let i = 0; i < rudder.length; i += 3) {
    seen[i] = (rudder[i] - low[0]) * scale;
    seen[i + 1] = (rudder[i + 1] - low[1]) * scale;
    seen[i + 2] = rudder[i + 2] * sign;
  }
  draw(canvas, seen);
  const moving = Uint8Array.from(canvas.triangle, (t) => (t < 0 ? 0 : 1));
  const bottom = Math.floor(moving.indexOf(1) / width);
  if (bottom < 0) return;
  let mask: Uint8Array = spread(moving, width, height, 4);
  for (let i = 0; i < mask.length; i++) {
    const thick = outer.depth[i] - inner.depth[i];
    if (outer.triangle[i] >= 0 && Math.abs(facing[i]) > 0.35 && thick > -0.01 && thick < 0.45) mask[i] = 1;
  }
  mask.fill(0, 0, Math.max(0, bottom - 5) * width);
  mask = spread(spread(mask, width, height, 3, false), width, height, 3);
  const stack = [...indicesOf(mask.length, (i) => mask[i] === 1 && moving[i] === 1)];
  for (const i of stack) view.fin[i] = 1;
  while (stack.length) {
    const i = stack.pop()!;
    const x = i % width;
    for (const [n, fits] of [[i - 1, x > 0], [i + 1, x < width - 1], [i - width, i >= width], [i + width, i + width < mask.length]] as const) {
      if (!fits || !mask[n] || view.fin[n]) continue;
      view.fin[n] = 1;
      stack.push(n);
    }
  }
};

export const isOnFin = (view: SideView, x: number, y: number, z: number, nz: number): boolean => {
  const i = pixelAt(view, x, y);
  const depth = z * view.sign;
  return view.fin[i] === 1 && Math.abs(nz) > 0.3 && depth < view.outer.depth[i] + 0.06 && depth > view.inner.depth[i] - 0.06;
};

/** The area of each part: by its name, or that of the skin around it. */
export const areasOfParts = (soup: Soup, samples: Samples, seen: Uint8Array): Uint8Array => {
  const { names, part } = soup;
  const { point, normal, triangle, count, even } = samples;
  const areas = Uint8Array.from(names, areaOfName);
  const owner = names.map(isOwner);
  const usable = (k: number) => even[k] === 1 && seen[triangle[k]] === 1;
  const owners = new Near(point, indicesOf(count, (k) => usable(k) && owner[part[triangle[k]]]), 0.18);
  const votes = names.map(() => [0, 0, 0]);
  for (let k = 0; k < count; k += 7) {
    const p = part[triangle[k]];
    if (owner[p] || !seen[triangle[k]]) continue;
    const other = owners.closest(point[k * 3], point[k * 3 + 1], point[k * 3 + 2], 0.36, (o) => dot(normal, k, normal, o) > 0);
    if (other >= 0) votes[p][areas[part[triangle[other]]]]++;
  }
  votes.forEach((vote, p) => {
    const most = Math.max(...vote);
    if (most) areas[p] = vote.indexOf(most);
  });
  return areas;
};
