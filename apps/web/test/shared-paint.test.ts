import { describe, expect, it } from 'vitest';
import { sharedTexels, type SkinPiece } from '../src/app/viewer/shared-paint';

const SIZE = 64;
/** Squares of the sheet, each on one side of the aircraft. */
const skin = (...squares: readonly { at: readonly [u: number, v: number, side: number]; z: readonly [number, number] }[]): SkinPiece => ({
  uv: squares.flatMap(({ at: [u, v, side] }) => [u, v, u + side, v, u + side, v + side, u, v + side]),
  z: squares.flatMap(({ z: [low, high] }) => [low, high, high, low]),
  corners: squares.flatMap((_, n) => [0, 1, 2, 0, 2, 3].map((c) => n * 4 + c)),
});
const marked = (piece: SkinPiece) => {
  const texels = sharedTexels(piece, SIZE);
  const found = [...texels.keys()].filter((k) => texels[k]);
  const [xs, ys] = [found.map((k) => k % SIZE), found.map((k) => Math.floor(k / SIZE))];
  return found.length ? { count: found.length, x: [Math.min(...xs), Math.max(...xs)], y: [Math.min(...ys), Math.max(...ys)] } : null;
};

describe('AC-023-16 the same paint on both sides', () => {
  it('is where a left and a right piece share the sheet, and nowhere else', () => {
    const left = { at: [0.25, 0.25, 0.25] as const, z: [-3, -1] as const };
    expect(marked(skin(left, { at: [0.25, 0.25, 0.25], z: [3, 1] }))).toEqual({ count: 256, x: [16, 31], y: [16, 31] });
    expect(marked(skin(left, { at: [0.375, 0.25, 0.25], z: [1, 3] }))).toEqual({ count: 128, x: [24, 31], y: [16, 31] });
    expect(marked(skin(left, { at: [0.5, 0.25, 0.25], z: [1, 3] }))).toBeNull();
  });
  it('is not where two pieces of the same side do, nor in a piece across the middle', () => {
    expect(marked(skin({ at: [0, 0, 0.5], z: [1, 2] }, { at: [0, 0, 0.5], z: [2, 3] }))).toBeNull();
    expect(marked(skin({ at: [0, 0, 1], z: [-1, 1] }))).toBeNull();
  });
  it('a piece on another copy of the sheet counts as well', () => {
    expect(marked(skin({ at: [0.25, 0.25, 0.25], z: [1, 2] }, { at: [1.25, -0.75, 0.25], z: [-1, -2] }))?.count).toBe(256);
  });
});
