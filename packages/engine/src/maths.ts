export type Rgb = readonly [number, number, number];

/** "#rrggbb" to three numbers from 0 to 255. */
export const rgb = (hex: string): Rgb => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];

export const clamp = (low: number, high: number, v: number) => Math.max(low, Math.min(high, v));

/** Goes smoothly from 0 at `a` to 1 at `b`. `a` may be the larger one. */
export const smoothstep = (a: number, b: number, v: number) => {
  const t = clamp(0, 1, (v - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/** A value along the span: points [z, x], in order of z, joined with straight lines. */
export const along = (points: readonly (readonly [number, number])[]) => (z: number) => {
  if (z <= points[0][0]) return points[0][1];
  for (let i = 1; i < points.length; i++) {
    if (z > points[i][0]) continue;
    const [a, u] = points[i - 1];
    const [b, v] = points[i];
    return u + ((v - u) * (z - a)) / (b - a || 1);
  }
  return points[points.length - 1][1];
};
