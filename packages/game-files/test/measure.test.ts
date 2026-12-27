import { decodeMap, outlineOf, type Gun } from '@wingpainter/engine';
import { expect, test } from 'vitest';
import { measureAircraft, readModel, type Aircraft } from '../src/index';
import { modelFile, skeletonFile, type InventedPart } from './support/files';
import { box, CELL, flame, flash, GLASS, jet, materialsOf, POD, SECOND, SKIN, tube, type Cell } from './support/invented';

/* One invented aircraft for each difficulty of docs/measuring.md. */

const measure = (parts: readonly InventedPart[]): Aircraft => measureAircraft(readModel(modelFile(parts), skeletonFile(parts)), materialsOf('toy'));

/** What the map says at a place of a cell, both from 0 to 1. */
const at = ({ maps, measures }: Aircraft, [column, row]: Cell, u: number, v: number, sheet = 0) => {
  const { rgba, width } = maps[sheet].sheet;
  const x = Math.floor(((column + 0.05 + 0.9 * u) / 12) * width);
  const y = Math.floor(((row + 0.05 + 0.9 * v) / 12) * width);
  const texel = (tile: number, channel: number) => rgba[((tile * width + y) * width + x) * 4 + channel];
  const metres = (c: number) => ((texel(0, c) * 16 + (texel(1, c) >> 4)) / 4095) * 2 * measures.range - measures.range;
  return { fixed: texel(0, 0) === 255, shade: texel(2, 0) / 200, area: texel(1, 2) & 3, surface: texel(1, 1) & 15, y: metres(1), z: metres(2), below: (texel(1, 0) & 8) > 0, unsure: (texel(1, 0) & 4) > 0 };
};
const guns = ({ measures }: Aircraft) => measures.gun as readonly Gun[];
const noIntake = 'The air intake could not be found';
const BODY = 0;
const WING = 1;
const TAIL = 2;

test('AC-012-11 A round nozzle: its lip and its radius, and the pipe is not painted', () => {
  const plane = measure(jet());
  expect(plane.measures.jet).toHaveLength(1);
  const [{ x, y, z, r }] = plane.measures.jet;
  expect(x).toBeGreaterThan(-6.05);
  expect(x).toBeLessThan(-5.9);
  expect([y, z]).toEqual([0, 0]);
  expect(r).toBeCloseTo(0.45 + 0.06, 1);
  expect(at(plane, CELL.pipe, 0.5, 0.4)).toMatchObject({ fixed: true, shade: 0.34 });
  expect(at(plane, CELL.body, 0.5, 0.4)).toMatchObject({ fixed: false, area: BODY });
});

test('AC-012-11 A flat nozzle: the start of the flame', () => {
  const [{ x, r }] = measure(jet({ pipe: [0.16, 0.62] })).measures.jet;
  expect(x).toBeCloseTo(-5.57, 1);
  expect(r).toBeLessThan(0.4);
});

test('AC-012-11 A rocket for take-off beside the engine does not count', () => {
  const { jet: nozzles } = measure([...jet(), flame('jet_flame02', -2, -1.1, 0)]).measures;
  expect(nozzles).toHaveLength(1);
  expect(nozzles[0].y).toBe(0);
});

test('AC-012-11 A gun in the skin counts, and one in a pod does not', () => {
  const plane = measure([...jet(), flash('flare01', 4.5, 0.62, 0.25), box('gunpod', [10, 6], [0, -1.8, 2.8], [2, -1.4, 3.2], POD), flash('flare02', 2, -1.6, 3)]);
  expect(guns(plane)).toHaveLength(1);
  expect(guns(plane)[0].x).toBeCloseTo(4.5, 1);
  expect(guns(plane)[0].z).toBeCloseTo(0.25, 1);
  expect(guns(measure(jet()))).toHaveLength(0);
});

test('AC-012-11 Two textures make two maps, and a small third one makes none', () => {
  const plane = measure([...jet({ wing: SECOND }), box('box', [10, 6], [1, 0.7, -0.1], [1.4, 0.8, 0.1], POD)]);
  expect(plane.textures).toEqual(['toy_c*', 'toy_wing_c*']);
  expect(plane.maps).toHaveLength(2);
  expect(plane.relief).toBe('toy_n*');
  expect(at(plane, CELL.wing, 0.5, 0.08, 1)).toMatchObject({ area: WING, below: false, fixed: false });
  expect(at(plane, CELL.wing, 0.5, 0.25, 1)).toMatchObject({ area: WING, below: true });
});

test('AC-012-11 An intake with its fan is not painted, and its lip is', () => {
  const plane = measure(jet());
  expect(plane.measures.doubts.join()).not.toContain(noIntake);
  expect(at(plane, CELL.duct, 0.5, 0.4)).toMatchObject({ fixed: true, shade: 0.72 });
  expect(at(plane, CELL.fan, 0.3, 0.4).fixed).toBe(true);
  expect(at(plane, CELL.body, 0.02, 0.4).fixed).toBe(false);
});

test('AC-012-11 AC-012-13 A vent is not an intake, and the doubt is said', () => {
  const vent = [
    tube({ name: 'fuse_vent', cell: CELL.vent, inside: true, centre: [0.9, 0], along: [[0.6, 0.07, 0.07], [0, 0.07, 0.07], [-0.4, 0.07, 0.07], [-0.42, 0.01, 0.01]] }),
    tube({ name: 'fuse_cover', cell: [10, 1], centre: [0.9, 0], along: [[0.6, 0.08, 0.08], [-0.5, 0.08, 0.08], [-0.6, 0.01, 0.01]] }),
  ];
  const plane = measure([...jet({ intake: false }), ...vent]);
  expect(plane.measures.doubts.join()).toContain(noIntake);
});

test('AC-012-11 A tail without elevators is only its fin', () => {
  const plane = measure(jet({ tail: false }));
  for (const v of [0.4, 0.6]) expect(at(plane, CELL.fin, 0.5, v)).toMatchObject({ area: TAIL, fixed: false });
  expect(at(plane, CELL.rudder, 0.5, 0.4).area).toBe(TAIL);
  expect(at(plane, CELL.body, 0.4, 0.25).area).toBe(BODY);
  const [, , y] = plane.measures.zones['Tail'];
  expect(y).toBeGreaterThan(1.2);
  const withTail = measure(jet());
  expect(at(withTail, CELL.stab, 0.5, 0.08).area).toBe(TAIL);
});

test('The viewer gets a mesh with what can be seen', () => {
  const { shape } = measure(jet());
  const view = new DataView(shape.buffer);
  expect(view.getUint32(0, true)).toBe(0x46546c67);
  expect(view.getUint32(8, true)).toBe(shape.length);
  const json = JSON.parse(new TextDecoder().decode(shape.subarray(20, 20 + view.getUint32(12, true)))) as { meshes: { name: string }[] };
  expect(json.meshes.map(({ name }) => name)).toEqual(['paint', 'glass']);
});

test('The ramp of an intake is painted, although an F-15 calls it a nozzle, and a real one is not', () => {
  const plane = measure([...jet(), box('nozzle4_1', [10, 3], [3.4, 0.9, -0.3], [4.4, 1, 0.3]), box('nozzle1_1', [10, 4], [-6.2, 0.5, -0.1], [-5.9, 0.55, 0.1])]);
  expect(at(plane, [10, 3], 0.5, 0.08).fixed).toBe(false);
  expect(at(plane, [10, 4], 0.5, 0.08)).toMatchObject({ fixed: true, shade: 0.34 });
});

test('What hangs under the wing does not hide the skin, and is not in the viewer', () => {
  const plane = measure([...jet(), box('gun1', [0, 0], [-1, -0.4, 2], [1, -0.08, 4], POD), box('sniper', [0, 0], [0, -0.6, 1], [1, -0.3, 1.4], POD)]);
  expect(at(plane, CELL.wing, 0.5, 0.25)).toMatchObject({ fixed: false, below: true });
  expect(new TextDecoder().decode(plane.shape.subarray(20, 2000))).not.toContain('"dark"');
});

test('The glass of a sight counts only when its housing wears the skin', () => {
  const glassOf = (housing: number) => {
    const { shape } = measure([...jet(), box('optic1_gun', [10, 5], [2, -0.9, 0.6], [2.4, -0.7, 0.8], housing), box('optic1_gun', [10, 6], [2.4, -0.9, 0.6], [2.5, -0.7, 0.8], GLASS)]);
    const json = JSON.parse(new TextDecoder().decode(shape.subarray(20, 20 + new DataView(shape.buffer).getUint32(12, true)))) as { meshes: { name: string; primitives: { attributes: { POSITION: number } }[] }[]; accessors: { count: number }[] };
    const glass = json.meshes.find(({ name }) => name === 'glass');
    return json.accessors[glass?.primitives[0].attributes.POSITION ?? -1].count;
  };
  expect(glassOf(SKIN)).toBeGreaterThan(glassOf(POD));
});

test('AC-012-13 The places where both sides wear the same paint are told apart, and are not a doubt', () => {
  const { shared, doubts } = measure(jet({ sameWings: true })).measures;
  expect(shared).toEqual(['Wing tops', 'Under wings']);
  expect(doubts).toEqual(measure(jet()).measures.doubts);
  expect(measure(jet()).measures.shared).toEqual([]);
});

test('AC-013-9 The map says what each control surface is: the rudder, up to its hinge, and not the fin', () => {
  const plane = measure(jet());
  const [rudder, elevators, ailerons, flaps] = [1, 2, 3, 4];
  expect(at(plane, CELL.rudder, 0.5, 0.4).surface).toBe(rudder);
  expect(at(plane, CELL.fin, 0.5, 0.4).surface).toBe(0);
  expect(at(plane, CELL.stab, 0.5, 0.4).surface).toBe(elevators);
  expect(at(plane, CELL.flap, 0.5, 0.4).surface).toBe(flaps);
  for (const cell of [CELL.wing, CELL.body]) expect(at(plane, cell, 0.5, 0.4).surface).toBe(0);
  const maps = plane.maps.map(({ texture }) => decodeMap(texture.rgba, texture.width, texture.height, { metresPerTexel: plane.measures.step.texture, range: plane.measures.range }));
  const outline = outlineOf(maps)!;
  expect(Object.keys(outline.surfaces)).toEqual(['Rudder', 'Elevators', 'Flaps']);
  /* From its hinge back: the fin goes on ahead of it. */
  expect(outline.surfaces.Rudder![1][0]).toBeCloseTo(-5.02, 1);
  expect(outline.fin!.extent[1][0]).toBeCloseTo(-3.2, 1);
  expect(outline.wing!.extent[1][2]).toBeCloseTo(5, 1);
  const named = (name: string) => measure([...jet({ tail: false }), box(name, CELL.stab, [-5.6, -0.04, 0.5], [-4.2, 0.04, 2.2]), box('stab1', [9, 3], [-4.2, -0.04, 0.5], [-3.6, 0.04, 2.2])]);
  /* With elevators, the plane they hang from does not move. */
  expect(at(named('elevator_r'), [9, 3], 0.5, 0.4).surface).toBe(0);
  for (const [name, surface] of [['elevator_r', elevators], ['flaperon_r', ailerons], ['elevon1_r', ailerons], ['aileron_interceptor_r', 0]] as const) expect(at(named(name), CELL.stab, 0.5, 0.4).surface, name).toBe(surface);
});

test('AC-033-3 The blades of a propeller are not painted, and the broken ones the game keeps beside them are left out', () => {
  const blade = (name: string, cell: Cell) => box(name, cell, [6.2, -1.8, -0.1], [6.3, 1.8, 0.1], SKIN, [6.2, 0, 0]);
  const plane = measure([...jet({ intake: false }).filter(({ name }) => name !== 'jet_flame01'), blade('prop01_1', [10, 6]), blade('prop01_1_dmg', [10, 8])]);
  expect(plane.measures.jet).toEqual([]);
  expect(at(plane, [10, 6], 0.5, 0.9)).toMatchObject({ fixed: true, shade: 0.3 });
  /* Nothing of the aircraft is there. */
  expect(at(plane, [10, 8], 0.5, 0.9).shade).toBe(at(plane, [11, 8], 0.5, 0.9).shade);
  expect(at(plane, CELL.body, 0.5, 0.4)).toMatchObject({ fixed: false, area: BODY });
});
