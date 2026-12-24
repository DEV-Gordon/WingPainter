import { describe, expect, it } from 'vitest';
import { blkFile, decodeMap, EDGES, exportSheet, PATTERNS, PATTERN_NAMES, prepare, type PatternName, type TipName, type Variant } from '../src';
import { edgeLine } from '../src/edge';
import { along } from '../src/maths';
import { patternFn } from '../src/patterns';
import { makeNoise, mulberry } from '../src/random';
import { TIPS } from '../src/tips';
import { projectFrom } from '../../../apps/web/src/app/projects/project-file';
import { mapFile, missing, platformFile, readJson, readPicture, readPlatform } from './support/files';

const round = (v: number, places: number) => Number(v.toFixed(places)) + 0;
/** Positions are kept in 32 bits. This is the exact value of the step of the map they came from. */
const exact = (v: number, range: number) => (Math.round(((v + range) / (2 * range)) * 4095) / 4095) * 2 * range - range;
const golden = <T>(name: string) => readJson<T>(`tests/golden/${name}`);

const patterns = golden<{ points: [number, number, number][]; colorIndex: Record<string, string>; noise: number[]; hash: number[] }>('patterns.json');

describe('AC-001-1 numbers match the prototype', () => {
  it('patterns.json: every pattern and seed', () => {
    expect(new Set(Object.keys(patterns.colorIndex).map((key) => key.split('#')[0]))).toEqual(new Set(PATTERN_NAMES));
    for (const [key, digits] of Object.entries(patterns.colorIndex)) {
      const [name, seed] = key.split('#');
      const at = patternFn(name as PatternName, Number(seed));
      expect(patterns.points.map((p) => at(...p)).join(''), key).toBe(digits);
    }
  });

  it('patterns.json: noise and hash', () => {
    const noise = makeNoise(mulberry(7));
    const points = patterns.points.slice(0, patterns.noise.length);
    expect(points.map((p) => round(noise(...p), 9))).toEqual(patterns.noise);
    expect(points.map((p) => noise.hash(...(p.map((v) => Math.floor(v * 10)) as typeof p)))).toEqual(patterns.hash);
  });

  it('data/patterns.json has the colours of the engine', () => {
    const colors = Object.fromEntries(PATTERN_NAMES.map((name) => [name, { colors: PATTERNS[name].colors }]));
    expect(readJson('data/patterns.json')).toEqual(colors);
  });

  it('brush-tips.json', () => {
    const { values } = golden<{ values: Record<TipName, number[]> }>('brush-tips.json');
    expect(Object.keys(values)).toEqual(Object.keys(TIPS));
    for (const [name, wanted] of Object.entries(values)) {
      const got = patterns.points.slice(0, 40).map(([x, y, z], i) => round(TIPS[name as TipName](x, y, z, (i % 10) / 10 + 0.05, z / 10, z, 0.13, 7), 5));
      expect(got, name).toEqual(wanted);
    }
  });

  const platforms = ['f-35a', 'f-84f', 'fa-18a', 'su-25'];

  it.skipIf(missing('tests/golden/geometry.json', ...platforms.map(platformFile)))('geometry.json: underside edge, hinges and .blk', () => {
    const file = golden<{ edgeLine: Record<string, number[]>; along: Record<string, Record<'hinge' | 'slat', number[]>>; blk: Record<string, string> }>('geometry.json');
    expect(Object.keys(file.edgeLine)).toHaveLength(platforms.length * EDGES.length);
    for (const id of platforms) {
      const platform = readPlatform(id);
      for (const edge of EDGES) {
        const line = edgeLine(platform.edge, { edge, height: 34, depth: 40, length: 120 }, makeNoise(mulberry(12)));
        expect([-6, -4, -2, 0, 2, 4, 6].map((x) => round(line(x, 1), 6)), `${id} ${edge}`).toEqual(file.edgeLine[`${id}/${edge}`]);
      }
      for (const part of ['hinge', 'slat'] as const) expect([1, 2.2, 3.3, 4.4, 9].map((z) => round(along(platform.wear[part])(z), 6))).toEqual(file.along[id][part]);
      expect(blkFile(platform.variants[0])).toBe(file.blk[id]);
    }
    const two = { file: 'a_4n', textures: [{ map: 'a', from: 'a_4n_c*' }, { map: 'b', from: 'a_4n_1_c*' }] } as unknown as Variant;
    expect(blkFile(two)).toBe(file.blk['two textures']);
  });

  it.skipIf(missing('tests/golden/map-decode.json', ...platforms.map((id) => mapFile(id))))('map-decode.json', async () => {
    interface Wanted { texel: [number, number]; fixed: boolean; point: number[] | null; below: boolean; unsure: boolean; area: number; shade: number; normalY: number; normalZ: number }
    const { maps } = golden<{ maps: Record<string, { range: number; texels: Wanted[] }> }>('map-decode.json');
    for (const [name, { range, texels }] of Object.entries(maps)) {
      const [id, sheet] = name.split('/');
      const { rgba, width, height } = await readPicture(mapFile(id, sheet));
      const map = decodeMap(rgba, width, height, { metresPerTexel: 0.008, range });
      for (const wanted of texels) {
        const k = map.pointAt[wanted.texel[1] * width + wanted.texel[0]];
        const fixed = map.fixed[k] === 1;
        const got: Wanted = {
          texel: wanted.texel,
          fixed,
          point: fixed ? null : [...map.position.subarray(k * 3, k * 3 + 3)].map((v) => round(exact(v, range), 6)),
          below: map.below[k] === 1,
          unsure: map.below[k] === 2,
          area: map.part[k],
          shade: round(map.shade[k], 4),
          normalY: round(map.normalY[k], 4),
          normalZ: round(map.normalZ[k], 4),
        };
        expect(got, name).toEqual(wanted);
      }
    }
  });
});

/* The projects are of version 1, and the app reads them: this is also the test of that. */
describe('AC-001-2 AC-006-3 golden sheets', () => {
  for (const id of ['su-25', 'fa-18a', 'f-84f']) {
    const sheet = `tests/golden/${id}.sheet.webp`;
    it.skipIf(missing(sheet, platformFile(id), mapFile(id)))(id, async () => {
      const platform = readPlatform(id);
      const picture = await readPicture(mapFile(id));
      const map = decodeMap(picture.rgba, picture.width, picture.height, { metresPerTexel: platform.step.sheet, range: platform.range });
      const recipe = prepare(projectFrom(golden(`${id}.project.json`), platform), platform);
      const started = performance.now();
      const tga = exportSheet(map, recipe);
      const seconds = (performance.now() - started) / 1000;
      const { rgba: wanted, width: side } = await readPicture(sheet);
      let close = 0;
      let worst = 0;
      for (let y = 0; y < side; y++)
        for (let x = 0; x < side; x++) {
          const a = 18 + ((side - 1 - y) * side + x) * 4;
          const b = (y * side + x) * 4;
          const off = Math.max(Math.abs(tga[a + 2] - wanted[b]), Math.abs(tga[a + 1] - wanted[b + 1]), Math.abs(tga[a] - wanted[b + 2]));
          if (off <= 2) close++;
          if (off > worst) worst = off;
        }
      const share = close / (side * side);
      console.info(`${id}: ${(share * 100).toFixed(4)} % within 2 levels, worst ${worst}, ${seconds.toFixed(1)} s`);
      expect(share).toBeGreaterThanOrEqual(0.999);
    });
  }
});
