import { mergePaint, type PaintLayer, type Project, type Stroke } from '@wingpainter/engine';
import { isFixed, type Edit } from './edits';

/* Changes to the paint layers. */

export const MOST_PAINTS = 8;
/** In one layer. A project file with more does not open. */
export const MOST_STROKES = 5000;
/** Numbers in the path of a stroke. */
export const LONGEST_PATH = 60_000;
/** Layers merged inside merged layers. Real projects never get near; a file does not open much deeper. */
const DEEPEST_MERGE = 16;

export const paintsOf = ({ layers }: Project): readonly PaintLayer[] => layers.filter((l) => l.kind === 'paint');
const findPaint = (project: Project, id: string) => paintsOf(project).find((l) => l.id === id) ?? null;

/** Puts a layer right above another one. */
const putAbove = (project: Project, layer: PaintLayer, id: string): Project => ({ ...project, layers: project.layers.toSpliced(project.layers.findIndex((l) => l.id === id), 0, layer) });

const editPaint =
  (id: string, change: Partial<PaintLayer>): Edit =>
  (project) => ({ ...project, layers: project.layers.map((l) => (l.id === id && l.kind === 'paint' ? { ...l, ...change } : l)) });

/** A layer above the one in use, or above every other paint, or else above the camouflage. */
export const addPaint =
  (id: string, inUse: string): Edit =>
  (project) => {
    const paints = paintsOf(project);
    if (paints.length >= MOST_PAINTS) return project;
    const number = 1 + Math.max(0, ...paints.map(({ name }) => Number(/^Paint (\d{1,6})$/.exec(name)?.[1] ?? 0)));
    const below = findPaint(project, inUse) ?? paints[0] ?? project.layers.find((l) => l.kind === 'camouflage') ?? project.layers.find(isFixed)!;
    return putAbove(project, { kind: 'paint', id, name: `Paint ${number}`, strokes: [] }, below.id);
  };

export const copyPaint =
  (of: string, id: string): Edit =>
  (project) => {
    const layer = findPaint(project, of);
    if (!layer || paintsOf(project).length >= MOST_PAINTS) return project;
    return putAbove(project, { ...layer, id, name: `${layer.name} copy`.slice(0, 40) }, of);
  };

export const renamePaint = (id: string, name: string): Edit => editPaint(id, { name: name.slice(0, 40) });
export const clearPaint = (id: string): Edit => editPaint(id, { strokes: [] });
export const dropPaint =
  (id: string): Edit =>
  (project) => ({ ...project, layers: project.layers.filter((l) => l.id !== id || l.kind !== 'paint') });

export const addStroke =
  (id: string, stroke: Stroke): Edit =>
  (project) => {
    const layer = findPaint(project, id);
    return !layer || layer.strokes.length >= MOST_STROKES ? project : editPaint(id, { strokes: [...layer.strokes, stroke] })(project);
  };

const depthOf = (strokes: readonly Stroke[]): number => Math.max(0, ...strokes.map((s) => (s.tool === 'group' ? 1 + depthOf(s.strokes) : 0)));

/** The paint layer right below, if both can become one. */
export const mergeTarget = (project: Project, id: string): PaintLayer | null => {
  const at = project.layers.findIndex((l) => l.id === id);
  const [above, below] = [project.layers[at], project.layers[at + 1]];
  if (above?.kind !== 'paint' || below?.kind !== 'paint' || above.hidden || below.hidden) return null;
  return below.strokes.length >= MOST_STROKES || Math.max(depthOf(above.strokes), depthOf(below.strokes)) >= DEEPEST_MERGE ? null : below;
};

export const mergeDown =
  (id: string): Edit =>
  (project) => {
    const below = mergeTarget(project, id);
    const above = findPaint(project, id);
    if (!below || !above) return project;
    return { ...project, layers: project.layers.filter((l) => l !== above).map((l) => (l === below ? mergePaint(below, above) : l)) };
  };
