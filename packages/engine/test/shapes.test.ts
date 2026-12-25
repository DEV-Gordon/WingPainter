import { beforeAll, describe, expect, it } from 'vitest';
import { decodeMap, outlineOf, paint, prepare, SURFACES, type FittedShape, type Outline, type PaintLayer, type PositionMap, type Project, type ShapeStroke, type SignShape, type Stroke, type DrawnShape } from '../src';
import { exportSheet, shapeAt } from '../src';
import { PaintedStrokes, shapeOver } from '../src/strokes';
import { RANGE, samePicture, SIDE, STEP, texelAt, toyMap, toyPlatform, toyStrokes } from './support/toy';

const decode = (rgba: Uint8ClampedArray) => decodeMap(rgba, SIDE, SIDE * 3, { metresPerTexel: STEP, range: RANGE });
const map = decode(toyMap());
const projectOf = (...strokes: Stroke[]): Project => ({
  format: 'wingpainter', version: 4, id: 'x', platform: 'toy', name: '',
  layers: [{ kind: 'paint', id: 'p', name: 'Paint 1', strokes } satisfies PaintLayer, { kind: 'base', id: 'b', color: '#000000', underside: { on: false, color: '#ffffff', edge: 'Straight', height: 0, depth: 0, length: 100, softness: 0, seed: 1 } }],
});
const base = { tool: 'shape', id: 's', strength: 1, sides: 'Both', color: '#ff0000' } as const;
/** How much each point is covered by the red of some strokes, from 0 to 1. */
const covered = (on: PositionMap, ...strokes: Stroke[]) => {
  const painted = new PaintedStrokes(on);
  painted.follow(strokes);
  return Float64Array.from({ length: on.count }, (_, k) => painted.buffer[k * 4 + 3] / (255 * 256));
};
const seat = { reach: 0.6, rotation: 0, bothSides: false } as const;
const circle: DrawnShape = { ...seat, tool: 'shape', id: 'c', strength: 1, shape: 'Ellipse', color: '#ff0000', axis: 'side', x: 0, y: 0, z: 0.6, width: 0.8, height: 0.8 };

let outline: Outline;
beforeAll(() => {
  outline = outlineOf([map])!;
});

describe('the outline of an aircraft', () => {
  it('has its wing, its fin and its nose, from its map', () => {
    expect(outline.body[1][0]).toBeCloseTo(5, 0);
    expect(outline.wing!.extent[1][2]).toBeCloseTo(5.4, 1);
    expect(outline.wing!.lead.length).toBeGreaterThan(8);
    for (const [, x] of outline.wing!.lead) expect(x).toBeCloseTo(2.54, 1);
    expect(outline.fin!.extent[1][1]).toBeCloseTo(3.02, 1);
    expect(outline.surfaces).toEqual({});
    expect(outlineOf([])).toBeNull();
  });
});

describe('shapes on the aircraft', () => {
  const tips = (): FittedShape => ({ ...base, shape: 'Wing tips', tip: outline.wing!.extent[1][2], width: 1 });
  it('AC-013-2 the edges of a wing tip and of a band are straight, and left and right match', () => {
    const from = outline.wing!.extent[1][2] - 1;
    const seen = covered(map, tips());
    const angle = (20 * Math.PI) / 180;
    const band = covered(map, { ...base, shape: 'Band', on: 'Fuselage', at: 1, middle: 0, width: 0.4, angle: 20, count: 1, second: '#ffffff' });
    const points = [0, 0];
    for (let k = 0; k < map.count; k++) {
      if (map.fixed[k]) continue;
      const [x, y, z] = map.position.subarray(k * 3, k * 3 + 3);
      if (map.part[k] === 1) {
        /* A texel, or 1 cm if it is larger: nothing painted beyond, nothing left out within. */
        const inside = Math.abs(z) - from;
        if (Math.abs(inside) > STEP) expect(seen[k], `${x}, ${z}`).toBe(inside > 0 ? 1 : 0);
        if (inside > STEP) points[z > 0 ? 1 : 0]++;
      } else expect(seen[k]).toBe(0);
      if (map.part[k] !== 0) continue;
      const inside = 0.2 - Math.abs((x - 1) * Math.cos(angle) + y * Math.sin(angle));
      if (Math.abs(inside) > STEP) expect(band[k], `${x}, ${y}`).toBe(inside > 0 ? 1 : 0);
    }
    expect(points[0]).toBeGreaterThan(1000);
    /* The left wing of the invented aircraft has one more row of texels. */
    expect(Math.abs(points[0] - points[1]) / points[0]).toBeLessThan(0.07);
  });
  it('AC-013-5 a band goes all around, and one side only gets its own', () => {
    const at = (sides: FittedShape['sides']) => covered(map, { ...base, sides, shape: 'Band', on: 'Fuselage', at: 1, middle: 0, width: 0.4, angle: 0, count: 1, second: '#ffffff' });
    const [both, left] = [at('Both'), at('Left')];
    const around = new Set<number>();
    for (let k = 0; k < map.count; k++) {
      if (map.part[k] !== 0 || map.fixed[k] || Math.abs(map.position[k * 3] - 1) > 0.15) continue;
      expect(both[k]).toBe(1);
      expect(left[k]).toBe(map.position[k * 3 + 2] < 0 ? 1 : 0);
      around.add(Math.floor((Math.atan2(map.position[k * 3 + 1], map.position[k * 3 + 2]) / Math.PI) * 8));
    }
    expect(around.size).toBeGreaterThanOrEqual(16);
  });
  it('stripes take their two colours in turn', () => {
    const painted = new PaintedStrokes(map);
    painted.follow([{ ...base, shape: 'Band', on: 'Fuselage', at: 0, middle: 0, width: 0.4, angle: 0, count: 5, second: '#ffffff' }]);
    for (let k = 0; k < map.count; k++) {
      const d = map.position[k * 3] + 1;
      if (map.part[k] !== 0 || map.fixed[k] || d < 0 || d > 2 || Math.abs(d / 0.4 - Math.round(d / 0.4)) < 0.06) continue;
      expect(painted.buffer[k * 4 + 1] > 0, `${d}`).toBe(Math.floor(d / 0.4) % 2 === 1);
      expect(painted.buffer[k * 4 + 3]).toBe(255 * 256);
    }
  });
  it('the nose, its top, the fin tip and the leading edges only paint their part', () => {
    const { fin, wing } = outline;
    const nose = covered(map, { ...base, shape: 'Nose', tip: outline.body[1][0], length: 1, topOnly: false, width: 1 });
    const top = covered(map, { ...base, shape: 'Nose', tip: outline.body[1][0], length: 1, topOnly: true, width: 0.4 });
    const finTip = covered(map, { ...base, shape: 'Fin tip', tip: fin!.extent[1][1], width: 0.5, lean: fin!.lean });
    const edges = covered(map, { ...base, shape: 'Leading edges', width: 0.2, wings: wing!.lead, fin: fin!.lead, lean: fin!.lean });
    const count = [0, 0, 0, 0, 0];
    for (let k = 0; k < map.count; k++) {
      const [x, y, z] = map.position.subarray(k * 3, k * 3 + 3);
      if (nose[k]) expect([map.part[k], x > outline.body[1][0] - 1 - STEP]).toEqual([0, true]);
      if (top[k]) expect([map.part[k], map.normalY[k] > 0, Math.abs(z) < 0.2 + STEP]).toEqual([0, true, true]);
      if (finTip[k]) expect([map.part[k], y > fin!.extent[1][1] - 0.5 - STEP]).toEqual([2, true]);
      if (edges[k] && map.part[k] === 1) expect(x).toBeGreaterThan(2.54 - 0.2 - 0.03);
      if (edges[k]) expect(map.part[k]).not.toBe(0);
      [nose, top, finTip].forEach((seen, i) => (count[i] += seen[k]));
      count[3 + Number(map.part[k] === 2)] += edges[k];
    }
    for (const points of count) expect(points).toBeGreaterThan(100);
  });
  it('AC-013-9 a control surface is painted whole, and nothing else', () => {
    const rgba = toyMap();
    const low = SIDE * SIDE * 4;
    /* The rear of the fin is its rudder. */
    for (let i = 0; i < SIDE * SIDE; i++) {
      const texel = texelAt(i % SIDE, Math.floor(i / SIDE));
      if (texel && texel !== 'fixed' && texel.part === 2 && texel.p[0] < -4.5) rgba[low + i * 4 + 1] |= SURFACES.indexOf('Rudder') + 1;
    }
    const steered = decode(rgba);
    expect(steered.position).toEqual(map.position);
    expect(Object.keys(outlineOf([steered])!.surfaces)).toEqual(['Rudder']);
    const seen = covered(steered, { ...base, shape: 'Control surface', surface: 'Rudder' });
    let points = 0;
    for (let k = 0; k < map.count; k++) {
      if (Math.abs(map.position[k * 3] + 4.5) < 0.006) continue;
      expect(seen[k]).toBe(map.part[k] === 2 && map.position[k * 3] < -4.5 ? 1 : 0);
      points += seen[k];
    }
    expect(points).toBeGreaterThan(1000);
    expect(covered(map, { ...base, shape: 'Control surface', surface: 'Rudder' }).every((v) => v === 0)).toBe(true);
  });
});

describe('drawn shapes', () => {
  it('AC-013-3 a circle on the side of the fuselage is round seen from that side', () => {
    const seen = covered(map, circle);
    let [low, high, near] = [Infinity, 0, 0];
    for (let k = 0; k < map.count; k++) {
      const [x, y, z] = map.position.subarray(k * 3, k * 3 + 3);
      if (map.part[k] !== 0 || map.fixed[k]) continue;
      if (z < 0) expect(seen[k]).toBe(0);
      if (map.normalZ[k] < 0.15 || z < 0) continue;
      const far = Math.hypot(x, y);
      if (seen[k] >= 0.5) high = Math.max(high, far);
      else low = Math.min(low, far);
      if (far < 0.35) near++;
    }
    expect(near).toBeGreaterThan(300);
    /* Half a texel of the map is the most that can be seen of its edge. */
    expect(high).toBeLessThanOrEqual(0.4 * 1.02);
    expect(low).toBeGreaterThanOrEqual(0.4 * 0.98);
  });
  it('AC-013-5 a shape on top of a wing does not stain the underside', () => {
    const top: DrawnShape = { ...circle, shape: 'Rectangle', axis: 'top', y: 0.15, z: 3, width: 1.2, height: 1, bothSides: true };
    const seen = covered(map, top);
    const sides = [0, 0];
    for (let k = 0; k < map.count; k++) {
      if (!seen[k]) continue;
      expect(map.normalY[k]).toBeGreaterThan(0.4);
      sides[map.position[k * 3 + 2] > 0 ? 1 : 0]++;
    }
    expect(sides[0]).toBeGreaterThan(500);
    expect(Math.abs(sides[0] - sides[1]) / sides[0]).toBeLessThan(0.05);
  });
  it('have a border, round corners and a soft edge', () => {
    const at = (shape: DrawnShape, x: number, y: number) => {
      const painted = new PaintedStrokes(map);
      painted.follow([shape]);
      let [best, near] = [0, Infinity];
      for (let k = 0; k < map.count; k++) {
        const far = Math.hypot(map.position[k * 3] - x, map.position[k * 3 + 1] - y);
        if (map.part[k] === 0 && !map.fixed[k] && map.position[k * 3 + 2] > 0.2 && far < near) [best, near] = [k, far];
      }
      return [...painted.buffer.subarray(best * 4, best * 4 + 4)].map((v) => Math.round(v / 256));
    };
    const box: DrawnShape = { ...circle, shape: 'Rectangle', border: { color: '#0000ff', width: 0.1 } };
    expect(at(box, 0, 0)).toEqual([255, 0, 0, 255]);
    expect(at(box, 0.35, 0)).toEqual([0, 0, 255, 255]);
    expect(at(box, 0.37, 0.37)[3]).toBe(255);
    expect(at({ ...box, round: 100 }, 0.37, 0.37)[3]).toBe(0);
    const ring: DrawnShape = { ...circle, shape: 'Ellipse', border: box.border! };
    delete (ring as { color?: string }).color;
    expect(at(ring, 0, 0)[3]).toBe(0);
    expect(at(ring, 0.35, 0)).toEqual([0, 0, 255, 255]);
    const soft = at({ ...circle, softness: 100 }, 0.3, 0)[3];
    expect(soft).toBeGreaterThan(20);
    expect(soft).toBeLessThan(235);
    for (const shape of ['Triangle', 'Polygon'] as const) {
      expect(at({ ...circle, shape }, 0, 0)[3]).toBe(255);
      expect(at({ ...circle, shape }, 0.38, 0.38)[3]).toBe(0);
    }
  });
  it('are found under the pointer, on their side and on the other one', () => {
    const both = { ...circle, x: 1, bothSides: true };
    expect(shapeAt(both, [1.3, 0, 0.6], [0, 0, 1])).toBe('home');
    expect(shapeAt(both, [1.3, 0, -0.6], [0, 0, -1])).toBe('copy');
    expect(shapeAt(both, [2, 0, 0.6], [0, 0, 1])).toBeNull();
    expect(shapeAt(circle, [0, 0, -0.6], [0, 0, -1])).toBeNull();
  });
});

describe('signs', () => {
  const sign: SignShape = { ...seat, tool: 'shape', id: 't', strength: 1, shape: 'Sign', sign: 'Text', text: 'L', color: '#ff0000', second: '#000000', axis: 'side', x: 0, y: 0, z: 0.6, width: 0.5, height: 0.6, bothSides: true };
  /** Where the paint of a side is, on average: along what the eye sees from left to right. */
  const balance = (shape: SignShape, side: 1 | -1) => {
    const seen = covered(map, shape);
    let [sum, all] = [0, 0];
    for (let k = 0; k < map.count; k++) {
      if (map.position[k * 3 + 2] * side < 0) continue;
      sum += seen[k] * map.position[k * 3] * side;
      all += seen[k];
    }
    expect(all).toBeGreaterThan(20);
    return sum / all;
  };
  it('AC-013-11 with text read properly on both sides', () => {
    /* The upright of an L is on its left. */
    expect(balance(sign, 1)).toBeLessThan(-0.04);
    expect(balance(sign, -1)).toBeLessThan(-0.04);
    expect(balance({ ...sign, z: -0.6 }, 1)).toBeLessThan(-0.04);
  });
  it('an arrow looks forward on both sides', () => {
    const arrow: SignShape = { ...sign, sign: 'Arrow', width: 0.8, height: 0.4 };
    const seen = covered(map, arrow);
    const barbs = [0, 0];
    /* Only the head is this wide. */
    for (let k = 0; k < map.count; k++) if (seen[k] && Math.abs(map.position[k * 3 + 1]) > 0.12) barbs[map.position[k * 3] > 0 ? 1 : 0]++;
    expect(barbs[1]).toBeGreaterThan(20);
    expect(barbs[0]).toBe(0);
  });
  it('all of them leave paint', () => {
    for (const name of ['Hazard stripes', 'Arrow', 'Rescue', 'Ejection seat', 'Walkway', 'Text'] as const) expect(covered(map, { ...sign, sign: name, text: 'NO STEP' }).reduce((a, b) => a + b), name).toBeGreaterThan(5);
  });
});

describe('shapes among strokes', () => {
  const strokes = (x: number): readonly Stroke[] => [...toyStrokes, { ...circle, x, width: 1, height: 1, bothSides: true, strength: 0.8 }, ...toyStrokes.slice(0, 5), { tool: 'group', strength: 0.5, strokes: toyStrokes.slice(0, 3) }, { ...circle, id: 'd', axis: 'top', y: 0.15, z: 2, x: 0.3, color: '#00ff00' }];
  it('AC-013-4 what is above stays above', () => {
    const wide: Stroke = { tool: 'fill', color: '#0000ff', area: 'Whole aircraft', strength: 1 };
    const out = new PaintedStrokes(map);
    out.follow([circle, wide]);
    for (let k = 0; k < map.count; k++) if (!map.fixed[k]) expect(out.buffer[k * 4]).toBe(0);
  });
  it('AC-013-7 one that is dragged only repaints what it covers, and looks the same', () => {
    const dragged = new PaintedStrokes(map);
    let changed = 0;
    let now = strokes(0);
    expect(dragged.followShape(now)).toBeNull();
    for (const x of [0.2, 0.5, -1]) {
      /* Only the shape is another one, as when it is edited. */
      const next = now.map((s, i): Stroke => (i === toyStrokes.length ? { ...(s as DrawnShape), x } : s));
      changed = dragged.followShape(next)!.length;
      now = next;
      const whole = new PaintedStrokes(map);
      whole.follow(next);
      let most = 0;
      for (let i = 0; i < whole.buffer.length; i++) most = Math.max(most, Math.abs(whole.buffer[i] - dragged.buffer[i]));
      /* A level is 256. */
      expect(most).toBeLessThan(32);
    }
    expect(changed).toBeGreaterThan(100);
    expect(changed).toBeLessThan(map.count / 8);
    /* What comes later has nothing of the short way. */
    dragged.follow([...now, toyStrokes[0]]);
    dragged.follow(now.slice(0, 3));
    const whole = new PaintedStrokes(map);
    whole.follow(now.slice(0, 3));
    expect(dragged.buffer).toEqual(whole.buffer);
  });
  it('AC-013-6 the sheet of the download is the same picture', () => {
    const recipe = prepare(projectOf(...strokes(0.3)), toyPlatform);
    const picture = new Uint8ClampedArray(SIDE * SIDE * 4);
    paint(map, recipe, picture);
    const tga = exportSheet(decode(toyMap()), recipe);
    const back = new Uint8ClampedArray(picture.length);
    for (let y = 0; y < SIDE; y++)
      for (let x = 0; x < SIDE; x++) {
        const [from, to] = [18 + ((SIDE - 1 - y) * SIDE + x) * 4, (y * SIDE + x) * 4];
        back.set([tga[from + 2], tga[from + 1], tga[from], picture[to + 3]], to);
      }
    for (let i = 0; i < picture.length; i += 4) if (!picture[i + 3]) back.set(picture.subarray(i, i + 4), i);
    expect(samePicture(picture, back)).toBe(true);
  });
  it('AC-023-7 a hidden one is not painted nor found, also right after hiding it', () => {
    const [under, over] = [circle, { ...circle, id: 'd', color: '#0000ff', x: 0.2 }];
    const hidden = { ...over, hidden: true };
    const whole = covered(map, under);
    expect(covered(map, under, hidden)).toEqual(whole);
    const painted = new PaintedStrokes(map);
    painted.follow([under, over]);
    painted.followShape([under, hidden]);
    const alone = new PaintedStrokes(map);
    alone.follow([under]);
    expect(painted.buffer).toEqual(alone.buffer);
    const k = whole.findIndex((v) => v === 1);
    expect(shapeOver(map, [under, { ...under, id: 'e', hidden: true }], k)?.id).toBe('c');
  });
  it('a strength of nothing leaves nothing', () => {
    const none: ShapeStroke = { ...circle, strength: 0 };
    expect(covered(map, none).every((v) => v === 0)).toBe(true);
  });
});
