import { describe, expect, it } from 'vitest';
import catalog from '../../../data/catalog.json';
import schemes from '../../../data/schemes.json';
import { toyPlatform } from '../../../packages/engine/test/support/toy';
import { buildModels, countriesOf, findModels, NO_FILTERS, stateOf, summaryOf, type CatalogueFile, type Filters } from '../src/app/catalogue/catalogue';
import { newProject } from '../src/app/projects/new-project';

const file = catalog as CatalogueFile;
const hornet = file.platforms.find((p) => p.aircraft.some((a) => a.file === 'fa_18c_late'))!;
const variant = toyPlatform.variants[0];
const platform = {
  ...toyPlatform,
  entry: hornet.platform,
  variants: [
    { ...variant, file: 'fa_18a', status: 'in game' as const },
    { ...variant, file: 'fa_18c_late', status: 'checked' as const },
    { ...variant, file: 'fa_18c_early', status: 'mapped' as const },
  ],
};
const models = buildModels(file, [platform]);
const files = (filters: Partial<Filters>) => findModels(models, { ...NO_FILTERS, ...filters }).flatMap((f) => f.matches.map((a) => a.file)).sort();
const inFile = (test: (a: CatalogueFile['platforms'][number]['aircraft'][number]) => boolean) => file.platforms.flatMap((p) => p.aircraft.filter(test).map((a) => a.file)).sort();

describe('AC-002-7 the list matches the catalogue', () => {
  it('without filters, all of it', () => {
    expect(models).toHaveLength(159);
    expect(files({})).toHaveLength(405);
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

describe('each row', () => {
  const row = models.find((m) => m.platform)!;
  it('tells ready, to test and planned apart', () => {
    expect(stateOf(row)).toBe('2 ready, 1 to test, 7 planned');
    expect(stateOf(models.find((m) => !m.platform)!)).toBe('Planned');
    expect(summaryOf(row)).toBe('10 aircraft, rank VIII');
    expect(countriesOf([row])).toContain('USA');
  });
  it('orders: ready first, most aircraft, name', () => {
    const names = (order: Filters['order']) => findModels(models, { ...NO_FILTERS, order }).map((f) => f.model);
    expect(names('ready')[0]).toBe(row);
    expect(names('many')[0].aircraft).toHaveLength(Math.max(...models.map((m) => m.aircraft.length)));
    expect(names('name').map((m) => m.name)).toEqual(models.map((m) => m.name).sort((a, b) => a.localeCompare(b)));
  });
});

it('a new skin takes the scheme of its platform', () => {
  for (const scheme of schemes) {
    const start = { ...toyPlatform.start, scheme: scheme.name };
    const project = newProject({ ...toyPlatform, side: scheme.side as 'East', start, zones: { Nose: ['side', 1, 0, 0.5, 0.4, 0.5] } });
    const camouflage = project.layers.find((l) => l.kind === 'camouflage')!;
    expect(camouflage).toMatchObject({ pattern: scheme.pattern, size: scheme.size, colors: { [scheme.pattern]: scheme.colors } });
    expect(project.layers.map((l) => l.kind)).toEqual(['weathering', 'marks', 'numbers', 'camouflage', 'base']);
  }
});
