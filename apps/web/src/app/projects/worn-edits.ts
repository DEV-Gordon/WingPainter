import type { Layer, Project, SkinLayer } from '@wingpainter/engine';
import { findLayer, type Edit } from './edits';

/* Changes to the skin that a project starts from. */

export const wornIn = (project: Project): SkinLayer | null => findLayer(project, 'skin');

/** Puts a skin right above the base. Instead of another one, it keeps its settings. */
export const wearSkin =
  (name: string, picture: string): Edit =>
  (project) => {
    const layer: SkinLayer = { kind: 'skin', id: 'skin', brightness: 0, contrast: 0, saturation: 0, tint: { color: '#6b7440', amount: 0 }, ...wornIn(project), name: name.slice(0, 80), picture, hidden: false };
    const others: readonly Layer[] = project.layers.filter((l) => l.kind !== 'skin');
    return { ...project, layers: others.toSpliced(-1, 0, layer) };
  };

export const editWorn =
  (change: Partial<SkinLayer>): Edit =>
  (project) => ({ ...project, layers: project.layers.map((l) => (l.kind === 'skin' ? { ...l, ...change } : l)) });

export const takeOffSkin: Edit = (project) => (wornIn(project) ? { ...project, layers: project.layers.filter((l) => l.kind !== 'skin') } : project);
