import { createHash } from 'node:crypto';
import { prepare, type Layer, type Project } from '@wingpainter/engine';
import { describe, expect, test } from 'vitest';
import { toyPlatform, toyProject } from '../../engine/test/support/toy';
import { measureAircraft, readModel, type Aircraft } from '../src/index';
import { modelFile, skeletonFile, type InventedPart } from './support/files';
import { CELL, flash, jet, materialsOf, SECOND } from './support/invented';
import { compare, LARGE, largeMaps, paintLarge, paintUsual } from './support/large';

const measure = (parts: readonly InventedPart[]): Aircraft => measureAircraft(readModel(modelFile(parts), skeletonFile(parts)), materialsOf('toy'));
const recipeOf = (project: Project) => prepare(project, toyPlatform, { art: new Map() });
const hash = (bytes: Uint8Array | Uint8ClampedArray) => createHash('sha256').update(bytes).digest('hex').slice(0, 16);

/** The same aircraft, larger. */
const grown = (parts: readonly InventedPart[], times: number): InventedPart[] =>
  parts.map((part) => ({ ...part, corners: part.corners.map((v) => v * times), ...(part.origin ? { origin: part.origin.map((v) => v * times) as [number, number, number] } : {}) }));

const REACH = 8;

const plane = measure([...jet({ wing: SECOND }), flash('flare01', 4.5, 0.62, 0.25)]);

test('AC-016-3 the usual map and its .tga are byte for byte those of before there was a large size', () => {
  expect(plane.maps.map(({ sheet }) => hash(sheet.rgba))).toEqual(['bbf0c491e776fcb3', '0164d558c55fa035']);
  expect(hash(paintUsual(plane, recipeOf(toyProject())))).toBe('6f1cf081391c84ce');
});

test('AC-016-3 AC-016-5 the .tga is 4096 × 4096, and halved it looks like the usual one but for the edges', () => {
  const { layers, ...rest } = toyProject();
  /* Dirt, spray and chips have grain finer than the texels of this aircraft, which are 23 mm: a real one has 9. The
     tests with the installed game try them. */
  const plain = layers.flatMap((layer): Layer[] => {
    if (layer.kind === 'weathering') return [];
    if (layer.kind === 'base') return [{ ...layer, underside: { ...layer.underside, softness: 0 } }];
    return layer.kind === 'paint' ? [{ ...layer, strokes: layer.strokes.filter((stroke) => stroke.tool !== 'airbrush' && !('tip' in stroke)) }] : [layer];
  });
  const recipe = recipeOf({ ...rest, layers: plain });
  /* No flat side on a round number, where a camouflage of squares could go either way. */
  const odd = measure(grown([...jet({ wing: SECOND }), flash('flare01', 4.5, 0.62, 0.25)], 0.973));
  for (const texture of [0, 1]) {
    const large = paintLarge(odd, recipe, texture);
    const usual = paintUsual(odd, recipe, texture);
    expect(large).toHaveLength(18 + LARGE * LARGE * 4);
    expect([large[12] + large[13] * 256, large[14] + large[15] * 256, large[16]]).toEqual([LARGE, LARGE, 32]);
    const { differ, skin } = compare(odd, large, usual, texture);
    const side = LARGE / 2;
    expect(skin).toBeGreaterThan(40_000);
    /* The share grows with the edges for each texel. Here a texel of the body is 23 mm and one of the wing 50, and a real
       aircraft has 9 or less: the tests with the installed game look for the 2 %. */
    expect(differ.length / skin).toBeLessThan(texture ? 0.2 : 0.05);
    /* An edge: a colour that is not the same on some texel around. The usual map rounds to 5 mm, and where a patch of
       camouflage is almost level with the skin, that moves its edge by several texels. */
    const isEdge = (i: number) => {
      for (let y = -REACH; y <= REACH; y++)
        for (let x = -REACH; x <= REACH; x++) {
          const j = i + y * side + x;
          if (j >= 0 && j < side * side) for (let c = 0; c < 3; c++) if (Math.abs(usual[18 + j * 4 + c] - usual[18 + i * 4 + c]) > 8) return true;
        }
      return false;
    };
    expect(differ.filter((i) => !isEdge(i)).length).toBeLessThanOrEqual(differ.length / 50);
  }
});

describe('AC-016-4 at 4096 no edge has steps larger than one texel', () => {
  /* Edges are where the design changes in space. They step if the places of the texels do not go on evenly, so this is
     how far a texel of the wing, which is flat, is from where it should be. In texels. */
  const farthest = (aircraft: Aircraft, places: number): number => {
    const { range } = aircraft.measures;
    const round = (v: number) => (Math.round(((v + range) / (2 * range)) * places) / places) * 2 * range - range;
    const [column, row] = CELL.wing;
    const cell = LARGE / 12;
    const [from, to] = [Math.ceil((column + 0.2) * cell), Math.floor((column + 0.8) * cell)];
    const y = Math.floor((row + 0.25) * cell);
    for (const { map, firstRow, rows } of largeMaps(aircraft)) {
      if (y < firstRow || y >= firstRow + rows) continue;
      const placeOf = (x: number) => [0, 1, 2].map((c) => map.position[((y - map.firstRow) * LARGE + x) * 3 + c]);
      const [a, b] = [placeOf(from), placeOf(to)];
      const step = b.map((v, c) => (v - a[c]) / (to - from));
      let worst = 0;
      for (let x = from; x <= to; x++) worst = Math.max(worst, Math.hypot(...placeOf(x).map((v, c) => round(v) - a[c] - (x - from) * step[c])) / Math.hypot(...step));
      return worst;
    }
    return Infinity;
  };
  test.each([['10 m', 0.837], ['30 m', 2.513]])('on an aircraft of %s', (_, times) => {
    const aircraft = measure(grown(jet(), times));
    expect(aircraft.measures.range * 2).toBeGreaterThan(times * 11);
    /* Half a texel each way. */
    expect(farthest(aircraft, 65535)).toBeLessThan(0.5);
    /* And much less than with the 12 bits of the usual map: this is why the large one has 16. */
    expect(farthest(aircraft, 65535)).toBeLessThan(farthest(aircraft, 4095) / 4);
  });
});
