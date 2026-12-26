import { defaultSeed, PARTS, partsOf, PATTERNS, type Areas, type BaseLayer, type CamouflageLayer, type Layer, type PartName, type PatternName, type Project, type Underside, type WeatheringLayer } from '@wingpainter/engine';
import { SCHEMES, type Scheme } from './schemes';

/* Changes to a project. Each one gives a new project and leaves the old one as it was. */

export type Edit = (project: Project) => Project;
type LayerOf<K extends Layer['kind']> = Extract<Layer, { kind: K }>;

export const MAX_SEED = 99999;
export const randomSeed = () => 1 + Math.floor(Math.random() * 9998);

export const findLayer = <K extends Layer['kind']>(project: Project, kind: K): LayerOf<K> | null => project.layers.find((l): l is LayerOf<K> => l.kind === kind) ?? null;

const editKind =
  <K extends 'base' | 'camouflage' | 'weathering'>(kind: K, change: (layer: LayerOf<K>) => Partial<LayerOf<K>>): Edit =>
  (project) => (findLayer(project, kind) ? { ...project, layers: project.layers.map((l) => (l.kind === kind ? { ...l, ...change(l as LayerOf<K>) } : l)) } : project);

export const editBase = (change: Partial<BaseLayer>): Edit => editKind('base', () => change);
export const editUnderside = (change: Partial<Underside>): Edit => editKind('base', ({ underside }) => ({ underside: { ...underside, ...change } }));
export const editCamouflage = (change: Partial<CamouflageLayer>): Edit => editKind('camouflage', () => change);

/** Whether the camouflage stops where the underside begins. Over a skin of the game nothing else of the base shows. */
export const leaveUnderside =
  (free: boolean): Edit =>
  (project) =>
    (free ? editUnderside({ on: true }) : (same: Project) => same)(editCamouflage({ coversUnderside: !free })(project));

/** An area with a part more, or without it. There is always one, at least. */
export const withPart = (area: Areas, part: PartName, on: boolean): Areas => {
  const before = partsOf(area);
  const parts = PARTS.filter((name) => (name === part ? on : before.includes(name)));
  return !parts.length ? area : parts.length === PARTS.length ? 'Whole aircraft' : parts.length === 1 ? parts[0] : parts;
};

export const editWeathering = (change: Partial<WeatheringLayer>): Edit => editKind('weathering', () => change);

export const setOpacity =
  (id: string, opacity: number): Edit =>
  (project) => ({ ...project, layers: project.layers.map((l) => (l.id === id ? { ...l, opacity } : l)) });

/** The base always shows. */
export const flipHidden =
  (id: string): Edit =>
  (project) => ({ ...project, layers: project.layers.map((l) => (l.id === id && l.kind !== 'base' ? { ...l, hidden: !l.hidden } : l)) });

/** Takes a layer away. The base always stays. */
export const dropLayer =
  (id: string): Edit =>
  (project) => (project.layers.some((l) => l.id === id && l.kind !== 'base') ? { ...project, layers: project.layers.filter((l) => l.id !== id) } : project);

/** The one whose settings show first. */
export const mainLayer = (project: Project): string => (findLayer(project, 'camouflage') ?? project.layers.at(-1)!).id;

/** A skin with one layer on the bare base, only to look at it. */
export const onlyWith = (project: Project, id: string): Project => ({
  ...project,
  layers: project.layers.filter((l) => l.id === id || l.kind === 'base').map((l) => (l.hidden ? { ...l, hidden: false } : l)),
});

/** They stay at the bottom: the base, and the skin that the project starts from. */
export const isFixed = ({ kind }: Layer): boolean => kind === 'base' || kind === 'skin';
export const fixedIn = ({ layers }: Project): number => layers.filter(isFixed).length;

/** Puts a layer where another one is. Those at the bottom never move, and nothing goes below them. */
export const moveLayer =
  (id: string, to: number): Edit =>
  (project) => {
    const layer = project.layers.find((l) => l.id === id);
    if (!layer || isFixed(layer) || to < 0 || to >= project.layers.length - fixedIn(project)) return project;
    return { ...project, layers: project.layers.filter((l) => l !== layer).toSpliced(to, 0, layer) };
  };

/* ---- Camouflage ---- */

export const seedOf = (layer: CamouflageLayer, pattern: PatternName) => layer.seeds[pattern] ?? defaultSeed(pattern);
export const colorsOf = (layer: CamouflageLayer, pattern: PatternName) => layer.colors[pattern] ?? PATTERNS[pattern].colors;

export const setSeed = (seed: number): Edit => editKind('camouflage', ({ pattern, seeds }) => ({ seeds: { ...seeds, [pattern]: seed } }));

/** The first time gives a random variation, and so does choosing it again. Going back to one finds it as it was. */
export const choosePattern = (name: PatternName): Edit =>
  editKind('camouflage', ({ pattern, seeds }) => ({ pattern: name, seeds: name !== pattern && name in seeds ? seeds : { ...seeds, [name]: randomSeed() } }));

export const setColor = (index: number, color: string): Edit =>
  editKind('camouflage', (layer) => ({ colors: { ...layer.colors, [layer.pattern]: colorsOf(layer, layer.pattern).with(index, color) } }));

/** Those of another camouflage, as far as they go: a pattern with more colours keeps the rest. */
export const withColors = (own: readonly string[], others: readonly string[]): readonly string[] => own.map((color, i) => others[i] ?? color);
export const pasteColors = (others: readonly string[]): Edit =>
  editKind('camouflage', (layer) => ({ colors: { ...layer.colors, [layer.pattern]: withColors(colorsOf(layer, layer.pattern), others) } }));

/** The size of the last scheme if it has this pattern. */
export const originalSize = ({ scheme, pattern }: CamouflageLayer): number => SCHEMES.find((s) => s.name === scheme && s.pattern === pattern)?.size ?? 100;

/** The colours of the last scheme if it has this pattern, or else those of the pattern. */
export const originalColors = ({ scheme, pattern }: CamouflageLayer): readonly string[] => SCHEMES.find((s) => s.name === scheme && s.pattern === pattern)?.colors ?? PATTERNS[pattern].colors;

export const resetColors: Edit = editKind('camouflage', (layer) => ({ colors: { ...layer.colors, [layer.pattern]: originalColors(layer) } }));

/** Sets the camouflage and the underside together. Everything else on the aircraft stays, and over a skin of the game, also how much of it shows and where the underside begins. */
export const applyScheme =
  ({ name, pattern, colors, size, coversUnderside, underside }: Scheme): Edit =>
  (project) => {
    const skin = findLayer(project, 'skin');
    const over = !!skin && !skin.hidden;
    const camouflage = editKind('camouflage', (layer) => ({
      scheme: name,
      pattern,
      seeds: { ...layer.seeds, [pattern]: seedOf(layer, pattern) },
      colors: { ...layer.colors, [pattern]: colors },
      size,
      ...(over ? {} : { coversUnderside, area: 'Whole aircraft' as const, opacity: 100 }),
      hidden: false,
    }));
    return editUnderside(over ? { color: underside.color } : underside)(camouflage(project));
  };

export const sameColors = (a: readonly string[], b: readonly string[]) => a.join() === b.join();

export const wearsScheme = (scheme: Scheme, layer: CamouflageLayer, underside: Underside) =>
  layer.pattern === scheme.pattern && underside.color === scheme.underside.color && sameColors(colorsOf(layer, layer.pattern), scheme.colors);
