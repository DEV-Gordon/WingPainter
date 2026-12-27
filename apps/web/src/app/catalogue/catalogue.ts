import type { Platform } from '@wingpainter/engine';
import { platformIdOf } from '../game/game-platform';

/** Every aircraft in scope, grouped by shape. */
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
  /** What the game calls the colour of its skin, and then its relief, ending in `*`. Empty if they are the ones of the model. */
  readonly textures: readonly string[];
}

/** `data/catalog.json`. The first screen downloads it, so it leaves out what follows from the rest. */
export interface WrittenCatalogue {
  readonly platforms: readonly (Omit<CatalogueEntry, 'category' | 'aircraft'> & {
    readonly category: string;
    readonly aircraft: readonly (Omit<CatalogueAircraft, 'operator' | 'model' | 'textures'> & Partial<CatalogueAircraft>)[];
  })[];
}

/** Puts back what was left out: no operator, a model with the name of the file, and textures with the name of the model. */
export const openCatalogue = ({ platforms }: WrittenCatalogue): CatalogueFile => ({
  platforms: platforms.map((entry) => ({
    ...entry,
    category: entry.category as Category,
    aircraft: entry.aircraft.map(({ operator = null, model, textures, ...aircraft }) => {
      const shape = model ?? aircraft.file;
      return { ...aircraft, operator, model: shape, textures: textures ?? [`${shape}_c*`, `${shape}_n*`] };
    }),
  })),
});

export type Category = 'fighter' | 'attacker' | 'bomber';
export type Order = 'name' | 'rank';

/** An aircraft of the list. */
export interface ListedAircraft extends CatalogueAircraft {
  readonly category: Category;
  /** What the catalogue calls all those of its family. */
  readonly entry: string;
  /** Id of the platform to paint it on, or null if it takes the user's game. */
  readonly paintedOn: string | null;
  /** What tells it apart from the others with its name: its country, and more if that is the same. */
  readonly whose: string;
}

export interface Filters {
  readonly search: string;
  readonly category: Category | '';
  readonly country: string;
  readonly rank: number;
  readonly order: Order;
}

export const NO_FILTERS: Filters = { search: '', category: '', country: '', rank: 0, order: 'name' };
export const RANKS = [5, 6, 7, 8, 9];
const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
export const roman = (rank: number) => ROMAN[rank];

export interface Within {
  /** Models of the installed game, or null if it is not known. */
  readonly installed: { has(model: string): boolean } | null;
  /** Platforms that were read once and are in this browser. */
  readonly kept: ReadonlySet<string>;
}

/** Every aircraft, with what can be painted. When the game is known, only the ones it has. */
export const listAircraft = (file: CatalogueFile, platforms: readonly Platform[], { installed, kept }: Within = { installed: null, kept: new Set() }): ListedAircraft[] => {
  const byFile = new Map(platforms.flatMap((platform) => platform.variants.map((variant) => [variant.file, platform.id] as const)));
  const whoseOf = ({ country, operator }: CatalogueAircraft) => country + (operator ? ` (${operator})` : '');
  const known = new Map<string, number>();
  const keyOf = (aircraft: CatalogueAircraft) => `${aircraft.name}, ${whoseOf(aircraft)}`;
  const all = file.platforms.flatMap(({ platform: entry, category, aircraft }) => aircraft.map((each) => ({ ...each, category, entry })));
  for (const each of all) known.set(keyOf(each), (known.get(keyOf(each)) ?? 0) + 1);
  return all
    .filter(({ model }) => !installed || installed.has(model))
    .map((aircraft) => {
      const own = platformIdOf(aircraft.model);
      return {
        ...aircraft,
        paintedOn: kept.has(own) || installed?.has(aircraft.model) ? own : (byFile.get(aircraft.file) ?? null),
        /* Those of an event are the same in everything but their file. */
        whose: whoseOf(aircraft) + (known.get(keyOf(aircraft))! > 1 ? `, ${aircraft.file}` : ''),
      };
    });
};

/** Small letters and digits only, Cyrillic too: "F/A-18C" and "fa18c" are the same. */
export const plain = (text: string) => text.toLowerCase().replace(/[^a-z0-9\u0400-\u04ff]/g, '');

export const findAircraft = (all: readonly ListedAircraft[], { search, category, country, rank, order }: Filters): ListedAircraft[] => {
  const key = plain(search);
  const byName = (a: ListedAircraft, b: ListedAircraft) => a.name.localeCompare(b.name, 'en', { numeric: true }) || a.whose.localeCompare(b.whose);
  return all
    .filter((a) => (!category || a.category === category) && (!country || a.country === country) && (!rank || a.rank === rank))
    .filter((a) => !key || plain(a.name).includes(key) || plain(a.file).includes(key))
    .sort(order === 'rank' ? (a, b) => b.rank - a.rank || byName(a, b) : byName);
};

export const countriesOf = (all: readonly ListedAircraft[]) => [...new Set(all.map(({ country }) => country))].sort();
