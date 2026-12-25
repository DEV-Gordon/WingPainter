import type { Layer, Project, SkinLayer } from '@wingpainter/engine';
import { findLayer, type Edit } from './edits';
import { OVER_A_SKIN } from './new-project';

/* Changes to the skin that a project starts from. */

export const wornIn = (project: Project): SkinLayer | null => findLayer(project, 'skin');

/** Whether the camouflage would not let a new skin show. */
export const isCovered = (project: Project): boolean => {
  const camouflage = findLayer(project, 'camouflage');
  return !wornIn(project) && !!camouflage && !camouflage.hidden && (camouflage.opacity ?? 100) > OVER_A_SKIN;
};

/** Puts a skin right above the base, where it shows. Instead of another one, it keeps its settings. */
export const wearSkin =
  (name: string, picture: string): Edit =>
  (project) => {
    const layer: SkinLayer = { kind: 'skin', id: 'skin', brightness: 0, contrast: 0, saturation: 0, tint: { color: '#6b7440', amount: 0 }, ...wornIn(project), name: name.slice(0, 80), picture, hidden: false };
    const covered = isCovered(project);
    const others = project.layers.filter((l) => l.kind !== 'skin').map((l): Layer => (covered && l.kind === 'camouflage' ? { ...l, opacity: OVER_A_SKIN } : l));
    return { ...project, layers: others.toSpliced(-1, 0, layer) };
  };

export const editWorn =
  (change: Partial<SkinLayer>): Edit =>
  (project) => ({ ...project, layers: project.layers.map((l) => (l.kind === 'skin' ? { ...l, ...change } : l)) });
