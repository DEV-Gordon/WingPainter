import { NOT_BELOW, SEEN_FROM_BELOW, type PositionMap } from './map';
import type { EdgeShape } from './platform';
import type { Underside } from './project';
import { makeNoise, mulberry, type Noise } from './random';

export const EDGES = ['Straight', 'Curved', 'Wavy', 'Zigzag', 'Stepped', 'Ragged'] as const;
export type EdgeName = (typeof EDGES)[number];

/** Where the underside colour stops on the sides of the body: the height of that edge for each point along the aircraft. */
export const edgeLine = (shape: EdgeShape, o: Pick<Underside, 'edge' | 'height' | 'depth' | 'length'>, n: Noise): ((x: number, z: number) => number) => {
  const base = shape.low + shape.span * o.height;
  const a = (o.depth / 100) * 0.4;
  const L = 1.7 * (o.length / 100);
  const offset = 37.3;
  const [middle, behind, ahead, reach] = shape.curve;
  switch (o.edge) {
    case 'Straight':
      return () => base;
    case 'Curved':
      return (x) => base + a * (x < middle ? behind : ahead) * ((x - middle) / reach) ** 2;
    case 'Wavy':
      return (x) => base + a * (0.85 * Math.sin((x * 6.2832) / L) + 0.5 * n(x / L + offset, 0.3, 0.7));
    case 'Zigzag':
      return (x) => base + a * (4 * Math.abs(((((x / L) % 1) + 1) % 1) - 0.5) - 1);
    case 'Stepped':
      return (x) => base + a * (Math.round((n.hash(Math.floor((x * 3.2) / L), 5, 9) / 255) * 4) / 2 - 1);
    case 'Ragged':
      return (x, z) => {
        const s = z < 0 ? 3.1 : 8.7;
        return base + a * (1.5 * n((x * 1.3) / L + offset, s, 0.4) + 0.9 * n((x * 3.7) / L, s, 5.2) + 0.5 * n((x * 9.1) / L, s, 9.6));
      };
  }
};

/** Skin with a normal more upright than this is seen from above. */
const FACES_UP = 0.5;

export type PointTest = (k: number, x: number, y: number, z: number) => boolean;

/**
 * Whether a point takes the underside colour. Only where the aircraft is really seen from below, so it never shows
 * as thin lines on top. Points whose place is not certain never take it.
 */
export const undersideTest = (map: PositionMap, shape: EdgeShape, o: Underside): PointTest => {
  if (!o.on) return () => false;
  const grain = makeNoise(mulberry((o.seed * 31 + 11) | 0));
  const line = edgeLine(shape, o, grain);
  const soft = o.softness * 0.006;
  const blur = (x: number, y: number, z: number) =>
    soft ? (grain.hash(Math.floor(x * 125), Math.floor(y * 125), Math.floor(z * 125)) / 255 - 0.5) * soft : 0;
  return (k, x, y, z) =>
    /* The map marks a few loose points that face up as seen from below. The prototype painted them; they showed as specks. */
    (map.below[k] === SEEN_FROM_BELOW && map.normalY[k] <= FACES_UP) ||
    (map.below[k] === NOT_BELOW && y < 0.7 && Math.abs(z) < shape.half && map.normalY[k] < 0.45 && y < line(x, z) + blur(x, y, z));
};
