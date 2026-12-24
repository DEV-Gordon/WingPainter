import { describe, expect, it } from 'vitest';
import { decodeMap, paint, prepare, type Layer, type Platform, type PositionMap, type Project, type WeatheringLayer } from '../src';
import { planWeather, weatherLayer } from '../src/weather';
import { mapFile, missing, platformFile, readPicture, readPlatform } from './support/files';
import { RANGE, SIDE, STEP, toyMap, toyPlatform, toyProject } from './support/toy';

const toy = () => decodeMap(toyMap(), SIDE, SIDE * 3, { metresPerTexel: STEP, range: RANGE });

/** The darkest soot in each place around the nozzles, from 0 to 1. Without the gun, which has its own. */
const sootOf = (platform: Platform, map: PositionMap) => {
  const { soot } = weatherLayer(map, planWeather({ ...platform, gun: null }, 310, null));
  const worst = { skinAtRing: false, atRing: 0, behind: 0, ahead: 0, around: 0 };
  for (let k = 0; k < map.count; k++) {
    if (map.fixed[k]) continue;
    const [x, y, z] = map.position.subarray(k * 3, k * 3 + 3);
    const s = soot[k] / 255;
    const near = platform.jet.map((j) => ({ back: j.x - x, off: Math.hypot(y - j.y, Math.abs(z) - j.z) - j.r }));
    if (near.some(({ back, off }) => Math.abs(back) < 0.05 && Math.abs(off) < 0.2)) {
      worst.skinAtRing = true;
      worst.atRing = Math.max(worst.atRing, s);
    }
    if (near.some(({ back }) => back > 0.05)) worst.behind = Math.max(worst.behind, s);
    /* The heat stains the last centimetres of the ring itself. */
    if (near.every(({ back, off }) => back < -0.6 || (back < -0.004 && off > 0.2))) worst.ahead = Math.max(worst.ahead, s);
    /* The plume opens 13 cm for every metre. */
    if (near.every(({ back, off }) => off > 0.45 + 0.2 * Math.max(0, back))) worst.around = Math.max(worst.around, s);
  }
  return worst;
};

describe('AC-007-2 soot starts at the ring of the nozzle, never in front of the engine or above it', () => {
  const check = (platform: Platform, map: PositionMap) => {
    const { skinAtRing, atRing, behind, ahead, around } = sootOf(platform, map);
    console.log(`Soot of ${platform.name}: ring ${atRing.toFixed(2)}, behind ${behind.toFixed(2)}, ahead ${ahead.toFixed(2)}, around ${around.toFixed(2)}`);
    expect(ahead).toBe(0);
    expect(around).toBeLessThan(0.1);
    /* The nozzle of the F-35A stands apart: the nearest paint is 25 cm away, and gets little. */
    if (skinAtRing) expect(atRing).toBeGreaterThan(0.5);
    expect(Math.max(atRing, behind)).toBeGreaterThan(0.15);
  };
  it('on an invented aircraft', () => {
    /* A ring as wide as the tube, so that the gas touches the skin. */
    check({ ...toyPlatform, jet: [{ x: -2.2, y: 0, z: 0, r: 0.6 }] }, toy());
  });
  for (const id of ['su-25', 'fa-18a', 'f-35a', 'f-84f'])
    it.skipIf(missing(platformFile(id), mapFile(id, 'texture')))(id, async () => {
      const platform = readPlatform(id);
      const { rgba, width, height } = await readPicture(mapFile(id, 'texture'));
      check(platform, decodeMap(rgba, width, height, { metresPerTexel: platform.step.texture, range: platform.range }));
    });
});

describe('weathering', () => {
  const map = toy();
  const picture = (color: string, change: Partial<WeatheringLayer>) => {
    const { layers, ...rest } = toyProject();
    const project: Project = {
      ...rest,
      layers: layers.flatMap((l): Layer[] => (l.kind === 'weathering' ? [{ ...l, lines: 0, soot: 0, fading: 0, dirt: 0, ...change }] : l.kind === 'base' ? [{ ...l, color, underside: { ...l.underside, on: false } }] : [])),
    };
    const out = new Uint8ClampedArray(map.width * map.height * 4);
    paint(map, prepare(project, toyPlatform), out);
    return out;
  };
  const lightAt = (rgba: Uint8ClampedArray, k: number) => {
    const i = map.texel[k] * 4;
    return rgba[i] + rgba[i + 1] + rgba[i + 2];
  };
  const paintable = Array.from({ length: map.count }, (_, k) => k).filter((k) => !map.fixed[k]);

  it('soot and dirt darken the colour below, and it still shows at full strength', () => {
    const wear = { soot: 100, dirt: 100 };
    const [clean, red, blue] = [picture('#c02020', {}), picture('#c02020', wear), picture('#2020c0', wear)];
    let sum = 0;
    for (const k of paintable) {
      const i = map.texel[k] * 4;
      expect(lightAt(red, k)).toBeLessThanOrEqual(lightAt(clean, k));
      /* Where the shade of the sheet leaves something to see. */
      if (clean[i] > 60) expect(red[i] + blue[i + 2]).toBeGreaterThan(red[i + 2] + blue[i]);
      sum += lightAt(clean, k) - lightAt(red, k);
    }
    expect(sum / paintable.length).toBeGreaterThan(3);
  });
  it('the sun bleaches the top more than the bottom', () => {
    const [clean, faded] = [picture('#304020', {}), picture('#304020', { fading: 100 })];
    const change = (up: boolean) => {
      const some = paintable.filter((k) => (up ? map.normalY[k] > 0.8 : map.normalY[k] < -0.8));
      return some.reduce((sum, k) => sum + lightAt(faded, k) - lightAt(clean, k), 0) / some.length;
    };
    expect(change(false)).toBeGreaterThan(0);
    expect(change(true)).toBeGreaterThan(2 * change(false));
  });
});
