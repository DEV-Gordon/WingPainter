import { PATTERNS } from '@wingpainter/engine';
import { describe, expect, it } from 'vitest';
import { toyPlatform } from '../../../packages/engine/test/support/toy';
import { applyScheme, choosePattern, colorsOf, editCamouflage, editUnderside, findLayer, flipHidden, moveLayer, originalColors, resetColors, seedOf, setColor, setSeed, wearsScheme, type Edit } from '../src/app/projects/edits';
import { fullProject } from '../src/app/projects/new-project';
import { SCHEMES } from '../src/app/projects/schemes';

const start = fullProject({ ...toyPlatform, zones: { Nose: ['side', 1, 0, 0.5, 0.4, 0.5] } });
const after = (...edits: Edit[]) => edits.reduce((project, edit) => edit(project), start);
const camouflage = (project = start) => findLayer(project, 'camouflage')!;
const underside = (project = start) => findLayer(project, 'base')!.underside;
const ids = (project = start) => project.layers.map((l) => l.id);
const scheme = (name: string) => SCHEMES.find((s) => s.name === name)!;

describe('AC-003-5 going back to a pattern finds it as it was', () => {
  it('its seed and its colours', () => {
    const changed = after(setSeed(77), setColor(1, '#123456'));
    const back = [choosePattern('Tiger'), setSeed(5), setColor(0, '#abcdef'), choosePattern('Woodland')].reduce((p, edit) => edit(p), changed);
    expect(camouflage(back)).toEqual({ ...camouflage(changed), seeds: { Woodland: 77, Tiger: 5 }, colors: { ...camouflage(changed).colors, Tiger: ['#abcdef', PATTERNS.Tiger.colors[1]] } });
  });
  it('choosing the one that is on gives another variation', () => {
    const seeds = new Set(Array.from({ length: 5 }, () => seedOf(camouflage(after(choosePattern('Woodland'))), 'Woodland')));
    expect(seeds.size).toBeGreaterThan(1);
  });
});

describe('schemes', () => {
  it('six Eastern and six Western', () => {
    for (const side of ['East', 'West']) expect(SCHEMES.filter((s) => s.side === side)).toHaveLength(6);
  });
  it.each(SCHEMES.map((s) => [s.name, s] as const))('%s sets camouflage and underside, and nothing else', (_, each) => {
    const project = after(editUnderside({ on: false, seed: 9 }), editCamouflage({ hidden: true, opacity: 20, area: 'Tail' }), applyScheme(each));
    expect(camouflage(project)).toMatchObject({ pattern: each.pattern, size: each.size, coversUnderside: each.coversUnderside, area: 'Whole aircraft', opacity: 100, hidden: false });
    expect(underside(project)).toEqual({ ...each.underside, seed: 9 });
    expect(wearsScheme(each, camouflage(project), underside(project))).toBe(true);
    expect(project.layers.filter((l) => l.kind !== 'camouflage' && l.kind !== 'base')).toEqual(start.layers.filter((l) => l.kind !== 'camouflage' && l.kind !== 'base'));
  });
  it('Reset gives the colours of the scheme, or those of the pattern', () => {
    const project = after(applyScheme(scheme('Desert')), setColor(0, '#000000'), resetColors);
    expect(colorsOf(camouflage(project), 'Blotches')).toEqual(scheme('Desert').colors);
    expect(originalColors(camouflage(choosePattern('Waves')(project)))).toEqual(PATTERNS.Waves.colors);
  });
});

describe('layers', () => {
  it('move, but never below the base', () => {
    expect(ids(after(moveLayer('camouflage', 0)))).toEqual(['camouflage', 'weathering', 'marks', 'numbers', 'base']);
    expect(ids(after(moveLayer('weathering', 3)))).toEqual(['marks', 'numbers', 'camouflage', 'weathering', 'base']);
    for (const edit of [moveLayer('camouflage', 4), moveLayer('weathering', -1), moveLayer('base', 0), moveLayer('nothing', 1)]) expect(after(edit)).toBe(start);
  });
  it('hide, except the base', () => {
    expect(camouflage(after(flipHidden('camouflage'))).hidden).toBe(true);
    expect(camouflage(after(flipHidden('camouflage'), flipHidden('camouflage'))).hidden).toBe(false);
    expect(after(flipHidden('base'))).toEqual(start);
  });
});
