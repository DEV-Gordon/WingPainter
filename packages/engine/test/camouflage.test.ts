import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { decodeMap, EDGES, edgeProfile, paint, PATTERN_NAMES, patternSwatch, prepare, type BaseLayer, type CamouflageLayer, type PatternName, type Platform, type PositionMap, type Project } from '../src';
import { mapFile, missing, platformFile, readPicture, readPlatform } from './support/files';
import { RANGE, SIDE, STEP, toyMap, toyPlatform } from './support/toy';

const WHITE = '#ffffff';
const camouflage = (pattern: PatternName, seed: number, more: Partial<CamouflageLayer> = {}): CamouflageLayer => ({
  kind: 'camouflage', id: 'c', pattern, seeds: { [pattern]: seed }, colors: { [pattern]: ['#ff0000', '#00ff00', '#ffff00', '#404040'] }, size: 100, area: 'Whole aircraft', coversUnderside: false, ...more,
});
const base = (underside: Partial<BaseLayer['underside']> = {}): BaseLayer => ({
  kind: 'base', id: 'b', color: WHITE, underside: { on: true, color: '#0000ff', edge: 'Wavy', height: 50, depth: 50, length: 100, softness: 0, seed: 1, ...underside },
});
const project = (platform: Platform, ...layers: Project['layers']): Project => ({ format: 'wingpainter', version: 4, id: 'x', platform: platform.id, name: '', layers });
const picture = (map: PositionMap, platform: Platform, ...layers: Project['layers']) => {
  const out = new Uint8ClampedArray(map.width * map.height * 4);
  paint(map, prepare(project(platform, ...layers), platform), out);
  return out;
};
const toy = decodeMap(toyMap(), SIDE, SIDE * 3, { metresPerTexel: STEP, range: RANGE });
const real = ['su-25', 'fa-18a', 'f-35a', 'f-84f'];
const openReal = async (id: string) => {
  const platform = readPlatform(id);
  const { rgba, width, height } = await readPicture(mapFile(id, 'texture'));
  return { platform, map: decodeMap(rgba, width, height, { metresPerTexel: platform.step.texture, range: platform.range }) };
};

describe('AC-003-1 the same scheme, seed and size give the same aircraft', () => {
  /* Written down once. Another computer, or a later change, has to arrive at the same pixels. */
  const hashOf = (rgba: Uint8ClampedArray) => createHash('sha256').update(rgba).digest('hex').slice(0, 12);
  it('every pattern', () => {
    expect(Object.fromEntries(PATTERN_NAMES.map((name) => [name, hashOf(picture(toy, toyPlatform, camouflage(name, 1482, { size: 150 }), base()))]))).toMatchSnapshot();
  });
  it('every edge', () => {
    expect(Object.fromEntries(EDGES.map((edge) => [edge, hashOf(picture(toy, toyPlatform, base({ edge, softness: 40 })))]))).toMatchSnapshot();
  });
  it('another seed or size gives another', () => {
    const [a, b, c] = [camouflage('Woodland', 1), camouflage('Woodland', 2), camouflage('Woodland', 1, { size: 101 })].map((l) => hashOf(picture(toy, toyPlatform, l, base())));
    expect(new Set([a, b, c]).size).toBe(3);
  });
});

/** How often two points this close, one on each part, show different colours. */
const disagreement = (map: PositionMap, rgba: Uint8ClampedArray, reach: number, wanted: (a: number, b: number) => boolean) => {
  const at = (k: number, i: number) => map.position[k * 3 + i];
  const cells = new Map<string, number[]>();
  const cell = (k: number, d: readonly number[]) => d.map((v, i) => Math.floor(at(k, i) / reach) + v).join();
  const usable: number[] = [];
  for (let k = 0; k < map.count; k++) if (!map.fixed[k] && map.coverage[k] === 255) usable.push(k);
  for (const k of usable) {
    const key = cell(k, [0, 0, 0]);
    if (cells.has(key)) cells.get(key)!.push(k);
    else cells.set(key, [k]);
  }
  /* Without the light baked in the sheet: only which of the inks it is. */
  const ink = (k: number) => [0, 1, 2].map((i) => Number(rgba[map.texel[k] * 4 + i] > rgba[map.texel[k] * 4 + 0] * 0.5 && rgba[map.texel[k] * 4 + i] > 0)).join('');
  let pairs = 0;
  let different = 0;
  for (const k of usable) {
    const near = cells.get(cell(k, [0, 0, 0]))!.find((q) => q !== k && wanted(map.part[k], map.part[q]));
    if (near === undefined) continue;
    pairs++;
    if (ink(k) !== ink(near)) different++;
  }
  return { pairs, share: different / pairs };
};

describe('AC-003-2 a pattern crosses from the fuselage to the wing without a cut', () => {
  const across = (a: number, b: number) => a !== b && a + b === 1;
  const within = (a: number, b: number) => a === b;
  const check = (map: PositionMap, platform: Platform, reach: number) => {
    const rgba = picture(map, platform, camouflage('Woodland', 1482, { size: 150, coversUnderside: true }), base({ on: false }));
    const joint = disagreement(map, rgba, reach, across);
    expect(joint.pairs).toBeGreaterThan(50);
    expect(joint.share).toBeLessThan(disagreement(map, rgba, reach, within).share + 0.05);
  };
  it('on an invented aircraft', () => check(toy, toyPlatform, 0.2));
  for (const id of real)
    it.skipIf(missing(platformFile(id), mapFile(id, 'texture')))(id, async () => {
      const { map, platform } = await openReal(id);
      check(map, platform, 0.04);
    });
});

describe('AC-003-3 hiding the camouflage leaves the base and its underside', () => {
  it('as if it were not there', () => {
    expect(picture(toy, toyPlatform, camouflage('Tiger', 5, { hidden: true }), base())).toEqual(picture(toy, toyPlatform, base()));
  });
});

describe('AC-003-4 the underside colour never shows on skin that faces up', () => {
  const check = (map: PositionMap, platform: Platform) => {
    for (const edge of EDGES) {
      const rgba = picture(map, platform, base({ edge, height: 100, depth: 100, softness: 100, color: '#0000ff' }));
      let above = 0;
      let below = 0;
      for (let k = 0; k < map.count; k++) {
        const i = map.texel[k] * 4;
        if (map.fixed[k] || !(rgba[i] < rgba[i + 2] * 0.9)) continue;
        if (map.normalY[k] > 0.5) above++;
        else below++;
      }
      expect(above, edge).toBe(0);
      expect(below, edge).toBeGreaterThan(100);
    }
  };
  it('on an invented aircraft', () => check(toy, toyPlatform));
  for (const id of real)
    it.skipIf(missing(platformFile(id), mapFile(id, 'texture')))(id, async () => {
      const { map, platform } = await openReal(id);
      check(map, platform);
    });
});

describe('the pictures of the buttons', () => {
  it('have the colours they are given', () => {
    const rgba = patternSwatch('Two-tone', 3, ['#102030', '#405060'], 40, 20);
    expect(rgba).toHaveLength(40 * 20 * 4);
    expect(new Set(Array.from({ length: 800 }, (_, i) => rgba.slice(i * 4, i * 4 + 4).join()))).toEqual(new Set(['16,32,48,255', '64,80,96,255']));
  });
  it('a straight edge is flat, the others are not', () => {
    for (const edge of EDGES) expect(new Set(edgeProfile(edge, 20)).size === 1, edge).toBe(edge === 'Straight');
  });
});
