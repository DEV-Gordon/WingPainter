import type { Layer, Project } from '@wingpainter/engine';
import { describe, expect, it } from 'vitest';
import { toyPlatform } from '../../../packages/engine/test/support/toy';
import { applyScheme, colorsOf, dropLayer, editCamouflage, editUnderside, findLayer, leaveUnderside, mainLayer, onlyWith, pasteColors, setSeed, withColors, withPart } from '../src/app/projects/edits';
import { addLayer, fullProject, newProject, SINGLES } from '../src/app/projects/new-project';
import { addPaint } from '../src/app/projects/paint-edits';
import { SCHEMES } from '../src/app/projects/schemes';
import { wearSkin } from '../src/app/projects/worn-edits';

const platform = { ...toyPlatform, zones: { Nose: ['side', 1, 0, 0.5, 0.4, 0.5] as const } };
const fresh = newProject(platform);
const kinds = ({ layers }: Project) => layers.map((l) => l.kind);
const camouflage = (project: Project) => findLayer(project, 'camouflage')!;

describe('AC-023-1 a new skin', () => {
  it('has only its base', () => {
    expect(kinds(fresh)).toEqual(['base']);
    expect(mainLayer(fresh)).toBe('base');
    expect(mainLayer(fullProject(platform))).toBe('camouflage');
  });
});

describe('AC-023-2 layers come and go', () => {
  it('each one goes to its usual place, whatever the order they are added in', () => {
    const usual: Layer['kind'][] = ['weathering', 'marks', 'numbers', 'paint', 'camouflage', 'skin', 'base'];
    const all = [...SINGLES.map((kind) => addLayer(platform, kind)), addPaint('p', 'base'), wearSkin('Mine', 'one')];
    for (const order of [all, [...all].reverse(), [all[4], all[2], all[5], all[0], all[3], all[1]]]) expect(kinds(order.reduce((project, edit) => edit(project), fresh))).toEqual(usual);
  });
  it('there is one of each, and it begins as in a whole skin', () => {
    for (const kind of SINGLES) {
      const added = addLayer(platform, kind)(fresh);
      expect(findLayer(added, kind)).toEqual(findLayer(fullProject(platform), kind));
      expect(addLayer(platform, kind)(added)).toBe(added);
    }
  });
  it('any of them can be deleted but the base', () => {
    const full = fullProject(platform);
    for (const { id, kind } of full.layers.slice(0, -1)) expect(kinds(dropLayer(id)(full))).not.toContain(kind);
    expect(dropLayer('base')(full)).toBe(full);
    expect(dropLayer('other')(full)).toBe(full);
  });
  it('what changes a layer that is not there changes nothing', () => {
    expect(setSeed(5)(fresh)).toBe(fresh);
    expect(editCamouflage({ size: 90 })(fresh)).toBe(fresh);
  });
});

describe('AC-023-4 a skin of the game and a camouflage', () => {
  it('show both, in either order', () => {
    expect(camouflage(addLayer(platform, 'camouflage')(wearSkin('Mine', 'one')(fresh))).opacity).toBe(50);
    expect(camouflage(wearSkin('Mine', 'one')(fullProject(platform))).opacity).toBe(50);
  });
  it('what the user chose stays', () => {
    const light = editCamouflage({ opacity: 30 })(fullProject(platform));
    expect(camouflage(wearSkin('Mine', 'one')(light)).opacity).toBe(30);
    const strong = editCamouflage({ opacity: 90 })(wearSkin('Mine', 'one')(fullProject(platform)));
    expect(camouflage(wearSkin('Other', 'two')(strong)).opacity).toBe(90);
    const wings = editCamouflage({ area: 'Wings', opacity: 40 })(strong);
    expect(camouflage(applyScheme(SCHEMES[1])(wings))).toMatchObject({ area: 'Wings', opacity: 40, scheme: SCHEMES[1].name });
    expect(camouflage(applyScheme(SCHEMES[1])(editCamouflage({ opacity: 40 })(fullProject(platform)))).opacity).toBe(100);
  });
});

describe('AC-023-17 the underside over a skin of the game', () => {
  const base = (project: Project) => findLayer(project, 'base')!;
  const over = wearSkin('Mine', 'one')(fullProject(platform));
  const other = SCHEMES.find((s) => s.underside.edge !== base(over).underside.edge)!;
  it('a scheme does not move its edge, and without that skin it does', () => {
    const set = leaveUnderside(true)(editUnderside({ edge: 'Zigzag', height: 61 })(over));
    expect(base(applyScheme(other)(set)).underside).toEqual({ ...base(set).underside, color: other.underside.color });
    const covers = leaveUnderside(false)(set);
    expect(camouflage(applyScheme(other)(covers)).coversUnderside).toBe(true);
    expect(base(applyScheme(other)(fullProject(platform))).underside.edge).toBe(other.underside.edge);
  });
  it('leaving it free works also if the base had no underside', () => {
    const none = editCamouflage({ coversUnderside: true })(editUnderside({ on: false })(over));
    const free = leaveUnderside(true)(none);
    expect([base(free).underside.on, camouflage(free).coversUnderside]).toEqual([true, false]);
  });
});

describe('AC-023-18 the parts that a paint goes on', () => {
  it('any of them, and at least one', () => {
    expect(withPart('Whole aircraft', 'Fuselage', false)).toEqual(['Wings', 'Tail']);
    expect(withPart(['Wings', 'Tail'], 'Wings', false)).toBe('Tail');
    expect(withPart('Tail', 'Tail', false)).toBe('Tail');
    expect(withPart('Tail', 'Wings', true)).toEqual(['Wings', 'Tail']);
    expect(withPart(['Wings', 'Tail'], 'Fuselage', true)).toBe('Whole aircraft');
  });
});

describe('AC-023-25 colours of another camouflage', () => {
  it('go as far as they reach, and the pattern keeps the rest', () => {
    expect(withColors(['#1', '#2', '#3'], ['#a', '#b'])).toEqual(['#a', '#b', '#3']);
    expect(withColors(['#1'], ['#a', '#b'])).toEqual(['#a']);
    const before = fullProject(platform);
    const [first, second] = colorsOf(camouflage(pasteColors(['#010203'])(before)), camouflage(before).pattern);
    expect([first, second]).toEqual(['#010203', colorsOf(camouflage(before), camouflage(before).pattern)[1]]);
  });
});

describe('AC-023-6 only one layer', () => {
  it('is on the bare base, also if it was hidden, and the skin is as it was', () => {
    const full = editCamouflage({ hidden: true })(fullProject(platform));
    const before = structuredClone(full);
    expect(onlyWith(full, 'camouflage').layers).toMatchObject([{ kind: 'camouflage', hidden: false }, { kind: 'base' }]);
    expect(kinds(onlyWith(full, 'base'))).toEqual(['base']);
    expect(full).toEqual(before);
  });
});
