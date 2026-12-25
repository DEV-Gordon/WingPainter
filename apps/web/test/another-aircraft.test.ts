import type { Layer, PaintLayer, Place, Platform, Project } from '@wingpainter/engine';
import { describe, expect, it } from 'vitest';
import { CELL, box, flash, jet, materialsOf, SECOND } from '../../../packages/game-files/test/support/invented';
import { floating, fullSkin, stopOf, travel, type Stop } from '../../../packages/game-files/test/support/journey';
import { modelFile, skeletonFile, type InventedPart } from '../../../packages/game-files/test/support/files';
import { measureAircraft, readModel } from '../../../packages/game-files/src/index';
import { growthOf, takeToAnother, toAnother } from '../src/app/projects/another-aircraft';
import { MOST_PAINTS } from '../src/app/projects/paint-edits';
import { placeIn, zonesOf } from '../src/app/projects/places';
import { projectFrom } from '../src/app/projects/project-file';

const grown = (parts: readonly InventedPart[], times: number): InventedPart[] => parts.map((part) => ({ ...part, corners: part.corners.map((v) => v * times), ...(part.origin ? { origin: part.origin.map((v) => v * times) as [number, number, number] } : {}) }));
const stop = (id: string, parts: readonly InventedPart[]) => stopOf(id, measureAircraft(readModel(modelFile(parts), skeletonFile(parts)), materialsOf(id)));
const stops: readonly Stop[] = [
  stop('plain', jet()),
  stop('two', [...jet({ wing: SECOND }), flash('flare01', 4.5, 0.62, 0.25)]),
  stop('tailless', jet({ tail: false })),
  stop('shared', jet({ intake: false, sameWings: true })),
  stop('small', grown(jet(), 0.6)),
  stop('large', grown([...jet(), box('box', CELL.vent, [-3, 0.7, -0.1], [-2, 1, 0.1])], 2.2)),
];
const [plain, , tailless, , small, large] = stops;
const pairs = stops.flatMap((from) => stops.filter((to) => to !== from).map((to) => [from.platform.id, to.platform.id, from, to] as const));
const kindOf = <K extends Layer['kind']>(project: Project, kind: K) => project.layers.filter((l): l is Extract<Layer, { kind: K }> => l.kind === kind);
const placesOf = (project: Project): readonly Place[] => [...kindOf(project, 'numbers')[0].places, ...kindOf(project, 'marks')[0].items[0].places];
const without = (stop: Stop, ...zones: string[]): Stop => ({ ...stop, platform: { ...stop.platform, zones: Object.fromEntries(Object.entries(stop.platform.zones).filter(([zone]) => !zones.includes(zone))) } });

describe('a skin on another aircraft', () => {
  it('AC-014-2 the project it gets stays as it was, and the new one is one of its own', () => {
    const before = fullSkin(plain);
    const copy = structuredClone(before);
    const { project } = travel(before, plain, large);
    expect(before).toEqual(copy);
    expect(project.id).not.toBe(before.id);
    expect(project.platform).toBe('large');
    expect(project.name).toBe(before.name);
    expect(project.variants).toBeUndefined();
  });

  it('AC-014-3 base, camouflage and weathering keep every setting, and what is in a zone stays in it, in proportion', () => {
    const before = fullSkin(plain);
    const { project } = travel(before, plain, large);
    for (const kind of ['base', 'camouflage', 'weathering'] as const) expect(kindOf(project, kind)).toEqual(kindOf(before, kind));
    expect(growthOf(plain.platform, large.platform)).toBeCloseTo(2.2, 0);
    for (const zone of zonesOf(plain.platform)) {
      const a = placeIn(plain.platform, zone, 'numbers');
      const b = placeIn(large.platform, zone, 'numbers');
      const was = kindOf(before, 'numbers')[0].places.find(({ id }) => id === zone)!;
      const is = kindOf(project, 'numbers')[0].places.find(({ id }) => id === zone)!;
      expect(is.size / b.size, zone).toBeCloseTo(was.size / a.size, 5);
      expect((is.x - b.x) / b.size, zone).toBeCloseTo((was.x - a.x) / a.size, 5);
      expect(is).toMatchObject({ name: zone, axis: was.axis, rotation: was.rotation, bothSides: was.bothSides });
    }
  });

  it.each(pairs)('AC-014-4 from %s to %s every mark lies on the skin', (_a, _b, from, to) => {
    const before = fullSkin(from);
    const { project } = travel(before, from, to);
    expect(placesOf(project)).toHaveLength(placesOf(before).length);
    expect(floating(to, project)).toEqual([]);
    /* It can be saved and opened again. */
    expect(projectFrom(JSON.parse(JSON.stringify(project)), to.platform)).toEqual(project);
  });

  it('AC-014-5 strokes are there and hidden, fills and shapes show, and it says so', () => {
    const before = fullSkin(plain);
    const { project, looks } = travel(before, plain, tailless);
    const [paths, rest, ...more] = kindOf(project, 'paint');
    const tools = ({ strokes }: PaintLayer) => new Set(strokes.map(({ tool }) => tool));
    expect(more).toEqual([]);
    expect(paths).toMatchObject({ hidden: true, opacity: 80, name: 'Mixed freehand' });
    expect(paths.strokes).toEqual(kindOf(before, 'paint')[0].strokes.filter(({ tool }) => tool !== 'fill' && tool !== 'shape'));
    expect(rest).toMatchObject({ id: 'mixed', name: 'Mixed', opacity: 80 });
    expect(rest.hidden).toBeFalsy();
    expect(tools(rest)).toEqual(new Set(['fill', 'shape']));
    expect(looks[0]).toBe('Your freehand paint is hidden, because it was made for another shape.');
    expect(looks.join(' ')).toContain('Left out, because this aircraft has no place for it: Elevators.');
  });

  it('AC-014-5 without room for one more layer, the whole one is hidden, and it says so', () => {
    const start = fullSkin(plain);
    const [mixed] = kindOf(start, 'paint');
    const before = { ...start, layers: [...Array.from({ length: MOST_PAINTS }, (_, i) => ({ ...mixed, id: `p${i}`, name: `Paint ${i}`, strokes: i ? [] : mixed.strokes })), ...start.layers.slice(1)] };
    const { project, looks } = travel(before, plain, large);
    expect(kindOf(project, 'paint')).toHaveLength(MOST_PAINTS);
    expect(kindOf(project, 'paint')[0].hidden).toBe(true);
    expect(looks).toContain('The shapes of “Paint 0” are hidden with it: there was no room for one more layer.');
  });

  it('what was merged is taken apart too, and what was hidden stays hidden without a word', () => {
    const start = fullSkin(plain);
    const [mixed, ...others] = start.layers as [PaintLayer, ...Layer[]];
    const merged: PaintLayer = { ...mixed, strokes: [{ tool: 'group', strength: 0.5, strokes: mixed.strokes }] };
    const { project } = travel({ ...start, layers: [merged, ...others] }, plain, large);
    const [paths, rest] = kindOf(project, 'paint');
    for (const { strokes } of [paths, rest]) expect(strokes).toMatchObject([{ tool: 'group', strength: 0.5 }]);
    const quiet = travel({ ...start, layers: [{ ...mixed, hidden: true }, ...others] }, plain, large);
    expect(kindOf(quiet.project, 'paint')).toMatchObject([{ id: 'mixed', hidden: true }]);
    expect(quiet.looks).toEqual([]);
  });

  it('shapes on the aircraft take the measures of the new one', () => {
    const shapes = ({ strokes }: PaintLayer) => Object.fromEntries(strokes.flatMap((s) => (s.tool === 'shape' ? [[`${s.shape} ${'count' in s ? s.count : ''}`.trim(), s] as const] : [])));
    const before = fullSkin(plain);
    const was = shapes(kindOf(before, 'paint')[0]);
    const is = shapes(kindOf(travel(before, plain, large).project, 'paint')[1]);
    expect(is['Wing tips']).toMatchObject({ tip: large.outline.wing!.extent[1][2], color: '#d3222a' });
    const [a, b] = [was['Band 1'], is['Band 1']] as { at: number; width: number }[];
    expect(b.at / a.at).toBeCloseTo(2.2, 0);
    expect(b.width / a.width).toBeCloseTo(2.2, 0);
    expect(is['Leading edges']).toMatchObject({ wings: large.outline.wing!.lead });
  });

  it.each(pairs)('AC-014-7 from %s to %s and back, marks in zones end where they were', (_a, _b, from, to) => {
    const before = fullSkin(from);
    const back = travel(travel(before, from, to).project, to, from).project;
    const zones = placesOf(before).filter(({ id }) => id in from.platform.zones);
    const after = placesOf(back).filter(({ id }) => id in from.platform.zones);
    zones.forEach((was, i) => {
      const is = after[i];
      expect(Math.hypot(is.x - was.x, is.y - was.y, is.z - was.z), was.name).toBeLessThan(0.01);
      expect(Math.abs(is.size - was.size), was.name).toBeLessThan(0.01);
    });
  });

  it('a zone that the new one does not have: it goes to another, and says which', () => {
    const { project, looks } = travel(fullSkin(plain), plain, without(large, 'Intake', 'Wing tops'));
    expect(looks.join(' ')).toMatch(/The number on the Intake is now on the .+, because this aircraft has no such place\./);
    expect(looks.join(' ')).toMatch(/“ACE” on the Wing tops is now on the .+, because this aircraft has no such place\./);
    expect(floating(large, project)).toEqual([]);
    const ids = kindOf(project, 'numbers')[0].places.map(({ id }) => id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('says what became less than half as large', () => {
    const before = fullSkin(large);
    expect(travel(before, large, small).looks.join(' ')).toMatch(/Less than half as large as before: .*The number on the Tail/);
    expect(travel(before, large, plain).project).toBeDefined();
  });

  it('gives the same when the skin is found somewhere else', async () => {
    const trip = { from: plain.platform, to: large.platform, was: plain.outline, is: large.outline };
    const before = fullSkin(plain);
    const far = await takeToAnother(before, trip, async (wishes) => wishes.map((wish) => large.land(wish)));
    const near = toAnother(before, trip, large.land);
    expect(placesOf(far.project)).toEqual(placesOf(near.project));
    expect(far.looks).toEqual(near.looks);
  });

  it('to one without a single zone, nothing breaks', () => {
    const bare: Platform = { ...large.platform, zones: { Nose: large.platform.zones['Nose'] } };
    const { project } = travel(fullSkin(plain), plain, { ...large, platform: bare });
    expect(floating(large, project)).toEqual([]);
  });
});
