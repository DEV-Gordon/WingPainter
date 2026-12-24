import { undersideTest } from './edge';
import { inArea, type PositionMap } from './map';
import type { PatternFn } from './patterns';
import type { EdgeShape } from './platform';
import type { CamouflageLayer, Underside } from './project';

/* Which colour each point takes. Codes 0 to 3 are the colours of the camouflage. */
export const UNDERSIDE = 254;
/** What is below shows. */
export const NOTHING = 255;

/** Four samples per point, one in each byte. Away from the edges the four are the same. */
export type Samples = Uint32Array;
export const same = (code: number) => (code * 0x01010101) >>> 0;

/** Asks for the code of every point. Where two colours meet, it asks four times inside the texel, for smooth edges. */
const sample = (map: PositionMap, codeAt: (k: number, x: number, y: number, z: number) => number): Samples => {
  const { count, width, position: p, texel, pointAt } = map;
  const one = new Uint8Array(count);
  for (let k = 0; k < count; k++) one[k] = codeAt(k, p[k * 3], p[k * 3 + 1], p[k * 3 + 2]);

  /** The point of a neighbour texel, unless it belongs to another place of the aircraft. */
  const farthest = map.metresPerTexel * map.metresPerTexel * 9;
  const neighbour = (k: number, step: number) => {
    const j = texel[k] + step;
    const q = j < 0 || j >= pointAt.length ? -1 : pointAt[j];
    if (q < 0) return -1;
    const a = p[q * 3] - p[k * 3];
    const b = p[q * 3 + 1] - p[k * 3 + 1];
    const c = p[q * 3 + 2] - p[k * 3 + 2];
    return a * a + b * b + c * c < farthest ? q : -1;
  };

  const samples = new Uint32Array(count);
  const across = [0, 0, 0];
  const down = [0, 0, 0];
  for (let k = 0; k < count; k++) {
    const code = one[k];
    const l = neighbour(k, -1);
    const r = neighbour(k, 1);
    const u = neighbour(k, -width);
    const d = neighbour(k, width);
    if ((l < 0 || one[l] === code) && (r < 0 || one[r] === code) && (u < 0 || one[u] === code) && (d < 0 || one[d] === code)) {
      samples[k] = same(code);
      continue;
    }
    for (let i = 0; i < 3; i++) {
      const here = p[k * 3 + i];
      across[i] = r >= 0 ? p[r * 3 + i] - here : l >= 0 ? here - p[l * 3 + i] : 0;
      down[i] = d >= 0 ? p[d * 3 + i] - here : u >= 0 ? here - p[u * 3 + i] : 0;
    }
    let four = 0;
    for (let j = 0; j < 4; j++) {
      const a = j & 1 ? 0.27 : -0.27;
      const b = j & 2 ? 0.27 : -0.27;
      const x = p[k * 3] + a * across[0] + b * down[0];
      const y = p[k * 3 + 1] + a * across[1] + b * down[1];
      const z = p[k * 3 + 2] + a * across[2] + b * down[2];
      four |= codeAt(k, x, y, z) << (j * 8);
    }
    samples[k] = four;
  }
  return samples;
};

export const undersideSamples = (map: PositionMap, edge: EdgeShape, o: Underside): Samples => {
  const below = undersideTest(map, edge, o);
  return sample(map, (k, x, y, z) => (below(k, x, y, z) ? UNDERSIDE : NOTHING));
};

export const camouflageSamples = (map: PositionMap, edge: EdgeShape, o: Underside, layer: CamouflageLayer, pattern: PatternFn): Samples => {
  const scale = 1 / (layer.size / 100);
  const below = layer.coversUnderside ? () => false : undersideTest(map, edge, o);
  return sample(map, (k, x, y, z) => {
    if (!inArea(layer.area, map.part[k])) return NOTHING;
    return below(k, x, y, z) ? UNDERSIDE : pattern(x * scale, y * scale, z * scale);
  });
};
