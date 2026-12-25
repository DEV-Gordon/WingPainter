import type { Platform, Variant } from '@wingpainter/engine';
import { platformIdOf } from '../game/game-platform';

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
  /** Its shape in the game. Several aircraft can have the same. */
  readonly model: string;
  /** What the game calls its textures, ending in `*`: the colour of the skin first. Empty if it is the one of the model. */
  readonly textures: readonly string[];
}

export type Category = 'fighter' | 'attacker' | 'bomber';
/** Empty when it takes the user's game to paint it. */
export type AircraftState = 'Ready' | 'To test' | '';
export type Order = 'ready' | 'many' | 'name';

export interface ModelAircraft extends CatalogueAircraft {
  readonly state: AircraftState;
  /** Id of the platform to paint it on, or null if there is none yet. */
  readonly paintedOn: string | null;
}

/** One shape of the catalogue, with what can be painted today. */
export interface Model {
  readonly name: string;
  readonly category: Category;
  readonly aircraft: readonly ModelAircraft[];
  /** A map of this copy of the app, made before it could read the game. The site has none. */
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

export interface Within {
  /** Models of the installed game, or null if it is not known. */
  readonly installed: { has(model: string): boolean } | null;
  /** Platforms that were read once and are in this browser. */
  readonly kept: ReadonlySet<string>;
}

/** The catalogue with what can be painted. When the game is known, only the aircraft it has. */
export const buildModels = (file: CatalogueFile, platforms: readonly Platform[], { installed, kept }: Within = { installed: null, kept: new Set() }): Model[] => {
  const byEntry = new Map(platforms.map((p) => [p.entry, p]));
  const models = file.platforms.map((entry): Model => {
    const platform = byEntry.get(entry.platform) ?? null;
    const variants = new Map(platform?.variants.map((v) => [v.file, v]));
    const paint = (aircraft: CatalogueAircraft): ModelAircraft => {
      const own = platformIdOf(aircraft.model);
      if (kept.has(own) || installed?.has(aircraft.model)) return { ...aircraft, state: 'Ready', paintedOn: own };
      const variant = variants.get(aircraft.file);
      return variant && platform ? { ...aircraft, state: isReady(variant) ? 'Ready' : 'To test', paintedOn: platform.id } : { ...aircraft, state: '', paintedOn: null };
    };
    return { name: entry.platform, category: entry.category, platform, aircraft: entry.aircraft.filter(({ model }) => !installed || installed.has(model)).map(paint) };
  });
  return models.filter(({ aircraft }) => aircraft.length);
};

export const canPaint = ({ aircraft }: Model) => aircraft.some(({ paintedOn }) => paintedOn);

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
    ready: (a, b) => Number(canPaint(b.model)) - Number(canPaint(a.model)) || top(b) - top(a) || byName(a, b),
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

export const stateOf = ({ aircraft }: Model) => {
  const count = (state: AircraftState) => aircraft.filter((a) => a.state === state).length;
  const ready = count('Ready');
  if (ready === aircraft.length) return 'Ready';
  return [...(ready ? [`${ready} ready`] : []), ...(count('To test') ? [`${count('To test')} to test`] : [])].join(', ');
};
