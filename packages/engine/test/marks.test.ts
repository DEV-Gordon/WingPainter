import { describe, expect, it } from 'vitest';
import { decodeMap, markAt, paint, prepare, type Artwork, type Place, type PositionMap, type Project } from '../src';
import { mapFile, missing, readPicture, readPlatform } from './support/files';
import { RANGE, SIDE, STEP, toyMap, toyPlatform, toyProject } from './support/toy';

const place = (change: Partial<Place>): Place => ({ id: 'p', name: 'p', axis: 'top', x: 0, y: 0.15, z: 3, size: 2, rotation: 0, bothSides: false, mirrored: false, ...change });

/** Red grows across and green downwards, so each colour is one point of the picture. */
const ramp = (width: number, height: number): Artwork => {
  const rgba = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) rgba.set([((x + 0.5) / width) * 255, ((y + 0.5) / height) * 255, 200, 255], (y * width + x) * 4);
  return { width, height, rgba, sizeInPixels: Math.max(width, height) };
};

const only = (platform: string, places: readonly Place[]): Project => ({
  ...toyProject(),
  platform,
  layers: [
    { kind: 'marks', id: 'm', items: [{ id: 'art', places }] },
    { kind: 'base', id: 'b', color: '#000000', underside: { on: false, color: '#000000', edge: 'Straight', height: 0, depth: 0, length: 100, softness: 0, seed: 1 } },
  ],
});

const toy = decodeMap(toyMap(), SIDE, SIDE * 3, { metresPerTexel: STEP, range: RANGE });

const painted = (map: PositionMap, platform: typeof toyPlatform, places: readonly Place[], art: Artwork) => {
  const out = new Uint8ClampedArray(map.width * map.height * 4);
  paint(map, prepare(only(platform.id, places), platform, { art: new Map([['art', art]]) }), out);
  return out;
};

describe('a mark on the aircraft', () => {
  it('AC-005-6 keeps its proportions: 4 : 1 stays 4 : 1', () => {
    const out = painted(toy, toyPlatform, [place({ size: 2 })], ramp(400, 100));
    let x = 0;
    let z = 0;
    for (let k = 0; k < toy.count; k++) {
      if (toy.fixed[k] || out[toy.texel[k] * 4 + 2] < 60) continue;
      x = Math.max(x, Math.abs(toy.position[k * 3]));
      z = Math.max(z, Math.abs(toy.position[k * 3 + 2] - 3));
    }
    /* Half of 2 m, and half of 0.5 m, give or take one texel of the invented wing. */
    expect(Math.abs(z - 1)).toBeLessThan(0.07);
    expect(Math.abs(x - 0.25)).toBeLessThan(0.03);
  });

  it('is found where it shows, and says which copy', () => {
    const art = ramp(400, 100);
    const up = [0, 1, 0] as const;
    const both = place({ bothSides: true });
    expect(markAt(both, art, [0.2, 0.15, 3.9], up)).toBe('home');
    expect(markAt(both, art, [0.2, 0.15, -3.9], up)).toBe('copy');
    expect(markAt(both, art, [0.4, 0.15, 3], up)).toBeNull();
    expect(markAt(both, art, [0, 0.05, 3], [0, -1, 0])).toBeNull();
    expect(markAt({ ...both, bothSides: false }, art, [0, 0.15, -3], up)).toBeNull();
  });
});

/** On a wing, what each point gets depends only on where it is in space, whatever part of the sheet it comes from. */
const seams = (map: PositionMap, platform: typeof toyPlatform, spot: Place) => {
  const art = ramp(512, 512);
  const out = painted(map, platform, [spot], art);
  let seen = 0;
  let wrong = 0;
  for (let k = 0; k < map.count; k++) {
    const [x, y, z] = map.position.subarray(k * 3, k * 3 + 3);
    if (map.fixed[k] || map.coverage[k] < 255 || map.normalY[k] < 0.8 || Math.abs(y - spot.y) > 0.6) continue;
    const u = (z - spot.z) / spot.size + 0.5;
    const v = 0.5 - (x - spot.x) / spot.size;
    if (u < 0.03 || v < 0.03 || u > 0.97 || v > 0.97) continue;
    seen++;
    const i = map.texel[k] * 4;
    /* The shade of the skin darkens the three channels alike, and blue tells how much. */
    const light = out[i + 2] / 200;
    if (light < 0.3 || Math.abs(out[i] / light - u * 255) > 8 || Math.abs(out[i + 1] / light - v * 255) > 8) wrong++;
  }
  return { seen, wrong };
};

describe('AC-005-2 an image over a wing and its flap has no cut at the joint', () => {
  it('on the invented aircraft', () => {
    const { seen, wrong } = seams(toy, toyPlatform, place({}));
    expect(seen).toBeGreaterThan(1000);
    expect(wrong).toBe(0);
  });

  for (const id of ['su-25', 'fa-18a'])
    it.skipIf(missing(mapFile(id)))(`on the ${id}, across the hinge`, async () => {
      const platform = readPlatform(id);
      const file = await readPicture(mapFile(id));
      const map = decodeMap(file.rgba, file.width, file.height, { metresPerTexel: platform.step.sheet, range: platform.range });
      const [, , y, z] = platform.zones['Wing tops'];
      const hinge = platform.wear.hinge;
      const [a, b] = [hinge[0], hinge[hinge.length - 1]];
      const x = a[1] + ((z - a[0]) / (b[0] - a[0])) * (b[1] - a[1]);
      const { seen, wrong } = seams(map, platform, place({ x, y, z, size: 1.5 }));
      expect(seen).toBeGreaterThan(1000);
      expect(wrong / seen).toBeLessThan(0.002);
    });
});
