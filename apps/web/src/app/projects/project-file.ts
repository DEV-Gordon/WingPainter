import { brushId, coverOf, PATTERN_NAMES, PATTERNS, type Layer, type Mark, type PatternName, type Place, type Platform, type Project } from '@wingpainter/engine';
import schema from '../../../../../schemas/project.schema.json';
import { isFixed } from './edits';
import { newProject } from './new-project';
import { MOST_PAINTS } from './paint-edits';
import { DAMAGED, NEWER, NOT_ONE, ProjectFileError } from './project-file-error';
import { readAs, type Schema } from './schema';
import { upgrade } from './version1';
import { say } from '../language/language';

const fieldsOf = (json: unknown): Readonly<Record<string, unknown>> => (typeof json === 'object' && json !== null ? (json as Record<string, unknown>) : {});

/** Id of the platform a project is for. */
export const platformOf = (json: unknown): string => {
  const { format, version, platform, artplane, aircraft, doc } = fieldsOf(json);
  const old = artplane !== undefined;
  if (!old && format !== 'wingpainter') throw new ProjectFileError(say(NOT_ONE));
  const number = old ? artplane : version;
  const last = old ? 1 : 4;
  if (typeof number === 'number' && number > last) throw new ProjectFileError(say(NEWER));
  const id = old ? aircraft : platform;
  if ((number !== last && (old || (number !== 2 && number !== 3))) || typeof id !== 'string' || (old && !doc)) throw new ProjectFileError(say(DAMAGED));
  return id;
};

/** Gives another id to those that are repeated or taken. */
const withOwnIds = <T extends { readonly id: string }>(items: readonly T[], used: Set<string>, another: (n: number) => string): T[] =>
  items.map((item) => {
    let { id } = item;
    for (let n = 1; !id || used.has(id); n++) id = another(n);
    used.add(id);
    return id === item.id ? item : { ...item, id };
  });

const withOwnPlaces = (places: readonly Place[]) => withOwnIds(places, new Set(), (n) => `Free ${n}`);

/** What the schema cannot say: which layers there are, and in what order. */
const complete = (project: Project, platform: Platform): Project => {
  const fresh = newProject(platform);
  const { layers } = project;
  const of = (kind: Layer['kind']) => layers.filter((l) => l.kind === kind).length;
  if (layers.at(-1)?.kind !== 'base' || of('paint') > MOST_PAINTS || of('skin') > 1 || fresh.layers.some(({ kind }) => of(kind) > 1)) throw new Error('The layers are not those of a project.');

  const tidy = (layer: Layer): Layer => {
    switch (layer.kind) {
      case 'numbers':
        return { ...layer, id: layer.kind, places: withOwnPlaces(layer.places) };
      case 'marks': {
        const items = withOwnIds<Mark>(layer.items, new Set(['numbers']), () => crypto.randomUUID());
        return { ...layer, id: layer.kind, items: items.map((item) => ({ ...item, places: withOwnPlaces(item.places) })) };
      }
      case 'camouflage': {
        const known = <T>(each: Readonly<Partial<Record<PatternName, T>>>) => Object.entries(each).filter(([name]) => PATTERN_NAMES.includes(name as PatternName)) as [PatternName, T][];
        const colors = known(layer.colors).map(([name, mine]) => [name, PATTERNS[name].colors.map((color, i) => mine[i] ?? color)]);
        return { ...layer, id: layer.kind, seeds: Object.fromEntries(known(layer.seeds)), colors: Object.fromEntries(colors) };
      }
      case 'paint': {
        const used = new Set<string>();
        const strokes = layer.strokes.map((stroke) => (stroke.tool === 'shape' ? withOwnIds([stroke], used, () => crypto.randomUUID())[0] : stroke));
        return { ...layer, strokes };
      }
      default:
        return { ...layer, id: layer.kind };
    }
  };
  const singles = new Set<string>(['skin', ...fresh.layers.map((l) => l.kind)]);
  const mine = withOwnIds(layers.map(tidy), new Set(), () => crypto.randomUUID()).map((layer) => (layer.kind === 'paint' && singles.has(layer.id) ? { ...layer, id: crypto.randomUUID() } : layer));
  /* A layer that is missing comes back without anything on the aircraft. */
  const missing = fresh.layers.filter(({ kind }) => !of(kind)).map((layer): Layer => (layer.kind === 'numbers' ? { ...layer, places: [] } : layer.kind === 'camouflage' ? { ...layer, hidden: true } : layer));
  const [camouflage, others] = [missing.filter((l) => l.kind === 'camouflage'), missing.filter((l) => l.kind !== 'camouflage')];
  const { variants } = project;
  return {
    ...project,
    ...(variants && { variants: variants.filter((id) => platform.variants.some((v) => v.id === id)) }),
    layers: [...others, ...mine.filter((l) => !isFixed(l)), ...camouflage, ...mine.filter((l) => l.kind === 'skin'), mine.at(-1)!],
  };
};

const wholePaths = (layers: readonly Layer[]): boolean => {
  const whole = (strokes: Extract<Layer, { kind: 'paint' }>['strokes']): boolean => strokes.every((s) => (s.tool === 'group' ? whole(s.strokes) : s.tool === 'fill' || s.tool === 'shape' || s.path.length % 6 === 0));
  return layers.every((l) => l.kind !== 'paint' || whole(l.strokes));
};

/** The project of a file, of any version, checked. */
export const projectFrom = (json: unknown, platform: Platform): Project => {
  if (platformOf(json) !== platform.id) throw new Error(`The project is not for ${platform.id}.`);
  try {
    const raw = fieldsOf(json);
    const project = readAs(schema as unknown as Schema, raw['artplane'] === undefined ? { ...raw, version: 4 } : upgrade(fieldsOf(raw['doc']), platform)) as Project;
    if (!wholePaths(project.layers)) throw new Error('A stroke has half a point.');
    if (project.brushes?.some(({ id, cover }) => !coverOf(cover) || id !== brushId(cover))) throw new Error('A tip is not whole.');
    return complete(project, platform);
  } catch (cause) {
    throw new ProjectFileError(DAMAGED, { cause });
  }
};
