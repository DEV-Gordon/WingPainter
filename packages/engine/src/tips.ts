import { clamp, smoothstep } from './maths';
import { makeNoise, mulberry } from './random';

/**
 * Brush tips. Each one is a mask that lives on the skin itself, so its marks keep their real size in every view.
 * `e` is 1 on the path and 0 at the rim, `v` runs across the stroke, `w` across the airflow, `r` is the radius and
 * `k` the seed.
 */
export type Tip = (x: number, y: number, z: number, e: number, v: number, w: number, r: number, k: number) => number;

const n = makeNoise(mulberry(41));

/** At most one round drop per cell of `c` metres. */
const drops = (x: number, w: number, c: number, k: number, e: number) => {
  const X = Math.floor(x / c);
  const W = Math.floor(w / c);
  if (n.hash(X + k, W, 5) / 255 > 0.08 + 0.6 * e * e) return 0;
  const h = (i: number) => n.hash(X + k + i, W + i * 3, i) / 255;
  const q = h(11);
  const radius = c * (0.1 + 0.32 * q * q);
  const stretch = 0.75 + 0.5 * h(61);
  return smoothstep(radius, radius * 0.65, Math.hypot((x - (X + 0.36 + 0.28 * h(23)) * c) * stretch, w - (W + 0.36 + 0.28 * h(37)) * c));
};

const tips = {
  'Dry brush': (x, _y, z, e, v, _w, r, k) => {
    const f = clamp(28, 125, 9 / r);
    return smoothstep(-0.02, 0.2, n(v * f, (x + z) * 1.6, k) + 0.45 * n(v * f * 2.2, (x + z) * 3.5, k + 5) + (e - 0.42) * 0.55);
  },
  Sponge: (x, y, z, e, _v, _w, r, k) => {
    const a = clamp(12, 42, 2.4 / r);
    return smoothstep(0.02, 0.2, n(x * a + k, y * a, z * a) + 0.65 * n(x * a * 2.7, y * a * 2.7 + k, z * a * 2.7) + (e - 0.42) * 0.8);
  },
  Splatter: (x, _y, _z, e, _v, w, r, k) => {
    const c = clamp(0.03, 0.12, r * 0.36);
    return Math.max(drops(x, w, c, k, e), drops(x + 0.4, w, c * 0.55, k + 9, e), drops(x + 0.9, w, c * 0.3, k + 21, e * 0.9));
  },
  Chips: (x, y, z, e, _v, _w, r, k) => {
    const a = clamp(22, 62, 4 / r);
    const t = 0.5 - 0.42 * e;
    return smoothstep(t, t + 0.07, n(x * a + k, y * a, z * a) + 0.55 * Math.abs(n(x * a * 2.1, y * a * 2.1 + k, z * a * 2.1)) + 0.25 * n(x * 6, y * 6, z * 6 + k));
  },
  Scratches: (x, _y, _z, e, _v, w, _r, k) => {
    const one = (g: number, h: number) =>
      (1 - smoothstep(0.015, 0.06, Math.abs(n(x * 2.4 + k, w * g + x * h, k + g)))) * smoothstep(0, 0.2, n(x * 5 + g, w * 20, k) + (e - 0.45) * 0.7);
    return Math.max(one(34, 1.5), one(52, -4));
  },
  Streaks: (x, _y, _z, e, _v, w, _r, k) => smoothstep(-0.05, 0.55, n(x * 0.9 + k, w * 46, 7) + 0.5 * n(x * 2.2, w * 105, k) + (e - 0.38) * 0.75),
  Grime: (x, y, z, e, _v, _w, _r, k) =>
    e * e * (3 - 2 * e) * clamp(0, 1, 0.5 + 1.1 * n(x * 7 + k, y * 7, z * 7) + 0.7 * n(x * 21, y * 21 + k, z * 21)),
} satisfies Record<string, Tip>;

export type TipName = keyof typeof tips;
export const TIPS: Readonly<Record<TipName, Tip>> = tips;
