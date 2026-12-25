import { describe, expect, it } from 'vitest';
import { decodeMap, exportSheet, LiveStroke, mergePaint, paint, prepare, type Brush, type PaintLayer, type PathStroke, type Project, type Stroke, type TipName } from '../src';
import { RANGE, samePicture, SIDE, STEP, toyMap, toyPlatform, toyStrokes } from './support/toy';

const openMap = () => decodeMap(toyMap(), SIDE, SIDE * 3, { metresPerTexel: STEP, range: RANGE });
const layer = (strokes: readonly Stroke[], more: Partial<PaintLayer> = {}): PaintLayer => ({ kind: 'paint', id: 'p', name: 'Paint 1', strokes, ...more });
const projectOf = (...layers: PaintLayer[]): Project => ({
  format: 'wingpainter', version: 3, id: 'x', platform: 'toy', name: '',
  layers: [...layers, { kind: 'base', id: 'b', color: '#8090a0', underside: { on: false, color: '#ffffff', edge: 'Straight', height: 0, depth: 0, length: 100, softness: 0, seed: 1 } }],
});
const map = openMap();
const picture = (...layers: PaintLayer[]) => {
  const out = new Uint8ClampedArray(SIDE * SIDE * 4);
  paint(map, prepare(projectOf(...layers), toyPlatform), out);
  return out;
};
const brush: Brush = { tool: 'brush', color: '#ff0000', radius: 0.25, softness: 0.2, strength: 1, bothSides: false };
/** From the top of the tube, down its side and along the wing. */
const across = Array.from({ length: 41 }, (_, i) => {
  const a = (i / 20) * (Math.PI / 2);
  return i <= 20 ? [0, Math.cos(a) * 0.6, Math.sin(a) * 0.6, Math.cos(a), Math.sin(a), i ? 0 : 1] : [0, 0.15, 0.6 + (i - 20) * 0.1, 1, 0, 0];
}).flat();

describe('a stroke', () => {
  it('AC-008-1 from the fuselage to the wing has no cut', () => {
    const out = picture(layer([{ ...brush, path: across }]));
    const bare = picture();
    const painted = (k: number) => Math.abs(out[map.texel[k] * 4] - bare[map.texel[k] * 4]) > 20;
    let points = 0;
    for (let k = 0; k < map.count; k++) {
      if (map.fixed[k] || Math.abs(map.position[k * 3]) > 0.03) continue;
      const [y, z] = [map.position[k * 3 + 1], map.position[k * 3 + 2]];
      const onTube = map.part[k] === 0 && z > 0.02 && y > 0.02 && y < 0.58;
      const onWing = map.part[k] === 1 && map.normalY[k] > 0 && z > 0.6 && z < 2.5;
      if (!onTube && !onWing) continue;
      points++;
      expect(painted(k), `${y}, ${z}`).toBe(true);
    }
    expect(points).toBeGreaterThan(50);
  });

  it('of a pen is as strong as it was pressed', () => {
    const red = (...pressure: number[]) => {
      const out = picture(layer([{ ...brush, color: '#ffffff', softness: 0.01, path: [-1, 0.15, 2, 1, 0, 1, 1, 0.15, 2, 1, 0, 0], ...(pressure.length && { pressure }) }]));
      let [k, near] = [0, Infinity];
      for (let i = 0; i < map.count; i++) {
        const far = Math.hypot(map.position[i * 3], map.position[i * 3 + 1] - 0.15, map.position[i * 3 + 2] - 2);
        if (map.normalY[i] > 0 && far < near) [k, near] = [i, far];
      }
      return out[map.texel[k] * 4] / map.shade[k];
    };
    expect(red()).toBeCloseTo(255, -1);
    expect(red(1, 1)).toBe(red());
    expect(red(0.5, 0.5)).toBeCloseTo((255 + 0x80) / 2, -1);
    expect(red(0, 1)).toBeCloseTo(red(0.5, 0.5), -1);
    expect(red(0, 0)).toBeCloseTo(0x80, -1);
  });

  it('AC-008-2 on the top of a wing does not stain the underside', () => {
    const tips: (TipName | undefined)[] = [undefined, 'Dry brush', 'Sponge', 'Splatter', 'Chips', 'Scratches', 'Streaks', 'Grime'];
    const path = [-1, 0.15, 2, 1, 0, 1, 1, 0.15, 3, 1, 0, 0];
    const strokes = [...tips.map((tip): Stroke => ({ ...brush, radius: 0.6, bothSides: true, path, ...(tip && { tip, tipSeed: 5 }) })), { ...brush, tool: 'airbrush' as const, radius: 0.9, path }];
    const out = picture(layer(strokes));
    const bare = picture();
    let [top, below] = [0, 0];
    for (let k = 0; k < map.count; k++) {
      if (map.part[k] !== 1 || out[map.texel[k] * 4] === bare[map.texel[k] * 4]) continue;
      if (map.normalY[k] > 0) top++;
      else below++;
    }
    expect(top).toBeGreaterThan(1000);
    expect(below).toBe(0);
  });
});

describe('a stroke that is being drawn', () => {
  const cases: [string, Brush][] = [
    ['brush', { ...brush, softness: 0.5, strength: 0.7, bothSides: true }],
    ['airbrush', { ...brush, tool: 'airbrush', strength: 0.45 }],
    ['eraser with a tip', { tool: 'eraser', tip: 'Chips', tipSeed: 9, radius: 0.3, softness: 0, strength: 0.8, bothSides: true }],
    ['dry brush', { ...brush, tip: 'Dry brush', tipSeed: 3 }],
  ];
  /* Two lines and a dot in the middle, that grows. */
  const path = [...across.slice(0, 120), ...(toyStrokes[0] as PathStroke).path, 2, 0.15, 3, 1, 0, 1, 2.2, 0.15, 3, 1, 0, 0];

  it.each(cases)('AC-008-3 %s: each piece changes few points and ends in the same picture', (_, live) => {
    const start = layer(toyStrokes, { opacity: 80 });
    const recipe = prepare(projectOf(start), toyPlatform);
    const out = picture(start);
    const stroke = new LiveStroke(map, 'p', live);
    for (let end = 6; end <= path.length; end += 6) paint(map, recipe, out, stroke.follow(path.slice(0, end)), stroke);
    expect(samePicture(out, picture(layer([...toyStrokes, { ...live, path }], { opacity: 80 })))).toBe(true);
  });

  it('a pen that presses more and less ends in the same picture, also when it presses harder in its place', () => {
    const recipe = prepare(projectOf(layer(toyStrokes)), toyPlatform);
    const pressure = path.filter((_, i) => i % 6 === 0).map((_, i) => 0.1 + ((i * 7) % 10) / 11);
    for (const [name, live] of cases) {
      const out = picture(layer(toyStrokes));
      const stroke = new LiveStroke(map, 'p', live);
      for (let n = 1; n <= pressure.length; n++)
        for (const part of [0.3, 0.8, 1]) paint(map, recipe, out, stroke.follow(path.slice(0, n * 6), [...pressure.slice(0, n - 1), pressure[n - 1] * part]), stroke);
      expect(samePicture(out, picture(layer([...toyStrokes, { ...live, path, pressure }]))), name).toBe(true);
    }
  });

  it('a line that moves leaves nothing where it was', () => {
    const recipe = prepare(projectOf(layer([])), toyPlatform);
    const out = picture();
    const stroke = new LiveStroke(map, 'p', brush);
    const line = (z: number) => [-1, 0.15, z, 1, 0, 1, 1, 0.15, z, 1, 0, 0];
    for (const z of [2, 3, 1.5]) paint(map, recipe, out, stroke.follow(line(z)), stroke);
    expect(samePicture(out, picture(layer([{ ...brush, path: line(1.5) }])))).toBe(true);
    paint(map, recipe, out, stroke.follow([]), stroke);
    expect(samePicture(out, picture())).toBe(true);
  });
});

describe('a layer that changes', () => {
  const dot = (i: number, more: Partial<PathStroke> = {}): Stroke => ({ ...brush, color: i % 2 ? '#22cc88' : '#ffee00', radius: 0.05 + (i % 7) * 0.06, path: [(i % 9) * 0.3 - 1, 0.15, 1 + (i % 5) * 0.6, 1, 0, 1], ...more });
  const many = Array.from({ length: 170 }, (_, i) => dot(i, i % 11 ? {} : { tool: 'eraser' }));
  const fill: Stroke = { tool: 'fill', color: '#123456', area: 'Wings', strength: 0.5 };
  const group: Stroke = { tool: 'group', strength: 0.6, strokes: toyStrokes };

  it('AC-008-4 taking strokes back leaves the picture as it was', () => {
    const steps = [many, many.slice(0, -1), many.slice(0, -2), [...many.slice(0, -2), fill], [...many.slice(0, -2), fill, group], [...many.slice(0, -2), fill], many.slice(0, -2), many, many.slice(0, 40), [], many.slice(3)];
    const used = openMap();
    for (const strokes of steps) {
      const out = new Uint8ClampedArray(SIDE * SIDE * 4);
      paint(used, prepare(projectOf(layer(strokes)), toyPlatform), out);
      const wanted = new Uint8ClampedArray(SIDE * SIDE * 4);
      paint(openMap(), prepare(projectOf(layer(strokes)), toyPlatform), wanted);
      expect(samePicture(out, wanted), `${strokes.length} strokes`).toBe(true);
    }
  });

  it('AC-008-1 the download has the same picture', () => {
    const recipe = prepare(projectOf(layer([...many, fill, group])), toyPlatform);
    const seen: number[] = [];
    const tga = exportSheet(openMap(), recipe, (done) => seen.push(done));
    const flat = picture(layer([...many, fill, group]));
    for (let y = 0; y < SIDE; y += 3)
      for (let x = 0; x < SIDE; x += 3) {
        const [a, b] = [(y * SIDE + x) * 4, 18 + ((SIDE - 1 - y) * SIDE + x) * 4];
        if (tga[b + 2] !== flat[a] || tga[b + 1] !== flat[a + 1] || tga[b] !== flat[a + 2]) throw new Error(`Different at ${x}, ${y}.`);
      }
    /* It stops now and then before the first band, to hear a cancellation. */
    expect(seen.filter((done) => !done).length).toBeGreaterThan(1);
  });
});

it('AC-008-5 merging two layers, with opacity and erasers, does not change the picture', () => {
  const above = layer([{ ...brush, color: '#00ff00', path: across }, ...[...toyStrokes].reverse()], { id: 'q', opacity: 55 });
  for (const opacity of [100, 40]) {
    const below = layer(toyStrokes, { opacity });
    const [two, one] = [picture(above, below), picture(mergePaint(below, above))];
    let worst = 0;
    for (let i = 0; i < two.length; i++) worst = Math.max(worst, Math.abs(two[i] - one[i]));
    expect(worst).toBeLessThanOrEqual(1);
  }
});
