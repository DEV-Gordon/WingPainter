import { describe, expect, it } from 'vitest';
import { BRUSH_SIDE, brushId, coverOf, decodeMap, exportSheet, LiveStroke, ownBrush, paint, prepare, type Brush, type OwnBrush, type OwnTip, type PathStroke, type Project, type Stroke } from '../src';
import { layAlong } from '../src/own-brushes';
import { RANGE, samePicture, SIDE, STEP, toyMap, toyPlatform, toyStrokes } from './support/toy';

const drawn = (name: string, covers: (x: number, y: number) => boolean): OwnBrush => ownBrush(name, Uint8Array.from({ length: BRUSH_SIDE ** 2 }, (_, i) => (covers(i % BRUSH_SIDE, Math.floor(i / BRUSH_SIDE)) ? 255 : 0)));
/** Its top half. */
const half = drawn('Half', (_, y) => y < BRUSH_SIDE / 2);
const full = drawn('Full', () => true);
const map = () => decodeMap(toyMap(), SIDE, SIDE * 3, { metresPerTexel: STEP, range: RANGE });
const projectOf = (strokes: readonly Stroke[], brushes = [half, full]): Project => ({
  format: 'wingpainter', version: 4, id: 'x', platform: 'toy', name: '', brushes,
  layers: [
    { kind: 'paint', id: 'p', name: 'Paint 1', strokes },
    { kind: 'base', id: 'b', color: '#8090a0', underside: { on: false, color: '#ffffff', edge: 'Straight', height: 0, depth: 0, length: 100, softness: 0, seed: 1 } },
  ],
});
const picture = (strokes: readonly Stroke[], on = map()) => {
  const out = new Uint8ClampedArray(SIDE * SIDE * 4);
  paint(on, prepare(projectOf(strokes), toyPlatform), out);
  return out;
};
const brushWith = (own: Partial<OwnTip>, more: Partial<Brush> = {}): Brush => ({ tool: 'brush', color: '#ff0000', radius: 0.3, softness: 0, strength: 1, bothSides: false, own: { brush: half.id, spacing: 1, turn: 'Along', ...own }, tipSeed: 3, ...more });
/** On the top of a wing, along the aircraft. */
const line = (long: number, z = 2): number[] => [0, 0.15, z, 1, 0, 1, long, 0.15, z, 1, 0, 0];
const layed = (stroke: PathStroke) => {
  const { laid } = layAlong(stroke);
  return Array.from({ length: laid.length / 12 }, (_, n) => {
    const at = (from: number) => [...laid.subarray(n * 12 + from, n * 12 + from + 3)].map((v) => Math.round(v * 1000) / 1000 + 0);
    return { at: at(0), right: at(3), up: at(6) };
  });
};

describe('an own tip', () => {
  it('goes to text and back, and the same drawing has the same name', () => {
    const bytes = Uint8Array.from({ length: BRUSH_SIDE ** 2 }, (_, i) => (i * 37) % 256);
    const { id, cover } = ownBrush('A', bytes);
    expect(coverOf(cover)).toEqual(bytes);
    expect(cover).toBe(Buffer.from(bytes).toString('base64'));
    expect(ownBrush('B', bytes).id).toBe(id);
    expect(brushId(cover)).toMatch(/^[0-9a-f]{16}$/);
    expect(half.id).not.toBe(full.id);
    for (const wrong of ['', cover.slice(4), `${cover.slice(0, -4)}*AAA`, `A===${cover.slice(4)}`]) expect(coverOf(wrong)).toBeNull();
  });

  it('AC-021-3 is laid as many times as its spacing says', () => {
    const count = (spacing: number, long: number) => layed({ ...brushWith({ spacing }), path: line(long) }).length;
    /* It is 0.6 m wide. */
    expect(count(1, 1.9)).toBe(4);
    expect(count(0.5, 1.9)).toBe(7);
    expect(count(2, 1.9)).toBe(2);
    expect(layed({ ...brushWith({ spacing: 1 }), path: line(1.9) }).map(({ at }) => at[0])).toEqual([0, 0.6, 1.2, 1.8]);
    /* The corners of the path do not count. */
    const bent = [...line(1), 1.9, 0.15, 2, 1, 0, 0];
    expect(layed({ ...brushWith({ spacing: 1 }), path: bent })).toEqual(layed({ ...brushWith({ spacing: 1 }), path: line(1.9) }));
    expect(layed({ ...brushWith({}), path: line(1).slice(0, 6) })).toHaveLength(1);
  });

  it('AC-021-3 turns with the stroke, stays upright, or goes at random', () => {
    const side = (to: readonly [number, number], z = 1) => [0, 0, 0.6 * z, 0, z, 1, to[0], to[1], 0.6 * z, 0, z, 0];
    const first = (own: Partial<OwnTip>, path: number[], more: Partial<Brush> = {}) => layed({ ...brushWith(own, more), path });
    expect(first({}, side([0.4, 0]))[0]).toMatchObject({ right: [1, 0, 0], up: [0, 1, 0] });
    expect(first({}, side([0, 0.4]))[0]).toMatchObject({ right: [0, 1, 0], up: [-1, 0, 0] });
    /* From outside, the nose is to the right on one side and to the left on the other. */
    expect(first({ turn: 'Upright' }, side([0, 0.4]))[0]).toMatchObject({ right: [1, 0, 0], up: [0, 1, 0] });
    expect(first({ turn: 'Upright' }, side([0, 0.4], -1))[0]).toMatchObject({ right: [-1, 0, 0], up: [0, 1, 0] });
    /* The other side is a mirror, or reads well too. */
    expect(first({}, side([0.4, 0]), { bothSides: true })[1]).toMatchObject({ at: [0, 0, -0.6], right: [1, 0, 0], up: [0, 1, 0] });
    expect(first({ turn: 'Upright' }, side([0.4, 0]), { bothSides: true })[1]).toMatchObject({ right: [-1, 0, 0], up: [0, 1, 0] });
    const random = first({ turn: 'Random' }, side([4, 0]));
    expect(new Set(random.map(({ right }) => right.join())).size).toBe(random.length);
    expect(random).toEqual(first({ turn: 'Random' }, side([4, 0])));
  });

  it('paints its drawing and nothing else, the right way up, and only one side of a wing', () => {
    const on = map();
    const bare = picture([]);
    const out = picture([{ ...brushWith({}), path: line(1).slice(0, 6) }]);
    let [covered, wrong] = [0, 0];
    for (let k = 0; k < on.count; k++) {
      if (out[on.texel[k] * 4] === bare[on.texel[k] * 4]) continue;
      covered++;
      /* On top, with the nose to the right, up is towards the other wing. */
      if (on.normalY[k] < 0 || Math.abs(on.position[k * 3]) > 0.3 || on.position[k * 3 + 2] > 2 + STEP * 2 || on.position[k * 3 + 2] < 1.7) wrong++;
    }
    expect(covered).toBeGreaterThan(20);
    expect(wrong).toBe(0);
  });

  it('that is not in the project paints nothing', () => {
    const stroke: Stroke = { ...brushWith({ brush: '0123456789abcdef' }), path: line(1) };
    expect(samePicture(picture([stroke]), picture([]))).toBe(true);
  });

  const cases: [string, Brush][] = [
    ['along', brushWith({ spacing: 0.3 }, { bothSides: true, strength: 0.7 })],
    ['upright', brushWith({ brush: full.id, turn: 'Upright', spacing: 0.9 })],
    ['at random, erasing', { ...brushWith({ turn: 'Random', spacing: 0.6 }, { strength: 0.8 }), tool: 'eraser' }],
  ];
  const path = [...(toyStrokes[0] as PathStroke).path, 2, 0.15, 3, 1, 0, 1, 2.2, 0.15, 3, 1, 0, 0, 2.2, 0.15, 3.4, 1, 0, 0];

  it.each(cases)('AC-021-4 %s: what shows while painting is what stays, also with a pen', (_, live) => {
    const on = map();
    const recipe = prepare(projectOf(toyStrokes), toyPlatform);
    const pressure = path.filter((_, i) => i % 6 === 0).map((_, i) => 0.1 + ((i * 7) % 10) / 11);
    for (const felt of [undefined, pressure]) {
      const out = picture(toyStrokes, on);
      const stroke = new LiveStroke(on, 'p', live);
      for (let n = 1; n <= path.length / 6; n++)
        for (const part of felt ? [0.4, 1] : [1]) paint(on, recipe, out, stroke.follow(path.slice(0, n * 6), felt && [...felt.slice(0, n - 1), felt[n - 1] * part]), stroke);
      expect(samePicture(out, picture([...toyStrokes, { ...live, path, ...(felt && { pressure: felt }) }]))).toBe(true);
    }
  });

  it('AC-021-4 the download has the same picture', () => {
    const strokes: Stroke[] = [...toyStrokes, { ...cases[0][1], path }];
    const tga = exportSheet(map(), prepare(projectOf(strokes), toyPlatform));
    const seen = picture(strokes);
    let far = 0;
    for (let y = 0; y < SIDE; y += 7) for (let x = 0; x < SIDE; x += 7) if (Math.abs(tga[18 + ((SIDE - 1 - y) * SIDE + x) * 4 + 2] - seen[(y * SIDE + x) * 4]) > 40) far++;
    expect(far).toBeLessThan(20);
  });
});
