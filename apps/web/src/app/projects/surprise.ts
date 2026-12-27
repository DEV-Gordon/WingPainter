import { PATTERN_NAMES, PATTERNS, type CamouflageLayer, type PatternName } from '@wingpainter/engine';
import { colorsOf, editUnderside, findLayer, MAX_SEED, type Edit } from './edits';

export interface Palette {
  /** From the one that covers most to the one that covers least. A pattern takes as many as it has. */
  readonly colors: readonly [string, string, string, string];
  readonly under: string;
}

/** Colours that go well together, chosen by eye. Any two of a palette can be told apart. */
export const PALETTES: readonly Palette[] = [
  /* Woods and fields */
  { colors: ['#8f8a5c', '#4c5b3a', '#5f4632', '#22241e'], under: '#a9b8bb' },
  { colors: ['#6f7f58', '#3c4a34', '#a39469', '#2a231c'], under: '#9fb2b8' },
  { colors: ['#a7a878', '#61734a', '#7a5a3c', '#33382a'], under: '#b7c4c4' },
  { colors: ['#58653f', '#a08a58', '#33402c', '#6e4a2e'], under: '#a3b3b1' },
  /* Sand and rock */
  { colors: ['#d0b683', '#9b7648', '#6d6a48', '#4a3526'], under: '#a9c3cf' },
  { colors: ['#c9a878', '#8a5a3c', '#e0cfa6', '#55402f'], under: '#b4cad2' },
  { colors: ['#d8c39a', '#8c8a62', '#b0784a', '#5a4a38'], under: '#9fbecb' },
  { colors: ['#b98f63', '#6b4a35', '#d9bf93', '#3b3a30'], under: '#b9c9cb' },
  /* Sea and sky */
  { colors: ['#8fb0c0', '#4f7488', '#c3d3d8', '#2c4657'], under: '#cbd8dc' },
  { colors: ['#6d93a8', '#36556b', '#a9c4cd', '#1f3140'], under: '#bfd0d6' },
  { colors: ['#7fa3a0', '#3f6464', '#b9cdc6', '#22393c'], under: '#c5d4d2' },
  { colors: ['#5c7f9c', '#b4c6d0', '#2f4a66', '#8a9ba6'], under: '#c6d3da' },
  /* Greys */
  { colors: ['#a8b0b3', '#6d777c', '#d0d5d5', '#3f484d'], under: '#c3cbcd' },
  { colors: ['#7c868b', '#4b555b', '#aab3b5', '#282f34'], under: '#b3bdc0' },
  { colors: ['#8d9296', '#58606a', '#b9b6ac', '#33373f'], under: '#bfc4c6' },
  /* Snow */
  { colors: ['#e4e7e4', '#8f9c9f', '#565f61', '#b9c4c6'], under: '#b4c5cc' },
  { colors: ['#dfe3dd', '#6f7d66', '#a9b3a4', '#3c4539'], under: '#b9c8cd' },
  /* Dusk and night */
  { colors: ['#4a5560', '#232a33', '#75838e', '#a9b3b6'], under: '#5f6c77' },
  { colors: ['#3f4c46', '#1d2523', '#66756c', '#8f8a70'], under: '#59665f' },
  /* To be seen */
  { colors: ['#c8553d', '#2e3238', '#e8dcc4', '#7d2f27'], under: '#d9d5cb' },
  { colors: ['#e0a83a', '#2f3b45', '#f0e2bd', '#8a5a22'], under: '#d5d8d6' },
  { colors: ['#3f7d78', '#e6d9b8', '#1f3d42', '#c9763f'], under: '#d2dcd9' },
  { colors: ['#7a4a5e', '#d8c4b6', '#3a2733', '#a97f86'], under: '#cfc9ca' },
];

/** One colour is no surprise. */
const SURPRISES: readonly PatternName[] = PATTERN_NAMES.filter((name) => PATTERNS[name].colors.length > 1);
const [SMALLEST, LARGEST, STEP] = [70, 160, 5];

/** Another camouflage: never with the pattern or the colours of the one before. Where it goes, how it shows and the rest of the skin stay. */
export const surprise =
  (random: () => number = Math.random): Edit =>
  (project) => {
    const before = findLayer(project, 'camouflage');
    if (!before) return project;
    const one = <T>(all: readonly T[]): T => all[Math.floor(random() * all.length)];
    const worn = new Set(colorsOf(before, before.pattern));
    const pattern = one(SURPRISES.filter((name) => name !== before.pattern));
    const { colors, under } = one(PALETTES.filter(({ colors: [first, second] }) => !(worn.has(first) && worn.has(second))));
    const after: { -readonly [Key in keyof CamouflageLayer]: CamouflageLayer[Key] } = {
      ...before,
      pattern,
      seeds: { ...before.seeds, [pattern]: 1 + Math.floor(random() * MAX_SEED) },
      colors: { ...before.colors, [pattern]: colors.slice(0, PATTERNS[pattern].colors.length) },
      size: SMALLEST + STEP * Math.floor(random() * ((LARGEST - SMALLEST) / STEP + 1)),
      hidden: false,
    };
    /* The name of the skin would say the scheme of before. */
    delete after.scheme;
    return editUnderside({ color: under })({ ...project, layers: project.layers.map((layer) => (layer === before ? after : layer)) });
  };
