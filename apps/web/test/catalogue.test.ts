import { describe, expect, it } from 'vitest';
import catalog from '../../../data/catalog.json';
import schemes from '../../../data/schemes.json';
import { toyPlatform } from '../../../packages/engine/test/support/toy';
import { countriesOf, findAircraft, listAircraft, NO_FILTERS, openCatalogue, RANKS, type CatalogueFile, type Filters } from '../src/app/catalogue/catalogue';
import { fullProject } from '../src/app/projects/new-project';

const file = openCatalogue(catalog);
const variant = toyPlatform.variants[0];
const platform = { ...toyPlatform, variants: [{ ...variant, file: 'fa_18a' }, { ...variant, file: 'fa_18c_late' }] };
const all = listAircraft(file, [platform]);
const files = (filters: Partial<Filters>) => findAircraft(all, { ...NO_FILTERS, ...filters }).map((a) => a.file).sort();
const inFile = (test: (a: CatalogueFile['platforms'][number]['aircraft'][number]) => boolean) => file.platforms.flatMap((p) => p.aircraft.filter(test).map((a) => a.file)).sort();

describe('AC-002-7 AC-019-5 the list matches the catalogue', () => {
  it('without filters, each aircraft once', () => {
    expect(files({})).toHaveLength(537);
    expect(new Set(files({})).size).toBe(537);
  });
  it('USA and rank VIII', () => {
    const wanted = inFile((a) => a.country === 'USA' && a.rank === 8);
    expect(wanted.length).toBeGreaterThan(5);
    expect(files({ country: 'USA', rank: 8 })).toEqual(wanted);
  });
  it.each(['fa18c', 'F/A-18C', 'fa 18 c'])('search "%s"', (search) => {
    expect(files({ search })).toEqual(inFile((a) => /fa18c/.test((a.name + '|' + a.file).toLowerCase().replace(/[^a-z0-9|]/g, ''))));
    expect(files({ search })).toContain('fa_18c_late');
  });
  it('category, and all of them together', () => {
    const bombers = file.platforms.filter((p) => p.category === 'bomber').flatMap((p) => p.aircraft.map((a) => a.file));
    expect(files({ category: 'bomber' })).toEqual(bombers.sort());
    expect(files({ category: 'bomber', search: 'fa18c' })).toEqual([]);
  });
});

it('what the catalogue leaves out is put back', () => {
  const one = (name: string) => file.platforms.flatMap((p) => p.aircraft).find((a) => a.file === name);
  expect(one('fa_18a')).toEqual({ name: 'F/A-18A', country: 'USA', operator: null, rank: 8, file: 'fa_18a', model: 'fa_18a', textures: ['fa_18a_c*', 'fa_18a_n*'] });
  expect(one('mig-15bis_nr23_hungary')).toMatchObject({ operator: 'Hungary', model: 'mig_15bis_nr23' });
  expect(one('ariete')!.textures).toEqual(['sagittario_2_c*', 'sagittario_2_n*']);
});

describe('AC-019-5 each row', () => {
  const named = (order: Filters['order']) => findAircraft(all, { ...NO_FILTERS, order });
  it('says what tells it apart from the others with its name', () => {
    expect(new Set(all.map(({ name, whose }) => `${name}, ${whose}`)).size).toBe(537);
    expect(all.find((a) => a.file === 'f_4e_event')!.whose).toBe('USA, f_4e_event');
    expect(countriesOf(all)).toContain('Israel');
  });
  it('orders: by name, with its numbers as numbers, or by rank', () => {
    const names = named('name').map(({ name }) => name);
    expect(names.indexOf('F-5A')).toBeLessThan(names.indexOf('F-14A Early'));
    const ranks = named('rank').map(({ rank }) => rank);
    expect(ranks).toEqual([...ranks].sort((a, b) => b - a));
  });
});

describe('AC-012-2 with the game, only what it has', () => {
  it('only its aircraft of the catalogue, each on its own platform', () => {
    const found = listAircraft(file, [platform], { installed: new Set(['fa_18a', 'fa_18c_late', 'spitfire_ix']), kept: new Set<string>() });
    expect(found.map(({ file, paintedOn }) => [file, paintedOn])).toEqual([['fa_18a', 'fa-18a'], ['fa_18c_late', 'fa-18c-late']]);
  });
  it('AC-033-1 every rank of the catalogue is V or more, and each one can be filtered', () => {
    expect([...new Set(all.map((a) => a.rank))].sort()).toEqual(RANKS);
    expect(files({ rank: 5 })).toEqual(inFile((a) => a.rank === 5));
    expect(files({ rank: 5 })).toHaveLength(132);
  });
  it('without the game, what was read before can be painted, and the rest is still listed', () => {
    const some = listAircraft(file, [], { installed: null, kept: new Set(['su-25']) });
    expect(some).toHaveLength(537);
    expect(some.filter((a) => a.paintedOn).map((a) => a.file)).toEqual(['su_25']);
  });
});

it('a new skin takes the scheme of its platform', () => {
  for (const scheme of schemes) {
    const start = { ...toyPlatform.start, scheme: scheme.name };
    const project = fullProject({ ...toyPlatform, side: scheme.side as 'East', start, zones: { Nose: ['side', 1, 0, 0.5, 0.4, 0.5] } });
    const camouflage = project.layers.find((l) => l.kind === 'camouflage')!;
    expect(camouflage).toMatchObject({ pattern: scheme.pattern, size: scheme.size, colors: { [scheme.pattern]: scheme.colors } });
    expect(project.layers.map((l) => l.kind)).toEqual(['weathering', 'marks', 'numbers', 'camouflage', 'base']);
  }
});
