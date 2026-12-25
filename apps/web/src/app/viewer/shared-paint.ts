/** Triangles of the skin: where each corner is on the sheet, and how far from the middle of the aircraft. */
export interface SkinPiece {
  /** Two per corner. */
  readonly uv: ArrayLike<number>;
  /** One per corner. Left is below zero. */
  readonly z: ArrayLike<number>;
  /** Three corners per triangle. */
  readonly corners: ArrayLike<number>;
}

const LEFT = 1;
const RIGHT = 2;
/** What is closer to the middle than this, in metres, is on neither side. */
const MIDDLE = 0.02;

/** 255 at every texel of a sheet that the left and the right side both wear, and 0 at the rest. The first row is v = 0. */
export const sharedTexels = ({ uv, z, corners }: SkinPiece, size: number): Uint8Array<ArrayBuffer> => {
  const sides = new Uint8Array(size * size);
  for (let i = 0; i + 2 < corners.length; i += 3) {
    const [a, b, c] = [corners[i], corners[i + 1], corners[i + 2]];
    /* The whole triangle goes to the same copy of the sheet. */
    const left = Math.floor((uv[a * 2] + uv[b * 2] + uv[c * 2]) / 3);
    const top = Math.floor((uv[a * 2 + 1] + uv[b * 2 + 1] + uv[c * 2 + 1]) / 3);
    const [ax, bx, cx] = [a, b, c].map((n) => (uv[n * 2] - left) * size - 0.5);
    const [ay, by, cy] = [a, b, c].map((n) => (uv[n * 2 + 1] - top) * size - 0.5);
    const area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
    if (!area) continue;
    const [first, last] = [Math.max(0, Math.ceil(Math.min(ay, by, cy))), Math.min(size - 1, Math.floor(Math.max(ay, by, cy)))];
    const [low, high] = [Math.max(0, Math.ceil(Math.min(ax, bx, cx))), Math.min(size - 1, Math.floor(Math.max(ax, bx, cx)))];
    for (let y = first; y <= last; y++)
      for (let x = low; x <= high; x++) {
        const t = ((x - ax) * (cy - ay) - (cx - ax) * (y - ay)) / area;
        const s = ((bx - ax) * (y - ay) - (x - ax) * (by - ay)) / area;
        if (t < 0 || s < 0 || t + s > 1) continue;
        const across = z[a] + (z[b] - z[a]) * t + (z[c] - z[a]) * s;
        if (across > MIDDLE) sides[y * size + x] |= RIGHT;
        else if (across < -MIDDLE) sides[y * size + x] |= LEFT;
      }
  }
  for (let k = 0; k < sides.length; k++) sides[k] = sides[k] === (LEFT | RIGHT) ? 255 : 0;
  return sides;
};
