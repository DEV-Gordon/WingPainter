import { edgeLine, type EdgeName } from './edge';
import { rgb } from './maths';
import { patternFn, type PatternName } from './patterns';
import type { EdgeShape } from './platform';
import type { Underside } from './project';
import { makeNoise, mulberry } from './random';
import { coverFromAbove } from './strokes';
import type { TipName } from './tips';

/* Small pictures for the buttons of the editor. They use the same functions that paint the aircraft. */

/** The side of an aircraft that is none in particular. */
const SIDE: EdgeShape = { low: -0.7, span: 0.012, half: 1.2, curve: [0, 1.5, 1.3, 7] };
/** These have small shapes, so they are seen from closer. In metres across. */
const CLOSE: ReadonlySet<PatternName> = new Set<PatternName>(['Speckle', 'Digital', 'Hexagon', 'Mottle']);

type Colour = readonly [number, number, number];

const draw = (width: number, height: number, colourAt: (u: number, v: number) => Colour): Uint8ClampedArray<ArrayBuffer> => {
  const rgba = new Uint8ClampedArray(width * height * 4).fill(255);
  for (let y = 0, i = 0; y < height; y++)
    for (let x = 0; x < width; x++, i += 4) {
      const c = colourAt(x / width, y / width);
      rgba[i] = c[0];
      rgba[i + 1] = c[1];
      rgba[i + 2] = c[2];
    }
  return rgba;
};

/** A piece of a pattern, seen from above. RGBA. */
export const patternSwatch = (pattern: PatternName, seed: number, colors: readonly string[], width: number, height: number): Uint8ClampedArray<ArrayBuffer> => {
  const colourOf = patternFn(pattern, seed);
  const inks = colors.map(rgb);
  const across = CLOSE.has(pattern) ? 4.2 : 8;
  return draw(width, height, (u, v) => inks[colourOf(u * across - across / 2, 0.4, v * across + 0.4)]);
};

export interface SchemeColours {
  readonly pattern: PatternName;
  readonly colors: readonly string[];
  readonly size: number;
  readonly underside: Pick<Underside, 'color' | 'edge' | 'height' | 'depth' | 'length'>;
  readonly coversUnderside: boolean;
}

/** A scheme with its underside, seen from one side. RGBA. */
export const schemeSwatch = (scheme: SchemeColours, width: number, height: number): Uint8ClampedArray<ArrayBuffer> => {
  const colourOf = patternFn(scheme.pattern, 7);
  const inks = scheme.colors.map(rgb);
  const under = rgb(scheme.underside.color);
  const line = edgeLine(SIDE, scheme.underside, makeNoise(mulberry(12)));
  const scale = 100 / scheme.size;
  return draw(width, height, (u, v) => {
    const x = u * 9 - 4.5;
    if (!scheme.coversUnderside && v > 0.5 - (line(x, 1) + 0.6) * 0.16) return under;
    return inks[colourOf(x * scale, 0.4, v * 9 * scale + 0.4)];
  });
};

/** Bare metal that gets dirty toward one side, with two joints. RGBA. */
export const weatherSwatch = (width: number, height: number): Uint8ClampedArray<ArrayBuffer> => {
  const noise = makeNoise(mulberry(4));
  return draw(width, height, (u, v) => {
    const x = u * 88;
    const y = v * 88;
    const dirty = Math.max(0, Math.min(1, u * 1.2 - 0.35 + 0.8 * noise(x * 0.03, y * 0.22, 0.5)));
    const light = (x >= 30 && x < 32) || (y >= 40 && y < 42) ? 0.55 : 1;
    return [(168 - 140 * dirty) * light, (172 - 145 * dirty) * light, (170 - 143 * dirty) * light];
  });
};

/** The outline of an underside edge: heights from 0 to 1, evenly spread from tail to nose. */
export const edgeProfile = (edge: EdgeName, points: number): number[] => {
  const line = edgeLine(SIDE, { edge, height: 45, depth: 60, length: 170 }, makeNoise(mulberry(12)));
  return Array.from({ length: points }, (_, i) => Math.min(1, Math.max(0, 0.5 + (line((i / (points - 1)) * 8 - 4, 1) + 0.16) * 0.8)));
};

/** A short stroke of a brush tip; null is the round one. RGBA, transparent around it. */
export const tipSwatch = (tip: TipName | null, width: number, height: number): Uint8ClampedArray<ArrayBuffer> => {
  const path = [0.14, 0, 0.18, 1, 0, 1, 0.43, 0, 0.13, 1, 0, 0];
  const coverOf = coverFromAbove({ tool: 'brush', radius: 0.13, softness: 0.06, strength: 1, bothSides: false, path, ...(tip && { tip, tipSeed: 7 }) }, 0.005);
  const rgba = draw(width, height, () => [221, 225, 224]);
  for (let y = 0, i = 3; y < height; y++) for (let x = 0; x < width; x++, i += 4) rgba[i] = 255 * coverOf((x / width) * 0.57, (y / width) * 0.57);
  return rgba;
};
