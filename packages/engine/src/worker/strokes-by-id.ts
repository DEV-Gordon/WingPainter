import type { Layer, PaintLayer, Project, Stroke } from '../project';

/* Strokes are many and never change, so each one crosses to the worker once. After that, a project only names them. It
   also lets the painter see that a stroke is one it has already painted. The tips of the user cross once too: the
   painter remembers them. */

interface SentPaint extends Omit<PaintLayer, 'strokes'> {
  readonly strokes: readonly number[];
}

export interface SentProject {
  readonly project: Omit<Project, 'layers'> & { readonly layers: readonly (Exclude<Layer, PaintLayer> | SentPaint)[] };
  /** Those that were not sent before. */
  readonly strokes: readonly (readonly [id: number, stroke: Stroke])[];
}

/** The near end. Every project it packs must be sent, and in the same order. */
export const strokeSender = () => {
  let ids = new WeakMap<Stroke, number>();
  let last = 0;
  let brushes = new Set<string>();
  return {
    pack: (project: Project): SentProject => {
      const strokes: [number, Stroke][] = [];
      const idOf = (stroke: Stroke): number => {
        let id = ids.get(stroke);
        if (!id) {
          ids.set(stroke, (id = ++last));
          strokes.push([id, stroke]);
        }
        return id;
      };
      const layers = project.layers.map((layer) => (layer.kind === 'paint' ? { ...layer, strokes: layer.strokes.map(idOf) } : layer));
      const learnt = project.brushes?.filter(({ id }) => !brushes.has(id)) ?? [];
      for (const { id } of learnt) brushes.add(id);
      return { project: { ...project, brushes: learnt, layers }, strokes };
    },
    forget: () => {
      ids = new WeakMap();
      brushes = new Set();
    },
  };
};

/** The far end. The same list of strokes always comes out as the same array. */
export const strokeReceiver = () => {
  const strokes = new Map<number, Stroke>();
  const lists = new Map<string, { readonly ids: readonly number[]; readonly strokes: readonly Stroke[] }>();
  return {
    unpack: ({ project, strokes: added }: SentProject): Project => {
      for (const [id, stroke] of added) strokes.set(id, stroke);
      const layers = project.layers.map((layer): Layer => {
        if (layer.kind !== 'paint') return layer;
        let list = lists.get(layer.id);
        if (!list || list.ids.length !== layer.strokes.length || list.ids.some((id, i) => id !== layer.strokes[i]))
          lists.set(layer.id, (list = { ids: layer.strokes, strokes: layer.strokes.map((id) => strokes.get(id)!) }));
        return { ...layer, strokes: list.strokes };
      });
      return { ...project, layers };
    },
    forget: () => {
      strokes.clear();
      lists.clear();
    },
  };
};
