import type { Platform, Side } from '@wingpainter/engine';
import type { CatalogueAircraft, CatalogueEntry } from '../catalogue/catalogue';
import type { ReadAircraft, Sizes } from './game-reader';

/** Each model of the game is one platform. The ones of before had these names already, so their projects open the same. */
export const platformIdOf = (model: string) => model.replaceAll('_', '-');

const EAST = new Set(['USSR', 'China']);
const KINDS = { fighter: 'Fighter', attacker: 'Attack aircraft', bomber: 'Bomber' } as const;
const START: Readonly<Record<Side, Platform['start']>> = {
  East: { scheme: 'Tactical', text: '07', face: 'Condensed', outline: 50, ink: '#f4f4f0', edge: '#1e2224' },
  West: { scheme: 'Ghost grey', text: '105', face: 'Slim', outline: 0, ink: '#5b6469', edge: '#1e2224' },
};

const plain = (texture: string) => texture.replace(/\*$/, '');

/** The names that the `.blk` replaces. The game swaps the main one of some models: the catalogue knows which it wears. */
export const texturesOf = (aircraft: CatalogueAircraft, found: readonly string[]): string[] => {
  const main = aircraft.textures[0];
  return !main || found.includes(main) ? [...found] : [main, ...found.slice(1)];
};

/** The platform of a model, for all the aircraft that wear it. */
export const platformOf = (entry: CatalogueEntry, model: string, { measures, textures, relief }: ReadAircraft): Platform => {
  const all = entry.aircraft.filter((aircraft) => aircraft.model === model);
  const [first] = all;
  const side: Side = EAST.has(first.country) ? 'East' : 'West';
  const kind = KINDS[entry.category];
  const { doubts, ...rest } = measures;
  return {
    ...rest,
    id: platformIdOf(model),
    entry: entry.platform,
    name: first.name,
    about: `${first.country}, ${kind.toLowerCase()}`,
    kind,
    side,
    start: START[side],
    variants: all.map((aircraft) => ({
      id: platformIdOf(aircraft.file),
      name: aircraft.name,
      file: aircraft.file,
      country: aircraft.country,
      rank: aircraft.rank,
      /* The map comes from the game itself. If something had to be assumed, the user should look at it. */
      status: doubts.length ? 'mapped' : 'checked',
      normal: plain(aircraft.textures.find((name) => /_n\*?$/.test(name)) ?? relief) || null,
      textures: texturesOf(aircraft, textures).map((from, n) => ({ map: n ? `sheet-${n + 1}` : 'sheet', from })),
    })),
  };
};

/** The same platform with the size of its textures. What is not in the list stays as it was. */
export const withSizes = (platform: Platform, sizes: Sizes): Platform => {
  let changed = false;
  const variants = platform.variants.map((variant) => ({
    ...variant,
    textures: variant.textures.map((texture) => {
      const size = sizes.get(texture.from.toLowerCase());
      if (!size || size === texture.size) return texture;
      changed = true;
      return { ...texture, size };
    }),
  }));
  return changed ? { ...platform, variants } : platform;
};
