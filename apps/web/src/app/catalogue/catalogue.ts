import type { Platform, Variant } from '@wingpainter/engine';

/** `data/catalog.json`: every aircraft in scope, grouped by shape. */
export interface CatalogueFile {
  readonly platforms: readonly CatalogueEntry[];
}

export interface CatalogueEntry {
  readonly platform: string;
  readonly category: Category;
  readonly aircraft: readonly CatalogueAircraft[];
}

export interface CatalogueAircraft {
  readonly name: string;
  readonly country: string;
  readonly operator: string | null;
  readonly rank: number;
  readonly file: string;
}

export type Category = 'fighter' | 'attacker' | 'bomber';
export type AircraftState = 'Ready' | 'To test' | 'Planned';
export type Order = 'ready' | 'many' | 'name';

export interface ModelAircraft extends CatalogueAircraft {
  readonly state: AircraftState;
}

/** One shape of the catalogue, with what can be painted today. */
export interface Model {
  readonly name: string;
  readonly category: Category;
  readonly aircraft: readonly ModelAircraft[];
  /** Null while it is only planned. */
  readonly platform: Platform | null;
}

export interface Filters {
  readonly search: string;
  readonly category: Category | '';
  readonly country: string;
  readonly rank: number;
  readonly order: Order;
}

export const NO_FILTERS: Filters = { search: '', category: '', country: '', rank: 0, order: 'ready' };
export const RANKS = [6, 7, 8, 9];
const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
export const roman = (rank: number) => ROMAN[rank];

/** Nobody has looked at the others yet, so they never show as ready. */
const isReady = (variant: Variant) => variant.status === 'checked' || variant.status === 'in game';

export const buildModels = (file: CatalogueFile, platforms: readonly Platform[]): Model[] => {
  const byEntry = new Map(platforms.map((p) => [p.entry, p]));
  return file.platforms.map((entry) => {
    const platform = byEntry.get(entry.platform) ?? null;
    const variants = new Map(platform?.variants.map((v) => [v.file, v]));
    const stateOf = (file: string): AircraftState => {
      const variant = variants.get(file);
      return variant ? (isReady(variant) ? 'Ready' : 'To test') : 'Planned';
    };
    return { name: entry.platform, category: entry.category, platform, aircraft: entry.aircraft.map((a) => ({ ...a, state: stateOf(a.file) })) };
  });
};

/** Small letters and digits only, Cyrillic too: "F/A-18C" and "fa18c" are the same. */
const plain = (text: string) => text.toLowerCase().replace(/[^a-z0-9\u0400-\u04ff]/g, '');

export const fits = (aircraft: CatalogueAircraft, filters: Filters) =>
  (!filters.country || aircraft.country === filters.country) && (!filters.rank || aircraft.rank === filters.rank);

export interface Found {
  readonly model: Model;
  /** The aircraft of the model that match. */
  readonly matches: readonly ModelAircraft[];
}

export const findModels = (models: readonly Model[], filters: Filters): Found[] => {
  const key = plain(filters.search);
  const found = models
    .filter((model) => !filters.category || model.category === filters.category)
    .map((model) => {
      const whole = !key || plain(model.name).includes(key);
      const matches = model.aircraft.filter((a) => fits(a, filters) && (whole || plain(a.name).includes(key) || plain(a.file).includes(key)));
      return { model, matches };
    })
    .filter(({ matches }) => matches.length);
  const top = (f: Found) => Math.max(...f.matches.map((a) => a.rank));
  const byName = (a: Found, b: Found) => a.model.name.localeCompare(b.model.name);
  const orders: Record<Order, (a: Found, b: Found) => number> = {
    ready: (a, b) => Number(!!b.model.platform) - Number(!!a.model.platform) || top(b) - top(a) || byName(a, b),
    many: (a, b) => b.matches.length - a.matches.length || byName(a, b),
    name: byName,
  };
  return found.sort(orders[filters.order]);
};

const unique = <T>(list: readonly T[]) => [...new Set(list)];
export const countriesOf = (models: readonly Pick<Model, 'aircraft'>[]) => unique(models.flatMap((m) => m.aircraft.map((a) => a.country)));

/** "10 aircraft, ranks VI to VIII" */
export const summaryOf = ({ aircraft }: Model) => {
  const ranks = aircraft.map((a) => a.rank);
  const low = Math.min(...ranks);
  const high = Math.max(...ranks);
  return `${aircraft.length} aircraft, ${low === high ? `rank ${roman(low)}` : `ranks ${roman(low)} to ${roman(high)}`}`;
};

export const stateOf = ({ aircraft, platform }: Model) => {
  if (!platform) return 'Planned';
  const ready = aircraft.filter((a) => a.state === 'Ready').length;
  const planned = aircraft.filter((a) => a.state === 'Planned').length;
  if (ready === aircraft.length) return 'Ready';
  return [`${ready} ready`, `${aircraft.length - ready - planned} to test`, ...(planned ? [`${planned} planned`] : [])].join(', ');
};
